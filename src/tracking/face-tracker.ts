import type { FaceLandmarker } from '@mediapipe/tasks-vision';

import { EyeCutter } from './eye-cutter';
import type { EyeReading } from './eye-reading';
import { readEyes } from './read-eyes';

/** Why the camera could not be used. Each has its own message in the interface. */
export type TrackerProblem = 'no-camera' | 'permission-denied' | 'camera-busy' | 'model-failed';

/** Raised by `startFaceTracker`. */
export class TrackerError extends Error {
    readonly problem: TrackerProblem;

    constructor(problem: TrackerProblem, cause: unknown) {
        super(problem, { cause });
        this.name = 'TrackerError';
        this.problem = problem;
    }
}

/** A running camera and face model. */
export interface FaceTracker {
    /** The live picture, for positioning the person. Never recorded. */
    readonly stream: MediaStream;
    /** Turns the camera off and frees the model. */
    stop(): void;
}

const ASSET_ROOT = new URL('mediapipe/', document.baseURI).href;

const LOWEST_CONFIDENCE = 0.3;

const CAMERA_REQUEST: MediaStreamConstraints = {
    audio: false,
    video: {
        facingMode: 'user',
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
    },
};

function classifyCameraError(error: unknown): TrackerProblem {
    const name = error instanceof DOMException ? error.name : '';

    if (name === 'NotAllowedError' || name === 'SecurityError') {
        return 'permission-denied';
    }

    return name === 'NotReadableError' || name === 'AbortError' ? 'camera-busy' : 'no-camera';
}

async function openCamera(): Promise<MediaStream> {
    // Absent on insecure origins, although the DOM types say otherwise.
    if (!('mediaDevices' in navigator)) {
        throw new TrackerError('no-camera', null);
    }

    try {
        return await navigator.mediaDevices.getUserMedia(CAMERA_REQUEST);
    } catch (error) {
        throw new TrackerError(classifyCameraError(error), error);
    }
}

async function loadLandmarker(): Promise<FaceLandmarker> {
    const { FaceLandmarker: Landmarker } = await import('@mediapipe/tasks-vision');

    const create = (delegate: 'GPU' | 'CPU') =>
        Landmarker.createFromOptions(
            {
                wasmLoaderPath: `${ASSET_ROOT}wasm/vision_wasm_internal.js`,
                wasmBinaryPath: `${ASSET_ROOT}wasm/vision_wasm_internal.wasm`,
            },
            {
                baseOptions: { modelAssetPath: `${ASSET_ROOT}face_landmarker.task`, delegate },
                runningMode: 'VIDEO',
                numFaces: 1,
                // A dim room makes the model less sure of a face that is plainly there.
                minFaceDetectionConfidence: LOWEST_CONFIDENCE,
                minFacePresenceConfidence: LOWEST_CONFIDENCE,
                minTrackingConfidence: LOWEST_CONFIDENCE,
                outputFaceBlendshapes: true,
                outputFacialTransformationMatrixes: true,
            },
        );

    try {
        return await create('GPU');
    } catch {
        return create('CPU');
    }
}

function observe(
    landmarker: FaceLandmarker,
    cutter: EyeCutter,
    video: HTMLVideoElement,
    now: number,
) {
    const result = landmarker.detectForVideo(video, now);
    const landmarks = result.faceLandmarks[0];
    const blendshapes = result.faceBlendshapes[0];
    const headMatrix = result.facialTransformationMatrixes[0];

    if (!landmarks || !blendshapes || !headMatrix) {
        return null;
    }

    const face = {
        landmarks,
        blendshapes: new Map(
            blendshapes.categories.map((category) => [category.categoryName, category.score]),
        ),
        headMatrix: headMatrix.data,
        frameWidth: video.videoWidth,
        frameHeight: video.videoHeight,
    };

    return readEyes(face, (square) => cutter.cut(video, square));
}

/**
 * Opens the camera and reports the eyes once per frame, or null when there is no face.
 * Frames are read in memory and dropped. Nothing is stored or sent.
 */
export async function startFaceTracker(
    onReading: (reading: EyeReading | null, now: number) => void,
): Promise<FaceTracker> {
    const stream = await openCamera();

    const closeCamera = () => {
        stream.getTracks().forEach((track) => {
            track.stop();
        });
    };

    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;

    try {
        const [landmarker] = await Promise.all([loadLandmarker(), video.play()]);
        const cutter = new EyeCutter();
        let frameRequest = 0;
        let lastFrameTime = -1;

        const readFrame = (now: number) => {
            frameRequest = requestAnimationFrame(readFrame);

            if (video.currentTime === lastFrameTime || video.videoWidth === 0) {
                return;
            }

            lastFrameTime = video.currentTime;
            onReading(observe(landmarker, cutter, video, now), now);
        };

        frameRequest = requestAnimationFrame(readFrame);

        return {
            stream,
            stop: () => {
                cancelAnimationFrame(frameRequest);
                closeCamera();
                landmarker.close();
            },
        };
    } catch (error) {
        closeCamera();
        throw new TrackerError('model-failed', error);
    }
}
