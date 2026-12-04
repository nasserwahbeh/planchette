import { checkCalibration, fitCalibration, getTargetPoint } from '../core/calibration';
import type {
    CalibrationCheck,
    CalibrationModel,
    CalibrationSample,
    CalibrationTarget,
} from '../core/calibration';
import type { Point } from '../core/board';
import type { RandomSource } from '../core/eye-appearance';
import { describeReading, GAZE_BLOCKS, imagineReadings } from '../tracking/eye-reading';
import type { EyeReading } from '../tracking/eye-reading';

interface Spot {
    readonly target: CalibrationTarget;
    readonly center: Point;
}

/** Where the light should be, and how much of the run is done. */
export interface CalibrationProgress {
    readonly point: Point;
    readonly target: CalibrationTarget;
    /** True while frames count. The light must then be exactly at `point`. */
    readonly isCollecting: boolean;
    /** True in the pause between two rounds, when the person may move. */
    readonly isPausing: boolean;
    /** 0 to 1 across the whole run. */
    readonly completed: number;
}

export interface CalibrationOutcome {
    readonly model: CalibrationModel;
    readonly check: CalibrationCheck;
    /** Kept in memory only, so another round can build on this one. */
    readonly samples: readonly CalibrationSample[];
}

const spotAt = (target: CalibrationTarget): Spot => ({ target, center: getTargetPoint(target) });

// The sides of the middle count as the middle. Without them the board guesses what is there.
const LEFT_SIDE: Spot = { target: 'middle', center: { x: 1 / 6, y: 0.5 } };
const RIGHT_SIDE: Spot = { target: 'middle', center: { x: 5 / 6, y: 0.5 } };

const FIRST_ROUND: readonly Spot[] = [
    spotAt('middle'),
    spotAt(0),
    spotAt(5),
    LEFT_SIDE,
    spotAt(1),
    spotAt(3),
    spotAt(2),
    RIGHT_SIDE,
    spotAt(4),
];

const SECOND_ROUND: readonly Spot[] = [
    spotAt('middle'),
    spotAt(4),
    RIGHT_SIDE,
    spotAt(0),
    spotAt(2),
    spotAt(3),
    LEFT_SIDE,
    spotAt(1),
    spotAt(5),
];

const TEST_ROUND: readonly Spot[] = [
    spotAt('middle'),
    spotAt(3),
    spotAt(2),
    spotAt(1),
    spotAt(5),
    spotAt(0),
    spotAt(4),
];

const PAUSE_MS = 2200;
const SETTLE_MS = 650;
const COLLECT_MS = 1150;
const SPOT_MS = SETTLE_MS + COLLECT_MS;
const SAMPLE_EVERY_MS = 120;
const MIN_SAMPLES_PER_SPOT = 5;
const LONGEST_FRAME_MS = 250;

// While it is being looked at the light drifts in a small circle, so the board learns a little
// area and not one exact pose of the eyes.
const CIRCLE: Point = { x: 0.03, y: 0.04 };
const CIRCLE_MS = 1150;

const BLINKING = 0.62;
const REFLECTION_COPIES = 2;

/**
 * Teaches the board where a person looks: rounds to learn from, then a round that only tests.
 * Waits whenever the face is lost or the eyes are shut.
 */
export class CalibrationRun {
    readonly #rounds: readonly (readonly Spot[])[];
    readonly #known: readonly CalibrationSample[];
    readonly #random: RandomSource;
    readonly #firstVisit: number;
    readonly #lessons: CalibrationSample[] = [];
    readonly #tests: CalibrationSample[] = [];
    #round = 0;
    #spot = 0;
    #elapsed = -PAUSE_MS;
    #samplesAtSpot = 0;
    #lastSampleAt = -Infinity;
    #lastTime: number | null = null;

    /** With samples from an earlier run, one more round is enough to learn from. */
    constructor(random: RandomSource, known: readonly CalibrationSample[] = []) {
        this.#random = random;
        this.#known = known;
        this.#firstVisit = Math.max(-1, ...known.map((sample) => sample.visit)) + 1;
        this.#rounds =
            known.length === 0
                ? [FIRST_ROUND, SECOND_ROUND, TEST_ROUND]
                : [SECOND_ROUND, TEST_ROUND];
    }

    get isFinished(): boolean {
        return this.#round >= this.#rounds.length;
    }

    getProgress(): CalibrationProgress {
        const spot = this.#rounds[this.#round]?.[this.#spot] ?? spotAt('middle');
        const spotsBefore = this.#rounds
            .slice(0, this.#round)
            .reduce((total, round) => total + round.length, 0);
        const allSpots = this.#rounds.reduce((total, round) => total + round.length, 0);
        const share = Math.min(Math.max(this.#elapsed, 0) / SPOT_MS, 1);

        return {
            point: this.#getLight(spot),
            target: spot.target,
            isCollecting: this.#elapsed >= SETTLE_MS,
            isPausing: this.#elapsed < 0,
            completed: this.isFinished ? 1 : (spotsBefore + this.#spot + share) / allSpots,
        };
    }

    observe(reading: EyeReading | null, now: number): void {
        const delta = Math.min(now - (this.#lastTime ?? now), LONGEST_FRAME_MS);
        const spot = this.#rounds[this.#round]?.[this.#spot];
        this.#lastTime = now;

        if (!reading || !spot) {
            return;
        }

        const lids = ((reading.head[8] ?? 0) + (reading.head[9] ?? 0)) / 2;

        if (lids > BLINKING && this.#elapsed >= 0) {
            return;
        }

        this.#elapsed += delta;

        if (this.#elapsed >= SETTLE_MS && now - this.#lastSampleAt >= SAMPLE_EVERY_MS) {
            this.#lastSampleAt = now;
            this.#samplesAtSpot += 1;
            this.#collect(reading, spot);
        }

        if (this.#elapsed >= SPOT_MS && this.#samplesAtSpot >= MIN_SAMPLES_PER_SPOT) {
            this.#moveOn();
        }
    }

    /** Null when the eyes could not be told apart at all. */
    finish(): CalibrationOutcome | null {
        const lessons = [...this.#known, ...this.#lessons];
        const trial = fitCalibration(lessons, GAZE_BLOCKS);
        const samples = [...lessons, ...this.#tests];
        const model = fitCalibration(samples, GAZE_BLOCKS);

        return trial && model
            ? { model, check: checkCalibration(trial, this.#tests, GAZE_BLOCKS), samples }
            : null;
    }

    #getLight({ center }: Spot): Point {
        if (this.#elapsed < SETTLE_MS) {
            return center;
        }

        const turn = ((this.#elapsed - SETTLE_MS) / CIRCLE_MS) * 2 * Math.PI;

        return {
            x: center.x + CIRCLE.x * Math.sin(turn),
            y: center.y + CIRCLE.y * (1 - Math.cos(turn)) * (center.y > 0.5 ? -1 : 1),
        };
    }

    #collect(reading: EyeReading, spot: Spot): void {
        const isTest = this.#round === this.#rounds.length - 1;
        const label = {
            target: spot.target,
            point: this.#getLight(spot),
            visit: this.#firstVisit + this.#round,
        };
        const sample = { ...label, features: describeReading(reading) };

        if (isTest) {
            this.#tests.push(sample);

            return;
        }

        this.#lessons.push(
            sample,
            ...imagineReadings(reading, REFLECTION_COPIES, this.#random).map((features) => ({
                ...label,
                features,
            })),
        );
    }

    #moveOn(): void {
        this.#spot += 1;
        this.#elapsed = 0;
        this.#samplesAtSpot = 0;

        if (this.#spot >= (this.#rounds[this.#round]?.length ?? 0)) {
            this.#round += 1;
            this.#spot = 0;
            this.#elapsed = -PAUSE_MS;
        }
    }
}
