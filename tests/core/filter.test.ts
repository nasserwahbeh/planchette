import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { initialFilterState, filter, getValue } from '../../src/core/filter';

describe('filter', () => {
    describe('Filter Smoothness', () => {
        // Feature: talking-board, Property 20
        // Validates: Requirement 14.1, 14.3
        it('reduces variance of noisy input', () => {
            fc.assert(
                fc.property(
                    fc.double({ min: 0, max: 1 }),
                    fc.array(
                        fc.double({ min: -0.05, max: 0.05 }).filter((n) => !isNaN(n)),
                        {
                            minLength: 20,
                            maxLength: 20,
                        },
                    ),
                    fc.integer({ min: 1000, max: 10000 }),
                    (baseValue, noise, startTime) => {
                        const config = { minCutoff: 1, beta: 0.5, dcutoff: 1 };
                        let state = initialFilterState(baseValue, startTime);

                        const inputValues: number[] = [];
                        const outputValues: number[] = [];

                        for (let i = 0; i < noise.length; i++) {
                            const noiseValue = noise[i];
                            if (noiseValue === undefined) {
                                continue;
                            }
                            const inputValue = baseValue + noiseValue;
                            inputValues.push(inputValue);

                            state = filter(state, inputValue, startTime + i * 16, config);
                            outputValues.push(getValue(state));
                        }

                        const inputVariance = variance(inputValues);
                        const outputVariance = variance(outputValues);

                        if (inputVariance > 0) {
                            expect(outputVariance).toBeLessThanOrEqual(inputVariance);
                        }

                        const minInput = Math.min(...inputValues);
                        const maxInput = Math.max(...inputValues);
                        for (const output of outputValues) {
                            expect(output).toBeGreaterThanOrEqual(minInput - 0.01);
                            expect(output).toBeLessThanOrEqual(maxInput + 0.01);
                        }
                    },
                ),
            );
        });
    });

    describe('basic filter', () => {
        it('initializes with given value', () => {
            const state = initialFilterState(0.5, 1000);
            expect(getValue(state)).toBe(0.5);
        });

        it('smooths noisy signal', () => {
            const config = { minCutoff: 1, beta: 0.5, dcutoff: 1 };
            let state = initialFilterState(0.5, 1000);

            const values = [0.5, 0.52, 0.48, 0.51, 0.49, 0.5, 0.53, 0.47];
            const filtered: number[] = [];

            for (let i = 0; i < values.length; i++) {
                const v = values[i];
                if (v !== undefined) {
                    state = filter(state, v, 1000 + i * 16, config);
                    filtered.push(getValue(state));
                }
            }

            const inputVar = variance(values);
            const outputVar = variance(filtered);

            expect(outputVar).toBeLessThan(inputVar);
        });

        it('handles zero time delta', () => {
            const config = { minCutoff: 1, beta: 0.5, dcutoff: 1 };
            const initState = initialFilterState(0.5, 1000);

            const state = filter(initState, 0.6, 1000, config);
            const value = getValue(state);
            expect(value).toBeGreaterThanOrEqual(0.5);
            expect(value).toBeLessThanOrEqual(0.6);
        });
    });
});

function variance(values: readonly number[]): number {
    if (values.length === 0) {
        return 0;
    }
    const sum = values.reduce((a, b) => a + b, 0);
    const mean = sum / values.length;
    const squaredDiffs = values.map((v) => Math.pow(v - mean, 2));
    return squaredDiffs.reduce((a, b) => a + b, 0) / values.length;
}
