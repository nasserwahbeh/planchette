import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
    getZoneAt,
    isInMiddle,
    getCluster,
    getSignInCluster,
    getZoneBounds,
    ALL_CLUSTERS,
    type Point,
    type ZoneId,
} from '../../src/core/board';

describe('board', () => {
    describe('Middle Zone Safety', () => {
        // Validates: Requirement 1.5
        it('never selects when looking in the middle', () => {
            fc.assert(
                fc.property(
                    fc.double({ min: 0, max: 1, noNaN: true }),
                    fc.double({ min: 0.36, max: 0.64, noNaN: true }),
                    (x, y) => {
                        const point: Point = { x, y };
                        const zone = getZoneAt(point);
                        expect(zone).toBe(null);
                    },
                ),
            );
        });
    });

    describe('Two-Look Reachability', () => {
        // Validates: Requirement 2.11
        it('every sign is reachable in exactly two selections', () => {
            const paths = new Map<string, string>();

            for (let clusterZone = 0; clusterZone < 6; clusterZone++) {
                const cluster = getCluster(clusterZone as ZoneId);
                for (let signPos = 0; signPos < 6; signPos++) {
                    const sign = getSignInCluster(cluster, signPos as ZoneId);
                    const signKey = JSON.stringify(sign);
                    const path = `${clusterZone},${signPos}`;

                    if (paths.has(signKey)) {
                        expect.fail(
                            `Sign ${signKey} has multiple paths: ${paths.get(signKey)} and ${path}`,
                        );
                    }
                    paths.set(signKey, path);
                }
            }

            expect(paths.size).toBe(36);
        });
    });

    describe('Cluster Spreading Consistency', () => {
        // Validates: Requirement 2.10
        it('sign at position P in cluster spreads to zone P', () => {
            for (let clusterZone = 0; clusterZone < 6; clusterZone++) {
                const cluster = getCluster(clusterZone as ZoneId);
                for (let position = 0; position < 6; position++) {
                    const signAtPosition = cluster.signs[position];
                    const signViaGetter = getSignInCluster(cluster, position as ZoneId);
                    expect(signViaGetter).toEqual(signAtPosition);
                }
            }
        });
    });

    describe('review: clusters', () => {
        it('cluster 3 is S T U V W X', () => {
            const cluster = getCluster(3);
            expect(cluster.signs[0]).toEqual({ kind: 'letter', value: 'S' });
            expect(cluster.signs[1]).toEqual({ kind: 'letter', value: 'T' });
            expect(cluster.signs[2]).toEqual({ kind: 'letter', value: 'U' });
            expect(cluster.signs[3]).toEqual({ kind: 'letter', value: 'V' });
            expect(cluster.signs[4]).toEqual({ kind: 'letter', value: 'W' });
            expect(cluster.signs[5]).toEqual({ kind: 'letter', value: 'X' });
        });

        it('cluster 4 is Y Z space YES NO delete', () => {
            const cluster = getCluster(4);
            expect(cluster.signs[0]).toEqual({ kind: 'letter', value: 'Y' });
            expect(cluster.signs[1]).toEqual({ kind: 'letter', value: 'Z' });
            expect(cluster.signs[2]).toEqual({ kind: 'space' });
            expect(cluster.signs[3]).toEqual({ kind: 'yes' });
            expect(cluster.signs[4]).toEqual({ kind: 'no' });
            expect(cluster.signs[5]).toEqual({ kind: 'delete' });
        });

        it('cluster 5 is whispers 0-3, bell, speak', () => {
            const cluster = getCluster(5);
            expect(cluster.signs[0]).toEqual({ kind: 'whisper', index: 0 });
            expect(cluster.signs[1]).toEqual({ kind: 'whisper', index: 1 });
            expect(cluster.signs[2]).toEqual({ kind: 'whisper', index: 2 });
            expect(cluster.signs[3]).toEqual({ kind: 'whisper', index: 3 });
            expect(cluster.signs[4]).toEqual({ kind: 'bell' });
            expect(cluster.signs[5]).toEqual({ kind: 'speak' });
        });
    });

    describe('review: middle', () => {
        it('middle is full width from 0.36 to 0.64', () => {
            expect(isInMiddle({ x: 0, y: 0.5 })).toBe(true);
            expect(isInMiddle({ x: 1, y: 0.5 })).toBe(true);
            expect(isInMiddle({ x: 0.5, y: 0.36 })).toBe(true);
            expect(isInMiddle({ x: 0.5, y: 0.64 })).toBe(true);
            expect(isInMiddle({ x: 0.5, y: 0.35 })).toBe(false);
            expect(isInMiddle({ x: 0.5, y: 0.65 })).toBe(false);
        });

        it('getZoneAt agrees with isInMiddle', () => {
            const middlePoints: Point[] = [
                { x: 0, y: 0.5 },
                { x: 0.5, y: 0.5 },
                { x: 1, y: 0.5 },
                { x: 0.1, y: 0.4 },
                { x: 0.9, y: 0.6 },
            ];

            for (const point of middlePoints) {
                if (isInMiddle(point)) {
                    expect(getZoneAt(point)).toBe(null);
                }
            }
        });
    });

    describe('review: looking away', () => {
        it('point more than 0.35 outside on x returns null', () => {
            expect(getZoneAt({ x: -0.36, y: 0.1 })).toBe(null);
            expect(getZoneAt({ x: 1.36, y: 0.1 })).toBe(null);
        });

        it('point more than 0.35 outside on y returns null', () => {
            expect(getZoneAt({ x: 0.5, y: -0.36 })).toBe(null);
            expect(getZoneAt({ x: 0.5, y: 1.36 })).toBe(null);
        });

        it('point exactly 0.35 outside still counts', () => {
            expect(getZoneAt({ x: -0.35, y: 0.1 })).toBe(0);
            expect(getZoneAt({ x: 1.35, y: 0.1 })).toBe(2);
            expect(getZoneAt({ x: 0.1, y: -0.35 })).toBe(0);
            expect(getZoneAt({ x: 0.1, y: 1.35 })).toBe(3);
        });
    });

    describe('review: stickiness', () => {
        it('stays inside current zone when inside expanded bounds', () => {
            const bounds = getZoneBounds(0);
            const nearEdge = {
                x: bounds.x + bounds.width + 0.03,
                y: bounds.y + bounds.height / 2,
            };

            expect(getZoneAt(nearEdge, 0)).toBe(0);
        });

        it('switches when outside expanded bounds', () => {
            const bounds = getZoneBounds(0);
            const farAway = {
                x: bounds.x + bounds.width + 0.05,
                y: bounds.y + bounds.height / 2,
            };

            expect(getZoneAt(farAway, 0)).not.toBe(0);
        });
    });

    describe('zone detection', () => {
        it('returns null for middle coordinates', () => {
            expect(isInMiddle({ x: 0.5, y: 0.5 })).toBe(true);
            expect(getZoneAt({ x: 0.5, y: 0.5 })).toBe(null);
        });

        it('returns zones for valid coordinates', () => {
            expect(getZoneAt({ x: 0.1, y: 0.1 })).toBe(0);
            expect(getZoneAt({ x: 0.5, y: 0.1 })).toBe(1);
            expect(getZoneAt({ x: 0.9, y: 0.1 })).toBe(2);
            expect(getZoneAt({ x: 0.1, y: 0.9 })).toBe(3);
            expect(getZoneAt({ x: 0.5, y: 0.9 })).toBe(4);
            expect(getZoneAt({ x: 0.9, y: 0.9 })).toBe(5);
        });

        it('handles extended zone boundaries', () => {
            expect(getZoneAt({ x: -0.2, y: 0.1 })).toBe(0);
            expect(getZoneAt({ x: 1.2, y: 0.1 })).toBe(2);
        });
    });

    describe('clusters', () => {
        it('has 6 clusters', () => {
            expect(ALL_CLUSTERS.length).toBe(6);
        });

        it('each cluster has 6 signs', () => {
            for (const cluster of ALL_CLUSTERS) {
                expect(cluster.signs.length).toBe(6);
            }
        });
    });
});
