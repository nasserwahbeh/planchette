import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
    initialScanState,
    type ScanState,
    updateScan,
    restartScan,
    DEFAULT_SCAN_CONFIG,
} from '../../src/core/scan';

describe('scan', () => {
    describe('Scan Cycle Completeness', () => {
        // Feature: talking-board, Property 11
        // Validates: Requirement 5.7
        it('visits each zone exactly once per cycle', () => {
            fc.assert(
                fc.property(fc.integer({ min: 1000, max: 10000 }), (startTime) => {
                    let state = initialScanState(startTime);
                    const visited = new Set<number>();
                    const cycleTime = 6 * DEFAULT_SCAN_CONFIG.scanStep;
                    const steps = Math.ceil(cycleTime / 50);

                    for (let i = 0; i < steps; i++) {
                        visited.add(state.zone);
                        state = updateScan(state, false, startTime + i * 50, DEFAULT_SCAN_CONFIG);
                    }

                    expect(visited.size).toBe(6);
                }),
            );
        });
    });

    describe('Scan Step Bounds', () => {
        // Feature: talking-board, Property 18
        // Validates: Requirement 5.4
        it('advances after configured scan step', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 800, max: 3000 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    (scanStep, startTime) => {
                        const config = { ...DEFAULT_SCAN_CONFIG, scanStep };
                        let state = initialScanState(startTime);
                        const initialZone = state.zone;

                        const steps = Math.ceil(scanStep / 50);
                        for (let i = 0; i < steps + 1; i++) {
                            state = updateScan(state, false, startTime + i * 50, config);
                        }

                        expect(state.zone).not.toBe(initialZone);
                    },
                ),
            );
        });
    });

    describe('Closed Eyes Hold The Planchette', () => {
        // Feature: talking-board, Property 22
        // Validates: Requirement 20.4
        it('zone unchanged during eye closure', () => {
            fc.assert(
                fc.property(
                    fc.integer({ min: 100, max: 5000 }),
                    fc.integer({ min: 1000, max: 10000 }),
                    (closureDuration, now) => {
                        let state = initialScanState(now);
                        const zoneBefore = state.zone;

                        state = updateScan(state, true, now + closureDuration, DEFAULT_SCAN_CONFIG);

                        expect(state.zone).toBe(zoneBefore);
                    },
                ),
            );
        });
    });

    describe('basic scan', () => {
        it('starts at zone 0', () => {
            const state = initialScanState(1000);
            expect(state.zone).toBe(0);
        });

        it('advances to next zone after scan step', () => {
            const now = 1000;
            let state = initialScanState(now);

            state = updateScan(
                state,
                false,
                now + DEFAULT_SCAN_CONFIG.scanStep + 100,
                DEFAULT_SCAN_CONFIG,
            );
            expect(state.zone).toBe(1);
        });

        it('cycles back to 0 after zone 5', () => {
            const now = 1000;
            let state: ScanState = { ...initialScanState(now), zone: 5 };

            state = updateScan(
                state,
                false,
                now + DEFAULT_SCAN_CONFIG.scanStep + 100,
                DEFAULT_SCAN_CONFIG,
            );
            expect(state.zone).toBe(0);
        });

        it('restartScan returns to zone 0 with rest', () => {
            const now = 1000;
            const state = restartScan(now, DEFAULT_SCAN_CONFIG);

            expect(state.zone).toBe(0);
            expect(state.restUntil).toBeGreaterThan(now);
        });

        it('does not advance during rest period', () => {
            const now = 1000;
            const state = restartScan(now, DEFAULT_SCAN_CONFIG);

            const result = updateScan(state, false, now + 100, DEFAULT_SCAN_CONFIG);
            expect(result.zone).toBe(0);
            expect(result.elapsed).toBe(0);
        });
    });
});
