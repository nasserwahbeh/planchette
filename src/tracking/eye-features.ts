/** The part of a MediaPipe result this app reads. */
export interface FaceObservation {
    readonly landmarks: readonly { readonly x: number; readonly y: number }[];
    readonly blendshapes: ReadonlyMap<string, number>;
    /** Column-major 4x4 head transform. */
    readonly headMatrix: readonly number[];
    readonly frameWidth: number;
    readonly frameHeight: number;
}

/** What one camera frame says about the person's eyes. */
export interface EyeReading {
    /** Input to calibration. The order is fixed by `readEyes`. */
    readonly features: readonly number[];
    /** 0 is wide open, 1 is shut. */
    readonly closedScore: number;
}

interface EyeLandmarks {
    readonly start: number;
    readonly end: number;
    readonly upperLid: number;
    readonly lowerLid: number;
    readonly iris: number;
}

interface EyeGeometry {
    readonly across: number;
    readonly down: number;
    readonly opening: number;
}

/** Changes whenever the meaning or order of the features changes, so old calibrations are dropped. */
export const FEATURE_VERSION = 1;

// Both eyes run from image left to image right, so their readings can be averaged.
const IMAGE_LEFT_EYE: EyeLandmarks = {
    start: 33,
    end: 133,
    upperLid: 159,
    lowerLid: 145,
    iris: 468,
};

const IMAGE_RIGHT_EYE: EyeLandmarks = {
    start: 362,
    end: 263,
    upperLid: 386,
    lowerLid: 374,
    iris: 473,
};

const MATRIX_LENGTH = 16;

function measureEye(face: FaceObservation, eye: EyeLandmarks): EyeGeometry | null {
    const toPixels = (index: number) => {
        const landmark = face.landmarks[index];

        return landmark
            ? { x: landmark.x * face.frameWidth, y: landmark.y * face.frameHeight }
            : null;
    };

    const start = toPixels(eye.start);
    const end = toPixels(eye.end);
    const upperLid = toPixels(eye.upperLid);
    const lowerLid = toPixels(eye.lowerLid);
    const iris = toPixels(eye.iris);

    if (!start || !end || !upperLid || !lowerLid || !iris) {
        return null;
    }

    const width = Math.hypot(end.x - start.x, end.y - start.y);

    if (width === 0) {
        return null;
    }

    const axis = { x: (end.x - start.x) / width, y: (end.y - start.y) / width };
    const offset = { x: iris.x - (start.x + end.x) / 2, y: iris.y - (start.y + end.y) / 2 };

    return {
        across: (offset.x * axis.x + offset.y * axis.y) / width,
        down: (offset.y * axis.x - offset.x * axis.y) / width,
        opening: Math.hypot(upperLid.x - lowerLid.x, upperLid.y - lowerLid.y) / width,
    };
}

/** Turns one face into numbers that move with the gaze. Null when the eyes cannot be measured. */
export function readEyes(face: FaceObservation): EyeReading | null {
    const left = measureEye(face, IMAGE_LEFT_EYE);
    const right = measureEye(face, IMAGE_RIGHT_EYE);

    if (!left || !right || face.headMatrix.length !== MATRIX_LENGTH) {
        return null;
    }

    const score = (name: string) => face.blendshapes.get(name) ?? 0;
    const forward = { x: face.headMatrix[8] ?? 0, y: face.headMatrix[9] ?? 0 };

    return {
        features: [
            (left.across + right.across) / 2,
            (left.down + right.down) / 2,
            (left.opening + right.opening) / 2,
            (score('eyeLookOutLeft') -
                score('eyeLookInLeft') +
                score('eyeLookInRight') -
                score('eyeLookOutRight')) /
                2,
            (score('eyeLookUpLeft') +
                score('eyeLookUpRight') -
                score('eyeLookDownLeft') -
                score('eyeLookDownRight')) /
                2,
            forward.x,
            forward.y,
        ],
        closedScore: (score('eyeBlinkLeft') + score('eyeBlinkRight')) / 2,
    };
}
