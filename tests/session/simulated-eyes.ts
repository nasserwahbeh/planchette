import { getTargetPoint } from '../../src/core/calibration';
import type { CalibrationTarget } from '../../src/core/calibration';
import type { EyeReading } from '../../src/tracking/eye-features';

export const FRAME_MS = 33;

const OPEN_SCORE = 0.12;
const SHUT_SCORE = 0.93;

/** Repeatable noise, so a failure can be run again. */
function createNoise(seed: number) {
    let state = seed;

    return (size: number) => {
        state = (state * 48271) % 2147483647;

        return (state / 2147483647 - 0.5) * 2 * size;
    };
}

/** A person whose eye measurements move with their gaze the way a webcam sees them: small and noisy. */
export class SimulatedEyes {
    readonly #noise: (size: number) => number;
    readonly #noiseSize: number;

    constructor(seed: number, noiseSize: number) {
        this.#noise = createNoise(seed);
        this.#noiseSize = noiseSize;
    }

    lookAt(target: CalibrationTarget): EyeReading {
        const point = getTargetPoint(target);
        const across = point.x - 0.5;
        const down = point.y - 0.5;
        const shake = () => this.#noise(this.#noiseSize);

        return {
            features: [
                -0.14 * across + 0.02 * down + shake() * 0.1,
                0.05 * down + shake() * 0.1,
                0.3 - 0.12 * down + shake() * 0.1,
                0.9 * across + shake(),
                -0.7 * down + shake(),
                0.03 + shake() * 0.05,
                -0.02 + shake() * 0.05,
            ],
            closedScore: OPEN_SCORE + Math.max(0, down) * 0.5,
        };
    }

    shut(): EyeReading {
        return { features: this.lookAt('middle').features, closedScore: SHUT_SCORE };
    }
}
