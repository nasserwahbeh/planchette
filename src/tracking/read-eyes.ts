import type { EyePicture } from '../core/eye-appearance';
import { HEAD_LENGTH } from './eye-reading';
import type { EyeReading } from './eye-reading';

/** The part of a MediaPipe result this app reads. */
export interface FaceObservation {
    readonly landmarks: readonly { readonly x: number; readonly y: number }[];
    readonly blendshapes: ReadonlyMap<string, number>;
    /** Column-major 4x4 head transform. */
    readonly headMatrix: readonly number[];
    readonly frameWidth: number;
    readonly frameHeight: number;
}

/** A square of the camera picture around one eye, turned so the eye is level. */
export interface EyeSquare {
    readonly x: number;
    readonly y: number;
    readonly size: number;
    /** Radians. */
    readonly tilt: number;
}

interface EyeLandmarks {
    readonly start: number;
    readonly end: number;
    readonly upperLid: number;
    readonly lowerLid: number;
    readonly iris: number;
}

interface EyeGeometry {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly across: number;
    readonly down: number;
    readonly opening: number;
}

// Both eyes run from image left to image right.
const LEFT_EYE: EyeLandmarks = { start: 33, end: 133, upperLid: 159, lowerLid: 145, iris: 468 };
const RIGHT_EYE: EyeLandmarks = { start: 362, end: 263, upperLid: 386, lowerLid: 374, iris: 473 };

const MATRIX_LENGTH = 16;
const SQUARE_PER_EYE_WIDTH = 1.6;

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

    const x = (start.x + end.x) / 2;
    const y = (start.y + end.y) / 2;
    const axis = { x: (end.x - start.x) / width, y: (end.y - start.y) / width };

    return {
        x,
        y,
        width,
        across: ((iris.x - x) * axis.x + (iris.y - y) * axis.y) / width,
        down: ((iris.y - y) * axis.x - (iris.x - x) * axis.y) / width,
        opening: Math.hypot(upperLid.x - lowerLid.x, upperLid.y - lowerLid.y) / width,
    };
}

function measureHead(
    face: FaceObservation,
    left: EyeGeometry,
    right: EyeGeometry,
): Pick<EyeReading, 'head' | 'eyeDistance' | 'offCenter'> {
    const score = (name: string) => face.blendshapes.get(name) ?? 0;
    const turn = (index: number) => face.headMatrix[index] ?? 0;
    const x = ((left.x + right.x) / 2 - face.frameWidth / 2) / face.frameWidth;
    const y = ((left.y + right.y) / 2 - face.frameHeight / 2) / face.frameWidth;
    const eyeDistance = Math.hypot(right.x - left.x, right.y - left.y) / face.frameWidth;

    const head = Float32Array.of(
        left.across,
        left.down,
        left.opening,
        right.across,
        right.down,
        right.opening,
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
        score('eyeBlinkLeft'),
        score('eyeBlinkRight'),
        turn(8),
        turn(9),
        Math.atan2(turn(8), turn(10)),
        Math.asin(Math.min(Math.max(-turn(9), -1), 1)),
        Math.atan2(turn(1), turn(5)),
        x,
        y,
        eyeDistance,
    );

    return { head, eyeDistance, offCenter: Math.hypot(x, y) };
}

function getBrightness(pictures: readonly EyePicture[]): number {
    return pictures.reduce((sum, picture) => {
        let total = 0;

        for (let index = 0; index < picture.length; index += 1) {
            total += picture[index] ?? 0;
        }

        return sum + total / picture.length / pictures.length;
    }, 0);
}

/** Turns one face into a reading. `cut` takes a square out of the camera picture. */
export function readEyes(
    face: FaceObservation,
    cut: (square: EyeSquare) => EyePicture,
): EyeReading | null {
    const left = measureEye(face, LEFT_EYE);
    const right = measureEye(face, RIGHT_EYE);

    if (!left || !right || face.headMatrix.length !== MATRIX_LENGTH) {
        return null;
    }

    const tilt = Math.atan2(right.y - left.y, right.x - left.x);
    const cutEye = ({ x, y, width }: EyeGeometry) =>
        cut({ x, y, size: width * SQUARE_PER_EYE_WIDTH, tilt });
    const pictures = [cutEye(left), cutEye(right)] as const;
    const measured = measureHead(face, left, right);

    if (measured.head.length !== HEAD_LENGTH) {
        throw new Error('HEAD_LENGTH does not match measureHead.');
    }

    return { pictures, ...measured, brightness: getBrightness(pictures) };
}
