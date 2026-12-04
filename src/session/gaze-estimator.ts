import { getZoneAt } from '../core/board';
import type { Point, ZoneId } from '../core/board';
import { applyCalibration } from '../core/calibration';
import type { CalibrationModel } from '../core/calibration';
import { filter, getValue, initialFilterState } from '../core/filter';
import type { FilterConfig, FilterState } from '../core/filter';

// Board widths per second. Steady on a fixation, quick to follow a real glance.
const GAZE_FILTER: FilterConfig = { minCutoff: 1.3, beta: 4, dcutoff: 2 };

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

    estimate(model: CalibrationModel, features: readonly number[], now: number): ZoneId | null {
        const raw = applyCalibration(model, features);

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
