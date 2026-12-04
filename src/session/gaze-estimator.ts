import { getZoneAt } from '../core/board';
import type { Point, ZoneId } from '../core/board';
import { applyCalibration } from '../core/calibration';
import type { CalibrationModel } from '../core/calibration';
import { filter, getValue, initialFilterState } from '../core/filter';
import type { FilterConfig, FilterState } from '../core/filter';
import { GAZE_BLOCKS } from '../tracking/eye-reading';

// Board widths per second. One frame is right about six times in seven. Half a second of frames
// is right far more often, so the filter leans on the past until the eyes really move.
const GAZE_FILTER: FilterConfig = { minCutoff: 0.7, beta: 1.8, dcutoff: 1.2 };

/** Turns eye features into the area being looked at, remembering just enough to stay steady. */
export class GazeEstimator {
    #x: FilterState | null = null;
    #y: FilterState | null = null;
    #zone: ZoneId | null = null;

    /** Forget the last position, so the next look starts clean. */
    reset(): void {
        this.#x = null;
        this.#y = null;
        this.#zone = null;
    }

    estimate(model: CalibrationModel, features: ArrayLike<number>, now: number): ZoneId | null {
        const raw = applyCalibration(model, features, GAZE_BLOCKS);

        this.#x = this.#x
            ? filter(this.#x, raw.x, now, GAZE_FILTER)
            : initialFilterState(raw.x, now);
        this.#y = this.#y
            ? filter(this.#y, raw.y, now, GAZE_FILTER)
            : initialFilterState(raw.y, now);

        const point: Point = { x: getValue(this.#x), y: getValue(this.#y) };
        this.#zone = getZoneAt(point, this.#zone);

        return this.#zone;
    }
}
