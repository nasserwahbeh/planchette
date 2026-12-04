import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
    fitCalibration,
    applyCalibration,
    getTargetPoint,
    checkCalibration,
    type CalibrationSample,
    type CalibrationTarget,
} from '../../src/core/calibration';

describe('calibration', () => {
    describe('Calibration Determinism', () => {
        // Feature: talking-board, Property 19
        // Validates: Requirement 13.2
        it('produces identical models for same samples', () => {
            fc.assert(
                fc.property(
                    fc.array(
                        fc.record({
                            features: fc.array(fc.double({ min: -1, max: 1 }), {
                                minLength: 4,
                                maxLength: 4,
                            }),
                            target: fc.oneof(
                                fc.integer({ min: 0, max: 5 }),
                                fc.constant('middle' as const),
                            ) as fc.Arbitrary<CalibrationTarget>,
                        }),
                        { minLength: 20, maxLength: 50 },
                    ),
                    (samples) => {
                        const model1 = fitCalibration(samples);
                        const model2 = fitCalibration(samples);

                        if (model1 === null || model2 === null) {
                            expect(model1).toBe(model2);
                            return;
                        }

                        expect(model1.means).toEqual(model2.means);
                        expect(model1.scales).toEqual(model2.scales);
                        expect(model1.weightsX).toEqual(model2.weightsX);
                        expect(model1.weightsY).toEqual(model2.weightsY);
                    },
                ),
            );
        });
    });

    describe('Calibration Recovers A Linear Gaze', () => {
        // Feature: talking-board, Property 24
        // Validates: Requirement 13.2
        it('recovers linear mapping with small noise', () => {
            const targets: CalibrationTarget[] = [0, 1, 2, 3, 4, 5, 'middle'];
            const samples: CalibrationSample[] = [];

            for (const target of targets) {
                const point = getTargetPoint(target);
                for (let i = 0; i < 10; i++) {
                    const noise = (Math.random() - 0.5) * 0.02;
                    samples.push({
                        features: [
                            point.x + noise,
                            point.y + noise,
                            point.x * 0.5 + noise,
                            point.y * 0.5 + noise,
                        ],
                        target,
                    });
                }
            }

            const trainSamples = samples.filter((_, i) => i % 2 === 0);
            const testSamples = samples.filter((_, i) => i % 2 === 1);

            const model = fitCalibration(trainSamples);
            expect(model).not.toBe(null);

            if (model) {
                const check = checkCalibration(model, testSamples);
                expect(check.accuracy).toBeGreaterThan(0.6);
            }
        });
    });

    describe('basic calibration', () => {
        it('returns null for empty samples', () => {
            const model = fitCalibration([]);
            expect(model).toBe(null);
        });

        it('fits model from samples', () => {
            const samples: CalibrationSample[] = [
                { features: [0.1, 0.1], target: 0 },
                { features: [0.5, 0.1], target: 1 },
                { features: [0.9, 0.1], target: 2 },
                { features: [0.1, 0.9], target: 3 },
                { features: [0.5, 0.9], target: 4 },
                { features: [0.9, 0.9], target: 5 },
                { features: [0.5, 0.5], target: 'middle' },
            ];

            const model = fitCalibration(samples);
            expect(model).not.toBe(null);

            if (model) {
                expect(model.means.length).toBe(2);
                expect(model.scales.length).toBe(2);
                expect(model.weightsX.length).toBe(3);
                expect(model.weightsY.length).toBe(3);
            }
        });

        it('applies calibration to features', () => {
            const samples: CalibrationSample[] = [];
            const targets: CalibrationTarget[] = [0, 1, 2, 3, 4, 5, 'middle'];

            for (const target of targets) {
                const point = getTargetPoint(target);
                samples.push({
                    features: [point.x, point.y],
                    target,
                });
            }

            const model = fitCalibration(samples);
            expect(model).not.toBe(null);

            if (model) {
                const point = applyCalibration(model, [0.5, 0.5]);
                expect(point.x).toBeCloseTo(0.5, 1);
                expect(point.y).toBeCloseTo(0.5, 1);
            }
        });

        it('checks calibration accuracy', () => {
            const samples: CalibrationSample[] = [];
            const targets: CalibrationTarget[] = [0, 1, 2, 3, 4, 5, 'middle'];

            for (const target of targets) {
                const point = getTargetPoint(target);
                for (let i = 0; i < 5; i++) {
                    samples.push({
                        features: [
                            point.x + (Math.random() - 0.5) * 0.05,
                            point.y + (Math.random() - 0.5) * 0.05,
                        ],
                        target,
                    });
                }
            }

            const trainSamples = samples.filter((_, i) => i % 2 === 0);
            const testSamples = samples.filter((_, i) => i % 2 === 1);

            const model = fitCalibration(trainSamples);
            expect(model).not.toBe(null);

            if (model) {
                const check = checkCalibration(model, testSamples);
                expect(check.accuracy).toBeGreaterThan(0);
                expect(check.perTarget.size).toBe(7);
            }
        });
    });
});
