import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
    describeEye,
    EYE_DESCRIPTION,
    EYE_HEIGHT,
    EYE_WIDTH,
    imagineReflection,
} from '../../src/core/eye-appearance';
import { createRandom, SimulatedEyes } from '../session/simulated-eyes';

const getDistance = (a: Float32Array, b: Float32Array) =>
    Math.sqrt(a.reduce((total, value, index) => total + (value - (b[index] ?? 0)) ** 2, 0));

describe('eye appearance', () => {
    it('gives the numbers it promises, all of them real, for any picture', () => {
        fc.assert(
            fc.property(
                fc.uint8Array({
                    minLength: EYE_WIDTH * EYE_HEIGHT,
                    maxLength: EYE_WIDTH * EYE_HEIGHT,
                }),
                (picture) => {
                    const description = describeEye(picture);

                    expect(description).toHaveLength(
                        EYE_DESCRIPTION.edges + EYE_DESCRIPTION.thumbnail,
                    );
                    expect(description.every(Number.isFinite)).toBe(true);
                },
            ),
            { numRuns: 30 },
        );
    });

    it('changes more with the gaze than with the light', () => {
        const eyes = new SimulatedEyes(4, { noise: 0, light: 1, glare: 0, droop: 0 });
        const [left] = eyes.lookAt(0).pictures;
        const [right] = eyes.lookAt(2).pictures;
        const dimmed = Uint8Array.from({ length: left.length }, (_, pixel) =>
            Math.round((left[pixel] ?? 0) * 0.5),
        );

        expect(getDistance(describeEye(left), describeEye(right))).toBeGreaterThan(
            2 * getDistance(describeEye(left), describeEye(dimmed)),
        );
    });

    it('imagines reflections that stay within what a camera can show', () => {
        const [picture] = new SimulatedEyes(4).lookAt('middle').pictures;
        const imagined = imagineReflection(picture, createRandom(8));

        expect(imagined).toHaveLength(picture.length);
        expect(imagined.every((value) => value >= 0 && value <= 255)).toBe(true);
    });
});
