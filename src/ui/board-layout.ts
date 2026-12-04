import { ALL_CLUSTERS, getSignInCluster, getZoneCenter, ZONES } from '../core/board';
import type { Cluster, SignType, ZoneId } from '../core/board';

const LENS_HEIGHT_SHARE = 0.215;
const LENS_WIDTH_SHARE = 0.25;

// Where signs sit inside the lens, as a share of its width.
const CLUSTER_COLUMN_GAP = 0.27;
const CLUSTER_ROW_GAP = 0.34;

/** Sign size inside a cluster, compared with the size after it spreads out. */
export const CLUSTER_SCALE = 0.4;

const DEGREES_TOWARD_MIDDLE: Readonly<Record<ZoneId, number>> = {
    0: -68,
    1: -68,
    2: 68,
    3: 248,
    4: 112,
    5: 112,
};

/** The board's size on screen, in CSS pixels. */
export interface BoardSize {
    readonly width: number;
    readonly height: number;
}

export interface Placement {
    readonly x: number;
    readonly y: number;
    readonly scale: number;
    readonly opacity: number;
}

/** A sign and the cluster and place it belongs to. */
export interface PlacedSign {
    readonly key: string;
    readonly sign: SignType;
    readonly cluster: Cluster;
    readonly home: ZoneId;
    readonly place: ZoneId;
}

/** All 36 signs, in reading order. */
export const PLACED_SIGNS: readonly PlacedSign[] = ZONES.flatMap((home) =>
    ZONES.map((place) => {
        const cluster = ALL_CLUSTERS[home];

        return {
            key: `${home}-${place}`,
            sign: getSignInCluster(cluster, place),
            cluster,
            home,
            place,
        };
    }),
);

export function getLensSize(size: BoardSize): number {
    return Math.min(size.height * LENS_HEIGHT_SHARE, size.width * LENS_WIDTH_SHARE);
}

/** Which way the planchette points: always in from the edge, so it never covers a neighbour. */
export function getPlanchetteAngle(zone: ZoneId | null): number {
    return zone === null ? 0 : DEGREES_TOWARD_MIDDLE[zone];
}

/** Where the planchette's lens goes. Null is its resting place in the middle. */
export function getPlanchettePoint(zone: ZoneId | null, size: BoardSize) {
    const center = zone === null ? { x: 0.5, y: 0.5 } : getZoneCenter(zone);

    return { x: center.x * size.width, y: center.y * size.height };
}

/** Where a sign goes, given the cluster that has been opened, if any. */
export function getSignPlacement(
    placed: PlacedSign,
    opened: Cluster | null,
    size: BoardSize,
): Placement {
    if (opened === placed.cluster) {
        const center = getZoneCenter(placed.place);

        return { x: center.x * size.width, y: center.y * size.height, scale: 1, opacity: 1 };
    }

    const lens = getLensSize(size);
    const home = getZoneCenter(placed.home);
    const column = (placed.place % 3) - 1;
    const row = placed.place < 3 ? -0.5 : 0.5;

    return {
        x: home.x * size.width + column * CLUSTER_COLUMN_GAP * lens,
        y: home.y * size.height + row * CLUSTER_ROW_GAP * lens,
        scale: CLUSTER_SCALE,
        opacity: opened === null ? 1 : 0,
    };
}
