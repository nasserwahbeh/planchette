import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
    followOpenLevel,
    getPersonalBlinkConfig,
    initialBlinkState,
    updateBlink,
    DEFAULT_BLINK_CONFIG,
    type BlinkEvent,
} from '../../src/core/blink';

describe('blink', () => {
    describe('Ordinary Blink Ignored', () => {
        // Validates: Requirement 6.3
        it('closures under 400ms produce ordinary blink', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 50, max: 399 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    (duration, startTime, stepMs) => {
                        let state = initialBlinkState();
                        let time = startTime;

                        let result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                        state = result.state;
                        expect(result.event).toBe(null);

                        while (time < startTime + duration) {
                            const step = Math.min(stepMs, startTime + duration - time);
                            time += step;
                            result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                            state = result.state;
                            expect(result.event).toBe(null);
                        }

                        result = updateBlink(state, 0.3, time, DEFAULT_BLINK_CONFIG);
                        expect(result.event).toBe('ordinary-blink');
                    },
                ),
            );
        });
    });

    describe('Deliberate Closure Selection', () => {
        // Validates: Requirement 6.5
        it('closures 400-999ms produce deliberate closure', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 400, max: 999 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    (duration, startTime, stepMs) => {
                        let state = initialBlinkState();
                        let time = startTime;

                        let result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                        state = result.state;

                        while (time < startTime + duration) {
                            const step = Math.min(stepMs, startTime + duration - time);
                            time += step;
                            result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                            state = result.state;
                            expect(result.event).toBe(null);
                        }

                        result = updateBlink(state, 0.3, time, DEFAULT_BLINK_CONFIG);
                        expect(result.event).toBe('deliberate-closure');
                    },
                ),
            );
        });
    });

    describe('Long Closure Back Navigation', () => {
        // Validates: Requirement 6.7, 6.8
        it('closures 1000-5000ms produce long closure', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 1000, max: 5000 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    (duration, startTime, stepMs) => {
                        let state = initialBlinkState();
                        let time = startTime;

                        let result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                        state = result.state;

                        while (time < startTime + duration) {
                            const step = Math.min(stepMs, startTime + duration - time);
                            time += step;
                            result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                            state = result.state;
                            expect(result.event).toBe(null);
                        }

                        result = updateBlink(state, 0.3, time, DEFAULT_BLINK_CONFIG);
                        expect(result.event).toBe('long-closure');
                    },
                ),
            );
        });
    });

    describe('Every Closure Has One Meaning', () => {
        // Validates: Requirement 20.5
        it('exactly one event per closure, matching thresholds', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 50, max: 6000 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    fc.integer({ min: 16, max: 50 }),
                    (duration, startTime, stepMs) => {
                        let state = initialBlinkState();
                        let time = startTime;
                        let eventCount = 0;
                        let finalEvent: BlinkEvent | null = null;

                        let result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                        state = result.state;
                        if (result.event) {
                            eventCount++;
                        }

                        while (time < startTime + duration) {
                            const step = Math.min(stepMs, startTime + duration - time);
                            time += step;
                            result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                            state = result.state;
                            if (result.event) {
                                eventCount++;
                                finalEvent = result.event;
                            }
                        }

                        result = updateBlink(state, 0.3, time, DEFAULT_BLINK_CONFIG);
                        if (result.event) {
                            eventCount++;
                            finalEvent = result.event;
                        }

                        expect(eventCount).toBe(1);

                        if (duration > DEFAULT_BLINK_CONFIG.asleepFrom) {
                            expect(finalEvent).toBe('asleep');
                        } else if (duration >= DEFAULT_BLINK_CONFIG.longFrom) {
                            expect(finalEvent).toBe('long-closure');
                        } else if (duration >= DEFAULT_BLINK_CONFIG.deliberateFrom) {
                            expect(finalEvent).toBe('deliberate-closure');
                        } else {
                            expect(finalEvent).toBe('ordinary-blink');
                        }
                    },
                ),
            );
        });
    });

    describe('review: exactly 5000 is long closure', () => {
        it('5000ms is still a long closure', () => {
            let state = initialBlinkState();
            let time = 1000;

            let result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
            state = result.state;

            while (time < 6000) {
                time += 50;
                result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                state = result.state;
            }

            result = updateBlink(state, 0.3, 6000, DEFAULT_BLINK_CONFIG);
            expect(result.event).toBe('long-closure');
        });

        it('over 5000ms is asleep', () => {
            let state = initialBlinkState();
            let time = 1000;

            let result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
            state = result.state;

            while (time < 6001) {
                time += 50;
                result = updateBlink(state, 0.6, time, DEFAULT_BLINK_CONFIG);
                state = result.state;
            }

            result = updateBlink(state, 0.3, time, DEFAULT_BLINK_CONFIG);
            expect(result.event).toBe('asleep');
        });
    });

    describe('basic blink', () => {
        it('starts with eyes open', () => {
            const state = initialBlinkState();
            expect(state.closedSince).toBe(null);
        });

        it('detects eye closure', () => {
            const initState = initialBlinkState();
            const result = updateBlink(initState, 0.6, 1000, DEFAULT_BLINK_CONFIG);

            expect(result.state.closedSince).toBe(1000);
            expect(result.event).toBe(null);
        });

        it('uses hysteresis for opening', () => {
            let state = initialBlinkState();

            state = updateBlink(state, 0.6, 1000, DEFAULT_BLINK_CONFIG).state;
            expect(state.closedSince).toBe(1000);

            state = updateBlink(state, 0.4, 1100, DEFAULT_BLINK_CONFIG).state;
            expect(state.closedSince).toBe(1000);

            const result = updateBlink(state, 0.3, 1200, DEFAULT_BLINK_CONFIG);
            expect(result.state.closedSince).toBe(null);
            expect(result.event).toBe('ordinary-blink');
        });
    });
});

describe('personal blink thresholds', () => {
    // Validates: Requirement 20.9
    it('are always within reach of a real closure, whatever was seen before', () => {
        fc.assert(
            fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (openLevel) => {
                const config = getPersonalBlinkConfig(openLevel);

                expect(config.closeAbove).toBeLessThan(0.6);
                expect(config.closeAbove).toBeGreaterThan(config.openBelow);
                expect(config.openBelow).toBeGreaterThan(Math.min(openLevel, 0.35));
            }),
        );
    });

    it('follow the open eyes slowly', () => {
        expect(followOpenLevel(0.1, 0.5, 33)).toBeLessThan(0.11);
        expect(followOpenLevel(0.1, 0.5, 60_000)).toBeCloseTo(0.5, 2);
    });
});
