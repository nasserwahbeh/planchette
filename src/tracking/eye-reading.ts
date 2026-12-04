import type { FeatureBlock } from '../core/calibration';
import { describeEye, EYE_DESCRIPTION, imagineReflection } from '../core/eye-appearance';
import type { EyePicture, RandomSource } from '../core/eye-appearance';

/** What one camera frame says about the person's eyes. Lives in memory for one frame. */
export interface EyeReading {
    /** The eye on the left of the picture, then the one on the right. */
    readonly pictures: readonly [EyePicture, EyePicture];
    /** Where the head is and how the lids sit. The order is fixed by `measureHead`. */
    readonly head: Float32Array;
    /** Distance between the eyes as a share of the picture's width. Small means far away. */
    readonly eyeDistance: number;
    /** How far the face is from the middle of the picture, as a share of its width. */
    readonly offCenter: number;
    /** Average brightness around the eyes, 0 to 255. */
    readonly brightness: number;
}

/** Changes whenever the meaning or order of the features changes, so old calibrations are dropped. */
export const FEATURE_VERSION = 2;

/** How many numbers `measureHead` gives. */
export const HEAD_LENGTH = 18;

const EYE_BLOCKS: readonly FeatureBlock[] = [
    { length: EYE_DESCRIPTION.edges, weight: 0.5 },
    { length: EYE_DESCRIPTION.thumbnail, weight: 0.5 },
    { length: EYE_DESCRIPTION.edges, weight: 0.5 },
    { length: EYE_DESCRIPTION.thumbnail, weight: 0.5 },
];

/** Where the eyes look: mostly what they look like, a little how the head sits. */
export const GAZE_BLOCKS: readonly FeatureBlock[] = [
    ...EYE_BLOCKS,
    { length: HEAD_LENGTH, weight: 0.4 },
];

/** Whether the eyes are shut: the lids say more here. */
export const LID_BLOCKS: readonly FeatureBlock[] = [
    ...EYE_BLOCKS,
    { length: HEAD_LENGTH, weight: 1 },
];

function join(pictures: EyeReading['pictures'], head: Float32Array): Float32Array {
    const left = describeEye(pictures[0]);
    const right = describeEye(pictures[1]);
    const features = new Float32Array(left.length + right.length + head.length);

    features.set(left);
    features.set(right, left.length);
    features.set(head, left.length + right.length);

    return features;
}

/** The numbers the board learns from and reads with. */
export function describeReading({ pictures, head }: EyeReading): Float32Array {
    return join(pictures, head);
}

/** The same reading as it might look with other reflections on the glasses. For learning only. */
export function imagineReadings(
    { pictures, head }: EyeReading,
    copies: number,
    random: RandomSource,
): readonly Float32Array[] {
    return Array.from({ length: copies }, () =>
        join(
            [imagineReflection(pictures[0], random), imagineReflection(pictures[1], random)],
            head,
        ),
    );
}
