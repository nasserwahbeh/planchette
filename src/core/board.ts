const COLUMNS = 3;
const TOP_ROW_END = 0.36;
const BOTTOM_ROW_START = 0.64;
const OVERSHOOT = 0.35;
const STICKINESS = 0.04;
const ROUNDING = 1e-9;

/** The six areas: 0 to 2 across the top, 3 to 5 across the bottom. */
export type ZoneId = 0 | 1 | 2 | 3 | 4 | 5;

/** A place on the board. 0 to 1 from left to right and from top to bottom. */
export interface Point {
    readonly x: number;
    readonly y: number;
}

export interface Rect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}

/** One of the 36 things that can be chosen. */
export type SignType =
    | { readonly kind: 'letter'; readonly value: string }
    | { readonly kind: 'space' }
    | { readonly kind: 'yes' }
    | { readonly kind: 'no' }
    | { readonly kind: 'delete' }
    | { readonly kind: 'whisper'; readonly index: 0 | 1 | 2 | 3 }
    | { readonly kind: 'bell' }
    | { readonly kind: 'speak' };

/** Six signs, in the order of the zones they spread to. */
export interface Cluster {
    readonly signs: readonly [SignType, SignType, SignType, SignType, SignType, SignType];
}

const letter = (value: string): SignType => ({ kind: 'letter', value });

/** Every zone, in order. */
export const ZONES: readonly ZoneId[] = [0, 1, 2, 3, 4, 5];

/** What each zone holds before the first look. */
export const ALL_CLUSTERS: readonly [Cluster, Cluster, Cluster, Cluster, Cluster, Cluster] = [
    { signs: [letter('A'), letter('B'), letter('C'), letter('D'), letter('E'), letter('F')] },
    { signs: [letter('G'), letter('H'), letter('I'), letter('J'), letter('K'), letter('L')] },
    { signs: [letter('M'), letter('N'), letter('O'), letter('P'), letter('Q'), letter('R')] },
    { signs: [letter('S'), letter('T'), letter('U'), letter('V'), letter('W'), letter('X')] },
    {
        signs: [
            letter('Y'),
            letter('Z'),
            { kind: 'space' },
            { kind: 'yes' },
            { kind: 'no' },
            { kind: 'delete' },
        ],
    },
    {
        signs: [
            { kind: 'whisper', index: 0 },
            { kind: 'whisper', index: 1 },
            { kind: 'whisper', index: 2 },
            { kind: 'whisper', index: 3 },
            { kind: 'bell' },
            { kind: 'speak' },
        ],
    },
];

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

const isWithin = (value: number, start: number, length: number, margin: number) =>
    value >= start - margin && value <= start + length + margin;

/** The area a zone covers. */
export function getZoneBounds(zone: ZoneId): Rect {
    const isTop = zone < COLUMNS;

    return {
        x: (zone % COLUMNS) / COLUMNS,
        y: isTop ? 0 : BOTTOM_ROW_START,
        width: 1 / COLUMNS,
        height: isTop ? TOP_ROW_END : 1 - BOTTOM_ROW_START,
    };
}

/** The point in the middle of a zone, where the planchette rests. */
export function getZoneCenter(zone: ZoneId): Point {
    const bounds = getZoneBounds(zone);

    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

/** Whether a point is in the resting band across the middle, where looking does nothing. */
export function isInMiddle(point: Point): boolean {
    return point.y >= TOP_ROW_END && point.y <= BOTTOM_ROW_START;
}

/**
 * The zone at a point, or null in the middle and beyond the edges.
 * Estimates often land a little outside the screen, so those count as the nearest zone.
 * `current` is kept until the gaze is clearly out of it, so it does not flicker at a border.
 */
export function getZoneAt(point: Point, current: ZoneId | null = null): ZoneId | null {
    const margin = OVERSHOOT + ROUNDING;

    if (!isWithin(point.x, 0, 1, margin) || !isWithin(point.y, 0, 1, margin)) {
        return null;
    }

    const onBoard: Point = { x: clamp(point.x), y: clamp(point.y) };

    const contains = (zone: ZoneId, stickiness: number) => {
        const bounds = getZoneBounds(zone);

        return (
            isWithin(onBoard.x, bounds.x, bounds.width, stickiness) &&
            isWithin(onBoard.y, bounds.y, bounds.height, stickiness)
        );
    };

    if (current !== null && contains(current, STICKINESS)) {
        return current;
    }

    return isInMiddle(onBoard) ? null : (ZONES.find((zone) => contains(zone, 0)) ?? null);
}

/** The cluster a zone holds before the first look. */
export function getCluster(zone: ZoneId): Cluster {
    return ALL_CLUSTERS[zone];
}

/** The sign that spreads to a zone when its cluster opens. */
export function getSignInCluster(cluster: Cluster, position: ZoneId): SignType {
    return cluster.signs[position];
}
