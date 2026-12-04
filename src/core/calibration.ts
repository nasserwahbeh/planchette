import { getZoneAt, getZoneCenter, ZONES } from './board';
import type { Point, ZoneId } from './board';

// From trusting the examples closely to barely at all.
const STRICTNESS_CHOICES = [0.003, 0.01, 0.03, 0.1, 0.3, 1, 3];
const DEFAULT_STRICTNESS = 0.1;

// Features beyond this many deviations are damage, such as a reflection, not information.
const LARGEST_DEVIATION = 4;
const SMALLEST_SCALE = 1e-3;

/** A place the person is asked to look at. */
export type CalibrationTarget = ZoneId | 'middle';

/** One camera frame, and where the person was looking. */
export interface CalibrationSample {
    readonly features: Float32Array;
    readonly target: CalibrationTarget;
    /** Where exactly the light was. */
    readonly point: Point;
    /** Frames from one round belong together: posture and light hardly change within it. */
    readonly visit: number;
}

/** A run of features that share one vote, however many numbers it holds. */
export interface FeatureBlock {
    readonly length: number;
    readonly weight: number;
}

/** What was learned about one person's eyes: a weight for every feature, and no pictures. */
export interface CalibrationModel {
    readonly means: Float32Array;
    readonly scales: Float32Array;
    readonly weightsX: Float32Array;
    readonly weightsY: Float32Array;
    readonly center: Point;
}

export interface CalibrationCheck {
    /** Share of unseen frames read as the right target, 0 to 1. */
    readonly accuracy: number;
    readonly perTarget: ReadonlyMap<CalibrationTarget, number>;
}

/** Every place that is tested after calibrating. */
export const CALIBRATION_TARGETS: readonly CalibrationTarget[] = [...ZONES, 'middle'];

/** The point in the middle of each target. */
export function getTargetPoint(target: CalibrationTarget): Point {
    return target === 'middle' ? { x: 0.5, y: 0.5 } : getZoneCenter(target);
}

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
    let total = 0;

    for (let index = 0; index < a.length; index += 1) {
        total += (a[index] ?? 0) * (b[index] ?? 0);
    }

    return total;
}

/** Solves for both coordinates at once by Cholesky. Null when the matrix is not positive. */
function solve(
    similarities: readonly Float64Array[],
    strictness: number,
    points: readonly Point[],
): { readonly x: Float64Array; readonly y: Float64Array } | null {
    const size = similarities.length;
    const lower: Float64Array[] = [];

    for (let row = 0; row < size; row += 1) {
        const current = new Float64Array(size);
        const source = similarities[row];

        for (let column = 0; column <= row; column += 1) {
            const other = column === row ? current : lower[column];
            let value = source?.[column] ?? 0;

            for (let index = 0; index < column; index += 1) {
                value -= (current[index] ?? 0) * (other?.[index] ?? 0);
            }

            if (column < row) {
                current[column] = value / (other?.[column] ?? 1);
            } else if (value + strictness > 0) {
                current[column] = Math.sqrt(value + strictness);
            } else {
                return null;
            }
        }

        lower.push(current);
    }

    const substitute = (pick: (point: Point) => number) => {
        const result = Float64Array.from(points, pick);

        for (let row = 0; row < size; row += 1) {
            const current = lower[row];
            let value = result[row] ?? 0;

            for (let index = 0; index < row; index += 1) {
                value -= (current?.[index] ?? 0) * (result[index] ?? 0);
            }

            result[row] = value / (current?.[row] ?? 1);
        }

        for (let row = size - 1; row >= 0; row -= 1) {
            let value = result[row] ?? 0;

            for (let index = row + 1; index < size; index += 1) {
                value -= (lower[index]?.[row] ?? 0) * (result[index] ?? 0);
            }

            result[row] = value / (lower[row]?.[row] ?? 1);
        }

        return result;
    };

    return { x: substitute((point) => point.x), y: substitute((point) => point.y) };
}

function getAveragePoint(points: readonly Point[]): Point {
    const total = points.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }), {
        x: 0,
        y: 0,
    });

    return { x: total.x / points.length, y: total.y / points.length };
}

/** Mean and spread of each feature, with the spread set so that every block gets its own vote. */
function measureFeatures(samples: readonly CalibrationSample[], blocks: readonly FeatureBlock[]) {
    const width = blocks.reduce((total, block) => total + block.length, 0);
    const means = new Float32Array(width);
    const scales = new Float32Array(width);

    samples.forEach(({ features }) => {
        features.forEach((value, index) => {
            means[index] = (means[index] ?? 0) + value / samples.length;
        });
    });

    samples.forEach(({ features }) => {
        features.forEach((value, index) => {
            scales[index] =
                (scales[index] ?? 0) + (value - (means[index] ?? 0)) ** 2 / samples.length;
        });
    });

    let start = 0;

    blocks.forEach((block) => {
        for (let index = start; index < start + block.length; index += 1) {
            const spread = Math.max(Math.sqrt(scales[index] ?? 0), SMALLEST_SCALE);
            scales[index] = spread * Math.sqrt(block.length / block.weight);
        }

        start += block.length;
    });

    return { means, scales };
}

/** Puts every feature on the same footing. */
function standardise(
    features: ArrayLike<number>,
    { means, scales }: Pick<CalibrationModel, 'means' | 'scales'>,
): Float32Array {
    const row = new Float32Array(means.length);

    for (let index = 0; index < row.length; index += 1) {
        row[index] = ((features[index] ?? 0) - (means[index] ?? 0)) / (scales[index] ?? 1);
    }

    return row;
}

function limitDeviations(row: Float32Array, blocks: readonly FeatureBlock[]): Float32Array {
    let start = 0;

    blocks.forEach((block) => {
        const limit = LARGEST_DEVIATION * Math.sqrt(block.weight / block.length);

        for (let index = start; index < start + block.length; index += 1) {
            row[index] = Math.min(Math.max(row[index] ?? 0, -limit), limit);
        }

        start += block.length;
    });

    return row;
}

const pickRows = (matrix: readonly Float64Array[], chosen: readonly number[]) =>
    chosen.map((row) => Float64Array.from(chosen, (column) => matrix[row]?.[column] ?? 0));

/** How far off the model is on visits it has not seen, for one strictness. */
function measureError(
    similarities: readonly Float64Array[],
    samples: readonly CalibrationSample[],
    strictness: number,
): number {
    const visits = [...new Set(samples.map((sample) => sample.visit))];

    return visits.reduce((total, visit) => {
        const known = samples.flatMap((sample, index) => (sample.visit === visit ? [] : [index]));
        const knownPoints = known.map((index) => samples[index]?.point ?? { x: 0, y: 0 });
        const center = getAveragePoint(knownPoints);
        const solution = solve(
            pickRows(similarities, known),
            strictness,
            knownPoints.map((point) => ({ x: point.x - center.x, y: point.y - center.y })),
        );

        if (!solution) {
            return Infinity;
        }

        return samples.reduce((sum, sample, index) => {
            if (sample.visit !== visit) {
                return sum;
            }

            const row = known.map((column) => similarities[index]?.[column] ?? 0);

            return (
                sum +
                (dot(row, solution.x) + center.x - sample.point.x) ** 2 +
                (dot(row, solution.y) + center.y - sample.point.y) ** 2
            );
        }, total);
    }, 0);
}

function chooseStrictness(
    similarities: readonly Float64Array[],
    samples: readonly CalibrationSample[],
): number {
    if (new Set(samples.map((sample) => sample.visit)).size < 2) {
        return DEFAULT_STRICTNESS;
    }

    return STRICTNESS_CHOICES.map((strictness) => ({
        strictness,
        error: measureError(similarities, samples, strictness),
    })).reduce((best, choice) => (choice.error < best.error ? choice : best)).strictness;
}

/**
 * Ridge regression from what the eyes look like to where they look. It picks its own strictness by
 * predicting each visit from the others, because posture and light always change between visits.
 * Null when there is too little to learn from.
 */
export function fitCalibration(
    samples: readonly CalibrationSample[],
    blocks: readonly FeatureBlock[],
): CalibrationModel | null {
    const width = blocks.reduce((total, block) => total + block.length, 0);
    const places = new Set(samples.map(({ point }) => `${point.x},${point.y}`));

    if (places.size < 2 || samples.some((sample) => sample.features.length !== width)) {
        return null;
    }

    const measured = measureFeatures(samples, blocks);
    const rows = samples.map((sample) =>
        limitDeviations(standardise(sample.features, measured), blocks),
    );
    const similarities = rows.map((row, index) => {
        const line = new Float64Array(rows.length);

        for (let other = 0; other <= index; other += 1) {
            line[other] = dot(row, rows[other] ?? row);
        }

        return line;
    });

    similarities.forEach((line, row) => {
        for (let column = row + 1; column < line.length; column += 1) {
            line[column] = similarities[column]?.[row] ?? 0;
        }
    });

    const center = getAveragePoint(samples.map((sample) => sample.point));
    const solution = solve(
        similarities,
        chooseStrictness(similarities, samples),
        samples.map(({ point }) => ({ x: point.x - center.x, y: point.y - center.y })),
    );

    if (!solution) {
        return null;
    }

    const weightsX = new Float32Array(width);
    const weightsY = new Float32Array(width);

    rows.forEach((row, index) => {
        row.forEach((value, feature) => {
            weightsX[feature] = (weightsX[feature] ?? 0) + value * (solution.x[index] ?? 0);
            weightsY[feature] = (weightsY[feature] ?? 0) + value * (solution.y[index] ?? 0);
        });
    });

    return { ...measured, weightsX, weightsY, center };
}

/** Where on the board these eyes are looking. */
export function applyCalibration(
    model: CalibrationModel,
    features: ArrayLike<number>,
    blocks: readonly FeatureBlock[],
): Point {
    const row = limitDeviations(standardise(features, model), blocks);

    return {
        x: model.center.x + dot(row, model.weightsX),
        y: model.center.y + dot(row, model.weightsY),
    };
}

/** Tests a model on looks it has not seen, by the same rule the live board uses. */
export function checkCalibration(
    model: CalibrationModel,
    unseen: readonly CalibrationSample[],
    blocks: readonly FeatureBlock[],
): CalibrationCheck {
    const results = unseen.map(({ features, target }) => ({
        target,
        isRight: (getZoneAt(applyCalibration(model, features, blocks)) ?? 'middle') === target,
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
