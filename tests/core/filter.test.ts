import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { filter, getValue, initialFilterState } from '../../src/core/filter';

const CONFIG = { minCutoff: 1, beta: 0.5, dcutoff: 1 };
const ROUNDING = 1e-9;

const noisySignal = fc.record({
    start: fc.double({ min: 0, max: 1, noNaN: true }),
    samples: fc.array(
        fc.record({
            value: fc.double({ min: -0.5, max: 1.5, noNaN: true }),
            step: fc.integer({ min: 16, max: 50 }),
        }),
        { minLength: 1, maxLength: 60 },
    ),
});

type NoisySignal = typeof noisySignal extends fc.Arbitrary<infer Signal> ? Signal : never;

function smooth({ start, samples }: NoisySignal): readonly number[] {
    let state = initialFilterState(start, 0);
    let now = 0;

    return [
        start,
        ...samples.map(({ value, step }) => {
            now += step;
            state = filter(state, value, now, CONFIG);

            return getValue(state);
        }),
    ];
}

const getTravel = (values: readonly number[]) =>
    values.reduce(
        (total, value, index) => total + Math.abs(value - (values[index - 1] ?? value)),
        0,
    );

describe('filter', () => {
    // Feature: talking-board, Property 20
    // Validates: Requirement 14.1, 14.3
    it('never travels further than the gaze it follows, and never leaves its range', () => {
        fc.assert(
            fc.property(noisySignal, (signal) => {
                const input = [signal.start, ...signal.samples.map((sample) => sample.value)];
                const output = smooth(signal);

                expect(getTravel(output)).toBeLessThanOrEqual(getTravel(input) + ROUNDING);
                expect(Math.min(...output)).toBeGreaterThanOrEqual(Math.min(...input) - ROUNDING);
                expect(Math.max(...output)).toBeLessThanOrEqual(Math.max(...input) + ROUNDING);
            }),
        );
    });

    it('arrives at a steady gaze', () => {
        const samples = Array.from({ length: 120 }, () => ({ value: 0.8, step: 33 }));

        expect(smooth({ start: 0.2, samples }).at(-1)).toBeCloseTo(0.8, 3);
    });

    it('ignores a frame with no time in it', () => {
        const state = initialFilterState(0.4, 100);

        expect(getValue(filter(state, 0.9, 100, CONFIG))).toBe(0.4);
    });
});
