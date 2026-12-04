import { getZoneAt, getZoneCenter, ZONES } from './board';
import type { Point, ZoneId } from './board';

const SMALLEST_PIVOT = 1e-10;

// Eye features run from about 0 to 1. Less movement than this is the camera, not the person.
const SMALLEST_SCALE = 0.004;

// Two visits never match exactly. This much extra spread keeps the model from trusting a feature
// only because it happened to hold still.
const DEFAULT_SHRINKAGE = 0.05;

/** A place the person is asked to look at. */
export type CalibrationTarget = ZoneId | 'middle';

/** Plain numbers, so the tracker can change its features without touching the maths. */
export interface CalibrationSample {
    readonly features: readonly number[];
    readonly target: CalibrationTarget;
}

/** How strongly one set of eye features speaks for one target. */
export interface TargetScore {
    readonly target: CalibrationTarget;
    /** The first weight is the intercept. */
    readonly weights: readonly number[];
}

export interface CalibrationModel {
    readonly means: readonly number[];
    readonly scales: readonly number[];
    readonly scores: readonly TargetScore[];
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

const getColumns = (rows: readonly (readonly number[])[]) =>
    (rows[0] ?? []).map((_, column) => rows.map((row) => row[column] ?? 0));

const standardise = (
    features: readonly number[],
    means: readonly number[],
    scales: readonly number[],
) => features.map((value, index) => (value - (means[index] ?? 0)) / (scales[index] ?? 1));

/**
 * Linear discriminant analysis: learns where each target sits among the eye features and how much
 * each feature shakes on its own, so a noisy one counts for less. Null when there is too little to learn.
 */
export function fitCalibration(
    samples: readonly CalibrationSample[],
    shrinkage: number = DEFAULT_SHRINKAGE,
): CalibrationModel | null {
    const width = samples[0]?.features.length ?? 0;

    if (width === 0 || samples.some((sample) => sample.features.length !== width)) {
        return null;
    }

    const columns = getColumns(samples.map((sample) => sample.features));
    const means = columns.map(mean);
    const scales = columns.map((column, index) =>
        Math.max(
            Math.sqrt(mean(column.map((value) => (value - (means[index] ?? 0)) ** 2))),
            SMALLEST_SCALE,
        ),
    );

    const groups = CALIBRATION_TARGETS.map((target) => {
        const rows = samples
            .filter((sample) => sample.target === target)
            .map((sample) => standardise(sample.features, means, scales));

        return { target, rows, center: getColumns(rows).map(mean) };
    }).filter((group) => group.rows.length > 0);

    if (groups.length < 2) {
        return null;
    }

    const shakes = getColumns(
        groups.flatMap(({ rows, center }) =>
            rows.map((row) => row.map((value, index) => value - (center[index] ?? 0))),
        ),
    );
    const covariance = shakes.map((a, row) =>
        shakes.map((b, column) => dot(a, b) / samples.length + (row === column ? shrinkage : 0)),
    );

    const scores = groups.flatMap(({ target, center }): TargetScore[] => {
        const weights = solve(covariance, center);

        return weights ? [{ target, weights: [-dot(weights, center) / 2, ...weights] }] : [];
    });

    return scores.length === groups.length ? { means, scales, scores } : null;
}

/** Where on the board these eyes are looking: the targets, averaged by how likely each one is. */
export function applyCalibration(model: CalibrationModel, features: readonly number[]): Point {
    const row = [1, ...standardise(features, model.means, model.scales)];
    const scored = model.scores.map(({ target, weights }) => ({
        point: getTargetPoint(target),
        score: dot(row, weights),
    }));
    const best = Math.max(...scored.map(({ score }) => score));
    const likely = scored.map(({ point, score }) => ({ point, share: Math.exp(score - best) }));
    const total = sum(likely.map(({ share }) => share));

    return {
        x: sum(likely.map(({ point, share }) => point.x * share)) / total,
        y: sum(likely.map(({ point, share }) => point.y * share)) / total,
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
