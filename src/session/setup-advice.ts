import type { EyeReading } from '../tracking/eye-reading';

/** One thing to change before starting, the most important first. */
export type SetupAdvice = 'no-face' | 'too-far' | 'too-close' | 'off-center' | 'too-dark' | 'ready';

const FARTHEST_EYE_DISTANCE = 0.065;
const CLOSEST_EYE_DISTANCE = 0.22;
const LARGEST_OFFSET = 0.22;
const DARKEST = 45;

/** Looks at what the camera sees and says what would help most. */
export function getSetupAdvice(reading: EyeReading | null): SetupAdvice {
    if (!reading) {
        return 'no-face';
    }

    if (reading.eyeDistance < FARTHEST_EYE_DISTANCE) {
        return 'too-far';
    }

    if (reading.eyeDistance > CLOSEST_EYE_DISTANCE) {
        return 'too-close';
    }

    if (reading.offCenter > LARGEST_OFFSET) {
        return 'off-center';
    }

    return reading.brightness < DARKEST ? 'too-dark' : 'ready';
}
