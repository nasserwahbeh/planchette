import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
    initialDwellState,
    updateDwell,
    getProgress,
    DEFAULT_DWELL_CONFIG,
    type Look,
} from '../../src/core/dwell';

import type { ZoneId } from '../../src/core/board';

describe('dwell', () => {
    describe('Middle Zone Safety', () => {
        // Validates: Requirement 1.5
        it('no selection occurs when looking at middle', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    fc.integer({ min: 10, max: 100 }),
                    (startTime, stepMs, steps) => {
                        let state = initialDwellState(startTime);
                        const look: Look = { kind: 'middle' };
                        let time = startTime;

                        for (let i = 0; i < steps; i++) {
                            time += stepMs;
                            const result = updateDwell(state, look, time, DEFAULT_DWELL_CONFIG);
                            expect(result.selection).toBe(null);
                            state = result.state;
                        }
                    },
                ),
            );
        });
    });

    describe('Face Lost Safety', () => {
        // Validates: Requirement 3.8, 20.3
        it('face lost resets progress immediately', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 0, max: 5 }) as fc.Arbitrary<ZoneId>,
                    fc.double({ min: 0.1, max: 0.99, noNaN: true }),
                    fc.integer({ min: 1000, max: 10000 }),
                    (zone, progressFraction, now) => {
                        const heldFor = progressFraction * DEFAULT_DWELL_CONFIG.dwellDuration;
                        const state = {
                            zone,
                            heldFor,
                            awayFor: 0,
                            latchedZone: null,
                            latchAwayFor: 0,
                            restUntil: now - 1000,
                            lastTime: now,
                        };

                        const look: Look = { kind: 'lost' };
                        const result = updateDwell(state, look, now + 10, DEFAULT_DWELL_CONFIG);

                        expect(result.state.zone).toBe(null);
                        expect(result.state.heldFor).toBe(0);
                        expect(result.selection).toBe(null);
                    },
                ),
            );
        });
    });

    describe('One Selection Per Look', () => {
        // Validates: Requirement 4.1, 4.2, 20.1
        it('one continuous look produces at most one selection', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 0, max: 5 }) as fc.Arbitrary<ZoneId>,
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    fc.integer({ min: 0, max: 50 }),
                    (zone, startTime, stepMs, extraSteps) => {
                        let state = initialDwellState(startTime);
                        const look: Look = { kind: 'zone', zone };
                        let selectionCount = 0;
                        let time = startTime;

                        const totalSteps =
                            Math.ceil(DEFAULT_DWELL_CONFIG.dwellDuration / stepMs) + extraSteps;

                        for (let i = 0; i < totalSteps; i++) {
                            time += stepMs;
                            const result = updateDwell(state, look, time, DEFAULT_DWELL_CONFIG);
                            if (result.selection !== null) {
                                selectionCount++;
                            }
                            state = result.state;
                        }

                        expect(selectionCount).toBeLessThanOrEqual(1);
                    },
                ),
            );
        });
    });

    describe('Flicker Grace Preservation', () => {
        // Validates: Requirement 3.6, 3.7
        it('progress preserved when returning within grace period', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 0, max: 5 }) as fc.Arbitrary<ZoneId>,
                    fc.double({ min: 0.2, max: 0.8, noNaN: true }),
                    fc.integer({ min: 10, max: 149 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    (zone, progressFraction, awayDuration, now) => {
                        const heldFor = progressFraction * DEFAULT_DWELL_CONFIG.dwellDuration;
                        const state = {
                            zone,
                            heldFor,
                            awayFor: 0,
                            latchedZone: null,
                            latchAwayFor: 0,
                            restUntil: now - 1000,
                            lastTime: now,
                        };

                        const middleLook: Look = { kind: 'middle' };
                        const awayResult = updateDwell(
                            state,
                            middleLook,
                            now + awayDuration,
                            DEFAULT_DWELL_CONFIG,
                        );

                        const zoneLook: Look = { kind: 'zone', zone };
                        const returnResult = updateDwell(
                            awayResult.state,
                            zoneLook,
                            now + awayDuration + 10,
                            DEFAULT_DWELL_CONFIG,
                        );

                        const progressBefore = getProgress(state, DEFAULT_DWELL_CONFIG);
                        const progressAfter = getProgress(returnResult.state, DEFAULT_DWELL_CONFIG);

                        expect(progressAfter).toBeGreaterThanOrEqual(progressBefore * 0.9);
                    },
                ),
            );
        });
    });

    describe('REST Period Blocking', () => {
        // Validates: Requirement 4.3
        it('no progress during rest period', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 0, max: 5 }) as fc.Arbitrary<ZoneId>,
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 10, max: 399 }),
                    (zone, now, restDuration) => {
                        const state = {
                            zone: null,
                            heldFor: 0,
                            awayFor: 0,
                            latchedZone: null,
                            latchAwayFor: 0,
                            restUntil: now + DEFAULT_DWELL_CONFIG.restPeriod,
                            lastTime: now,
                        };

                        const look: Look = { kind: 'zone', zone };
                        const result = updateDwell(
                            state,
                            look,
                            now + restDuration,
                            DEFAULT_DWELL_CONFIG,
                        );

                        expect(result.state.heldFor).toBe(0);
                        expect(result.selection).toBe(null);
                    },
                ),
            );
        });
    });

    describe('Dwell Duration Bounds', () => {
        // Validates: Requirement 3.11
        it('selection occurs after configured dwell duration', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 500, max: 2500 }),
                    fc.integer({ min: 0, max: 5 }) as fc.Arbitrary<ZoneId>,
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    (dwellDuration, zone, startTime, stepMs) => {
                        const config = { ...DEFAULT_DWELL_CONFIG, dwellDuration };
                        let state = initialDwellState(startTime);
                        const look: Look = { kind: 'zone', zone };
                        let time = startTime;

                        const steps = Math.ceil(dwellDuration / stepMs) + 2;
                        let selectionOccurred = false;

                        for (let i = 0; i < steps; i++) {
                            time += stepMs;
                            const result = updateDwell(state, look, time, config);
                            if (result.selection !== null) {
                                selectionOccurred = true;
                                break;
                            }
                            state = result.state;
                        }

                        expect(selectionOccurred).toBe(true);
                    },
                ),
            );
        });
    });

    describe('Closed Eyes Freeze Dwell', () => {
        // Validates: Requirement 20.2
        it('progress unchanged during eye closure', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 0, max: 5 }) as fc.Arbitrary<ZoneId>,
                    fc.double({ min: 0.1, max: 0.9, noNaN: true }),
                    fc.integer({ min: 100, max: 5000 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    (zone, progressFraction, closureDuration, now) => {
                        const heldFor = progressFraction * DEFAULT_DWELL_CONFIG.dwellDuration;
                        const state = {
                            zone,
                            heldFor,
                            awayFor: 0,
                            latchedZone: null,
                            latchAwayFor: 0,
                            restUntil: now - 1000,
                            lastTime: now,
                        };

                        const progressBefore = getProgress(state, DEFAULT_DWELL_CONFIG);

                        const closedLook: Look = { kind: 'closed' };
                        const result = updateDwell(
                            state,
                            closedLook,
                            now + closureDuration,
                            DEFAULT_DWELL_CONFIG,
                        );

                        const progressAfter = getProgress(result.state, DEFAULT_DWELL_CONFIG);

                        expect(progressAfter).toBe(progressBefore);
                    },
                ),
            );
        });
    });

    describe('basic dwell', () => {
        it('accumulates progress on zone', () => {
            const now = 1000;
            const initState = initialDwellState(now);
            const look: Look = { kind: 'zone', zone: 0 };

            let time = now;
            let state = initState;

            while (time < now + 500) {
                time += 50;
                const result = updateDwell(state, look, time, DEFAULT_DWELL_CONFIG);
                state = result.state;
            }

            expect(getProgress(state, DEFAULT_DWELL_CONFIG)).toBeCloseTo(0.5, 1);

            while (time < now + 1100) {
                time += 50;
                const result = updateDwell(state, look, time, DEFAULT_DWELL_CONFIG);
                if (result.selection !== null) {
                    expect(result.selection).toBe(0);
                    return;
                }
                state = result.state;
            }

            expect.fail('No selection occurred');
        });

        it('resets on zone change', () => {
            const now = 1000;
            const initState = initialDwellState(now);

            let time = now;
            let state = initState;

            while (time < now + 500) {
                time += 50;
                const result = updateDwell(
                    state,
                    { kind: 'zone', zone: 0 },
                    time,
                    DEFAULT_DWELL_CONFIG,
                );
                state = result.state;
            }

            expect(getProgress(state, DEFAULT_DWELL_CONFIG)).toBeCloseTo(0.5, 1);

            time += 200;
            const result2 = updateDwell(
                state,
                { kind: 'zone', zone: 1 },
                time,
                DEFAULT_DWELL_CONFIG,
            );

            expect(getProgress(result2.state, DEFAULT_DWELL_CONFIG)).toBeLessThan(0.3);
        });
    });
});
