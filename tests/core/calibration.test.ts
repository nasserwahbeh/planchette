import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
    applyCalibration,
    CALIBRATION_TARGETS,
    checkCalibration,
    fitCalibration,
    getTargetPoint,
} from '../../src/core/calibration';
import type { CalibrationSample, FeatureBlock } from '../../src/core/calibration';

const VISITS = 3;
const SAMPLES_PER_VISIT = 4;
const SHAKES = 4 * SAMPLES_PER_VISIT * VISITS * CALIBRATION_TARGETS.length;

const BLOCKS: readonly FeatureBlock[] = [
    { length: 3, weight: 1 },
    { length: 1, weight: 0.4 },
];

/** Someone's eyes: how far each feature moves across and down the board, and how much it shakes. */
const person = fc.record({
    across: fc.double({ min: 0.3, max: 1, noNaN: true }),
    down: fc.double({ min: 0.25, max: 1, noNaN: true }),
    /** Posture: everything shifts a little from one visit to the next. */
    drift: fc.array(fc.double({ min: -0.02, max: 0.02, noNaN: true }), {
        minLength: VISITS,
        maxLength: VISITS,
    }),
    shakes: fc.array(fc.double({ min: -1, max: 1, noNaN: true }), {
        minLength: SHAKES,
        maxLength: SHAKES,
    }),
});

type Person = typeof person extends fc.Arbitrary<infer Value> ? Value : never;

function visitEveryTarget(eyes: Person, noise: number): readonly CalibrationSample[] {
    return Array.from({ length: VISITS }, (_, visit) => visit).flatMap((visit) =>
        CALIBRATION_TARGETS.flatMap((target, targetIndex) => {
            const point = getTargetPoint(target);
            const across = point.x - 0.5;
            const down = point.y - 0.5;
            const drift = eyes.drift[visit] ?? 0;

            return Array.from({ length: SAMPLES_PER_VISIT }, (__, sample): CalibrationSample => {
                const order =
                    (visit * CALIBRATION_TARGETS.length + targetIndex) * SAMPLES_PER_VISIT + sample;
                const shake = (index: number) => (eyes.shakes[4 * order + index] ?? 0) * noise;

                return {
                    target,
                    point,
                    visit,
                    features: Float32Array.of(
                        eyes.across * across + drift + shake(0),
                        eyes.down * down + drift + shake(1),
                        0.5 * eyes.down * down - 0.2 * across + shake(2),
                        shake(3),
                    ),
                };
            });
        }),
    );
}

describe('calibration', () => {
    // Feature: talking-board, Property 24
    // Validates: Requirement 13.2
    it('reads a visit it has not seen, for anyone whose eyes move enough', () => {
        fc.assert(
            fc.property(person, (eyes) => {
                const samples = visitEveryTarget(eyes, 0.01);
                const model = fitCalibration(
                    samples.filter((sample) => sample.visit < 2),
                    BLOCKS,
                );
                const unseen = samples.filter((sample) => sample.visit === 2);

                expect(model && checkCalibration(model, unseen, BLOCKS).accuracy).toBeGreaterThan(
                    0.95,
                );
            }),
        );
    });

    // Feature: talking-board, Property 19
    // Validates: Requirement 13.2
    it('learns the same thing from the same looks', () => {
        fc.assert(
            fc.property(person, (eyes) => {
                const samples = visitEveryTarget(eyes, 0.1);

                expect(fitCalibration(samples, BLOCKS)).toEqual(fitCalibration(samples, BLOCKS));
            }),
        );
    });

    it('is not thrown far off by damaged features, such as a reflection', () => {
        fc.assert(
            fc.property(person, fc.double({ min: -1e6, max: 1e6, noNaN: true }), (eyes, damage) => {
                const model = fitCalibration(visitEveryTarget(eyes, 0.02), BLOCKS);
                const point =
                    model && applyCalibration(model, Float32Array.of(0, 0, 0, damage), BLOCKS);

                expect(Math.abs((point?.x ?? 9) - 0.5)).toBeLessThan(0.5);
                expect(Math.abs((point?.y ?? 9) - 0.5)).toBeLessThan(0.5);
            }),
        );
    });

    it('refuses to learn from nothing, one place, or uneven features', () => {
        const at = (x: number, features: readonly number[]): CalibrationSample => ({
            target: 'middle',
            point: { x, y: 0.5 },
            visit: 0,
            features: Float32Array.from(features),
        });

        expect(fitCalibration([], BLOCKS)).toBeNull();
        expect(fitCalibration([at(0, [1, 2, 3, 4]), at(0, [1, 3, 3, 4])], BLOCKS)).toBeNull();
        expect(fitCalibration([at(0, [1, 2, 3, 4]), at(1, [1])], BLOCKS)).toBeNull();
    });
});
