import { getZoneAt, getZoneCenter, ZONES } from './board';
import type { Point, ZoneId } from './board';

const DEFAULT_RIDGE = 0.1;
const SMALLEST_PIVOT = 1e-10;

// Softens the pull of an anchor very close to it, so noise there is not magnified.
const ANCHOR_SOFTNESS = 0.0004;

/** A place the person is asked to look at. */
export type CalibrationTarget = ZoneId | 'middle';

/** Plain numbers, so the tracker can change its features without touching the maths. */
export interface CalibrationSample {
    readonly features: readonly number[];
    readonly target: CalibrationTarget;
}

/** Where the straight-line fit puts a target, and where that target really is. */
export interface CalibrationAnchor {
    readonly from: Point;
    readonly to: Point;
}

export interface CalibrationModel {
    readonly means: readonly number[];
    readonly scales: readonly number[];
    /** The first weight is the intercept. */
    readonly weightsX: readonly number[];
    readonly weightsY: readonly number[];
    /** Corrects what a straight line cannot: eyes move less for up than for down. */
    readonly anchors: readonly CalibrationAnchor[];
}

export interface CalibrationCheck {
    /** Share of held-out samples read as the right target, 0 to 1. */
    readonly accuracy: number;
    readonly perTarget: ReadonlyMap<CalibrationTarget, number>;
}

/** Every place visited while calibrating. */
export const CALIBRATION_TARGETS: readonly CalibrationTarget[] = [...ZONES, 'middle'];

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

const mean = (values: readonly number[]) => sum(values) / values.length;

const dot = (a: readonly number[], b: readonly number[]) =>
    sum(a.map((value, index) => value * (b[index] ?? 0)));

/** The point a person looks at for each target. */
export function getTargetPoint(target: CalibrationTarget): Point {
    return target === 'middle' ? { x: 0.5, y: 0.5 } : getZoneCenter(target);
}

/** Gaussian elimination with partial pivoting. Null when there is no single answer. */
function solve(
    matrix: readonly (readonly number[])[],
    values: readonly number[],
): readonly number[] | null {
    const [firstRow] = matrix;

    if (!firstRow) {
        return [];
    }

    const rows = matrix.map((row, index) => [...row, values[index] ?? 0]);
    const pivotIndex = rows.reduce(
        (best, row, index) =>
            Math.abs(row[0] ?? 0) > Math.abs(rows[best]?.[0] ?? 0) ? index : best,
        0,
    );
    const pivotRow = rows[pivotIndex] ?? [];
    const pivot = pivotRow[0] ?? 0;

    if (Math.abs(pivot) < SMALLEST_PIVOT) {
        return null;
    }

    const reduced = rows
        .filter((_, index) => index !== pivotIndex)
        .map((row) => {
            const factor = (row[0] ?? 0) / pivot;

            return row.slice(1).map((value, index) => value - factor * (pivotRow[index + 1] ?? 0));
        });

    const rest = solve(
        reduced.map((row) => row.slice(0, -1)),
        reduced.map((row) => row.at(-1) ?? 0),
    );

    return rest && [((pivotRow.at(-1) ?? 0) - dot(rest, pivotRow.slice(1, -1))) / pivot, ...rest];
}

function fitWeights(
    rows: readonly (readonly number[])[],
    values: readonly number[],
    ridge: number,
): readonly number[] | null {
    const width = rows[0]?.length ?? 0;
    const columns = Array.from({ length: width }, (_, column) =>
        rows.map((row) => row[column] ?? 0),
    );

    return solve(
        columns.map((a, row) =>
            columns.map((b, column) => dot(a, b) + (row === column && row > 0 ? ridge : 0)),
        ),
        columns.map((column) => dot(column, values)),
    );
}

const standardise = (
    features: readonly number[],
    means: readonly number[],
    scales: readonly number[],
) => [1, ...features.map((value, index) => (value - (means[index] ?? 0)) / (scales[index] ?? 1))];

function applyWeights(
    model: Omit<CalibrationModel, 'anchors'>,
    features: readonly number[],
): Point {
    const row = standardise(features, model.means, model.scales);

    return { x: dot(row, model.weightsX), y: dot(row, model.weightsY) };
}

/** Standardised ridge regression, then an anchor per target. Null when there is too little to learn from. */
export function fitCalibration(
    samples: readonly CalibrationSample[],
    ridge: number = DEFAULT_RIDGE,
): CalibrationModel | null {
    const width = samples[0]?.features.length ?? 0;

    if (width === 0 || samples.some((sample) => sample.features.length !== width)) {
        return null;
    }

    const columns = Array.from({ length: width }, (_, column) =>
        samples.map((sample) => sample.features[column] ?? 0),
    );
    const means = columns.map(mean);
    const scales = columns.map(
        (column, index) =>
            Math.sqrt(mean(column.map((value) => (value - (means[index] ?? 0)) ** 2))) || 1,
    );
    const rows = samples.map((sample) => standardise(sample.features, means, scales));
    const points = samples.map((sample) => getTargetPoint(sample.target));
    const weightsX = fitWeights(
        rows,
        points.map((point) => point.x),
        ridge,
    );
    const weightsY = fitWeights(
        rows,
        points.map((point) => point.y),
        ridge,
    );

    if (!weightsX || !weightsY) {
        return null;
    }

    const line = { means, scales, weightsX, weightsY };
    const anchors = CALIBRATION_TARGETS.flatMap((target): CalibrationAnchor[] => {
        const landed = samples
            .filter((sample) => sample.target === target)
            .map((sample) => applyWeights(line, sample.features));

        return landed.length === 0
            ? []
            : [
                  {
                      from: {
                          x: mean(landed.map((point) => point.x)),
                          y: mean(landed.map((point) => point.y)),
                      },
                      to: getTargetPoint(target),
                  },
              ];
    });

    return { ...line, anchors };
}

/** Where on the board these eyes are looking. */
export function applyCalibration(model: CalibrationModel, features: readonly number[]): Point {
    const point = applyWeights(model, features);
    const pulls = model.anchors.map(({ from, to }) => ({
        weight: 1 / ((point.x - from.x) ** 2 + (point.y - from.y) ** 2 + ANCHOR_SOFTNESS),
        x: to.x - from.x,
        y: to.y - from.y,
    }));
    const total = sum(pulls.map((pull) => pull.weight));

    if (total === 0) {
        return point;
    }

    return {
        x: point.x + sum(pulls.map((pull) => pull.weight * pull.x)) / total,
        y: point.y + sum(pulls.map((pull) => pull.weight * pull.y)) / total,
    };
}

/** Tests a model on samples it has not seen, by the same rule the live board uses. */
export function checkCalibration(
    model: CalibrationModel,
    heldOut: readonly CalibrationSample[],
): CalibrationCheck {
    const results = heldOut.map(({ features, target }) => ({
        target,
        isRight: (getZoneAt(applyCalibration(model, features)) ?? 'middle') === target,
    }));

    const getShare = (chosen: typeof results) =>
        chosen.length === 0 ? 0 : chosen.filter((result) => result.isRight).length / chosen.length;

    return {
        accuracy: getShare(results),
        perTarget: new Map(
            CALIBRATION_TARGETS.map((target) => [
                target,
                getShare(results.filter((result) => result.target === target)),
            ]),
        ),
    };
}
