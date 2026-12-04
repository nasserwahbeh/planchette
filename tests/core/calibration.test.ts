import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
    applyCalibration,
    CALIBRATION_TARGETS,
    checkCalibration,
    fitCalibration,
    getTargetPoint,
} from '../../src/core/calibration';
import type { CalibrationSample, CalibrationTarget } from '../../src/core/calibration';

const SAMPLES_PER_VISIT = 15;

/** Someone's eyes: how far each feature moves across and down the board, and how much it shakes. */
const person = fc.record({
    across: fc.double({ min: 0.3, max: 1, noNaN: true }),
    down: fc.double({ min: 0.25, max: 1, noNaN: true }),
    /** Vertical signal that changes with horizontal gaze, as real eyelids do. */
    skew: fc.double({ min: -0.3, max: 0.3, noNaN: true }),
    shakes: fc.array(fc.double({ min: -1, max: 1, noNaN: true }), {
        minLength: 4 * SAMPLES_PER_VISIT * CALIBRATION_TARGETS.length,
        maxLength: 4 * SAMPLES_PER_VISIT * CALIBRATION_TARGETS.length,
    }),
});

type Person = typeof person extends fc.Arbitrary<infer Value> ? Value : never;

function visitEveryTarget(eyes: Person, noise: number): readonly CalibrationSample[] {
    return CALIBRATION_TARGETS.flatMap((target, targetIndex) => {
        const point = getTargetPoint(target);
        const across = point.x - 0.5;
        const down = point.y - 0.5;

        return Array.from({ length: SAMPLES_PER_VISIT }, (_, sample) => {
            const start = 4 * (targetIndex * SAMPLES_PER_VISIT + sample);
            const shake = (index: number) => (eyes.shakes[start + index] ?? 0) * noise;

            return {
                target,
                features: [
                    eyes.across * across + shake(0),
                    eyes.down * down * (1 + eyes.skew * across) + shake(1),
                    0.5 * eyes.down * down - 0.2 * across + shake(2),
                    // A head that only trembles says nothing about the gaze.
                    0.01 * shake(3),
                ],
            };
        });
    });
}

describe('calibration', () => {
    // Feature: talking-board, Property 24
    // Validates: Requirement 13.2
    it('tells every target apart for anyone whose eyes move enough', () => {
        fc.assert(
            fc.property(person, (eyes) => {
                const samples = visitEveryTarget(eyes, 0.02);
                const model = fitCalibration(samples.filter((_, index) => index % 2 === 0));
                const heldOut = samples.filter((_, index) => index % 2 === 1);

                expect(model && checkCalibration(model, heldOut).accuracy).toBeGreaterThan(0.95);
            }),
        );
    });

    // Feature: talking-board, Property 19
    // Validates: Requirement 13.2
    it('learns the same thing from the same looks', () => {
        fc.assert(
            fc.property(person, (eyes) => {
                const samples = visitEveryTarget(eyes, 0.1);

                expect(fitCalibration(samples)).toEqual(fitCalibration(samples));
            }),
        );
    });

    it('always points somewhere on the board, whatever the eyes do', () => {
        fc.assert(
            fc.property(
                person,
                fc.array(fc.double({ min: -50, max: 50, noNaN: true }), {
                    minLength: 4,
                    maxLength: 4,
                }),
                (eyes, features) => {
                    const model = fitCalibration(visitEveryTarget(eyes, 0.1));
                    const point = model && applyCalibration(model, features);

                    expect(point?.x).toBeGreaterThanOrEqual(0);
                    expect(point?.x).toBeLessThanOrEqual(1);
                    expect(point?.y).toBeGreaterThanOrEqual(0);
                    expect(point?.y).toBeLessThanOrEqual(1);
                },
            ),
        );
    });

    it('refuses to learn from nothing, one place, or uneven features', () => {
        const at = (target: CalibrationTarget, features: readonly number[]) => ({
            target,
            features,
        });

        expect(fitCalibration([])).toBeNull();
        expect(fitCalibration([at(0, [])])).toBeNull();
        expect(fitCalibration([at(0, [1, 2]), at(0, [1, 3])])).toBeNull();
        expect(fitCalibration([at(0, [1, 2]), at(1, [1])])).toBeNull();
    });

    it('reports each target separately, including the middle', () => {
        const samples = [
            { target: 0 as const, features: [0] },
            { target: 'middle' as const, features: [1] },
        ];
        const model = fitCalibration(samples);
        const check = model && checkCalibration(model, samples.slice(0, 1));

        expect(check?.perTarget.get(0)).toBe(1);
        expect(check?.perTarget.get('middle')).toBe(0);
    });
});
