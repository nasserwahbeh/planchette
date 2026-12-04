import { checkCalibration, fitCalibration } from '../core/calibration';
import type { CalibrationCheck, CalibrationSample, CalibrationTarget } from '../core/calibration';
import type { SavedCalibration } from '../settings/saved-calibration';
import type { EyeReading } from '../tracking/eye-features';

// Each place is visited twice. The second visit tests what the first one taught.
const FIRST_VISIT: readonly CalibrationTarget[] = ['middle', 0, 5, 1, 3, 2, 4];
const SECOND_VISIT: readonly CalibrationTarget[] = ['middle', 4, 0, 2, 3, 1, 5];
const STEPS = [...FIRST_VISIT, ...SECOND_VISIT];

const SETTLE_MS = 900;
const COLLECT_MS = 1200;
const MIN_READINGS_PER_STEP = 12;

const SHUT_SCORE = 0.8;
const CLOSE_MARGIN = 0.12;
const CLOSE_ABOVE_MIN = 0.5;
const CLOSE_ABOVE_MAX = 0.78;
const OPEN_PERCENTILE = 0.95;

/** What a finished calibration found. Null calibration means the eyes could not be told apart. */
export interface CalibrationOutcome {
    readonly calibration: SavedCalibration | null;
    readonly check: CalibrationCheck | null;
}

/** Where the planchette should be, and how much of the run is done. */
export interface CalibrationProgress {
    readonly target: CalibrationTarget;
    readonly isCollecting: boolean;
    /** 0..1 across the whole run. */
    readonly completed: number;
}

interface StepSample extends CalibrationSample {
    readonly step: number;
}

function findCloseAbove(openScores: readonly number[]): number {
    const sorted = [...openScores].sort((a, b) => a - b);
    const highestOpen = sorted[Math.floor(sorted.length * OPEN_PERCENTILE)] ?? CLOSE_ABOVE_MIN;

    return Math.min(Math.max(highestOpen + CLOSE_MARGIN, CLOSE_ABOVE_MIN), CLOSE_ABOVE_MAX);
}

/** Collects a person's looks at seven known places. Waits whenever the face is lost. */
export class CalibrationRun {
    #samples: readonly StepSample[] = [];
    #openScores: readonly number[] = [];
    #step = 0;
    #elapsed = 0;
    #readingsInStep = 0;
    #lastTime: number | null = null;

    get isFinished(): boolean {
        return this.#step >= STEPS.length;
    }

    getProgress(): CalibrationProgress {
        return {
            target: STEPS[this.#step] ?? 'middle',
            isCollecting: this.#elapsed >= SETTLE_MS,
            completed:
                (this.#step + Math.min(this.#elapsed / (SETTLE_MS + COLLECT_MS), 1)) / STEPS.length,
        };
    }

    observe(reading: EyeReading | null, now: number): void {
        const delta = this.#lastTime === null ? 0 : now - this.#lastTime;
        const target = STEPS[this.#step];
        this.#lastTime = now;

        if (!reading || target === undefined || reading.closedScore > SHUT_SCORE) {
            return;
        }

        this.#elapsed += delta;

        if (this.#elapsed < SETTLE_MS) {
            return;
        }

        this.#samples = [
            ...this.#samples,
            { features: reading.features, target, step: this.#step },
        ];
        this.#openScores = [...this.#openScores, reading.closedScore];
        this.#readingsInStep += 1;

        if (
            this.#elapsed >= SETTLE_MS + COLLECT_MS &&
            this.#readingsInStep >= MIN_READINGS_PER_STEP
        ) {
            this.#step += 1;
            this.#elapsed = 0;
            this.#readingsInStep = 0;
        }
    }

    finish(): CalibrationOutcome {
        const isFirstVisit = (sample: StepSample) => sample.step < FIRST_VISIT.length;
        const trial = fitCalibration(this.#samples.filter(isFirstVisit));
        const model = fitCalibration(this.#samples);

        if (!trial || !model) {
            return { calibration: null, check: null };
        }

        return {
            calibration: { model, closeAbove: findCloseAbove(this.#openScores) },
            check: checkCalibration(
                trial,
                this.#samples.filter((sample) => !isFirstVisit(sample)),
            ),
        };
    }
}
