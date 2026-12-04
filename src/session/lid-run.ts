import { applyCalibration, fitCalibration } from '../core/calibration';
import type { CalibrationModel, CalibrationSample } from '../core/calibration';
import type { RandomSource } from '../core/eye-appearance';
import { describeReading, imagineReadings, LID_BLOCKS } from '../tracking/eye-reading';
import type { EyeReading } from '../tracking/eye-reading';

/** What the person is being asked to do. */
export type LidStep = 'open' | 'shut';

export interface LidOutcome {
    readonly model: CalibrationModel;
    /** Share of the second closure that was recognised from the first, 0 to 1. */
    readonly shutShare: number;
    /** Share of open frames that were not mistaken for a closure. */
    readonly openShare: number;
}

interface Step {
    readonly kind: LidStep;
    readonly visit: number;
    readonly milliseconds: number;
}

const STEPS: readonly Step[] = [
    { kind: 'open', visit: 0, milliseconds: 3200 },
    { kind: 'shut', visit: 0, milliseconds: 2600 },
    { kind: 'open', visit: 1, milliseconds: 3200 },
    { kind: 'shut', visit: 1, milliseconds: 2600 },
];

// Time to hear the sound and do it.
const REACTION_MS = 900;
const SAMPLE_EVERY_MS = 90;
const LONGEST_FRAME_MS = 250;
const REFLECTION_COPIES = 2;
const HALF_SHUT = 0.5;

/** How shut the eyes are for this person: about 0 for open and 1 for shut. */
export function measureClosure(model: CalibrationModel, features: ArrayLike<number>): number {
    return applyCalibration(model, features, LID_BLOCKS).x;
}

const label = (step: LidStep, visit: number, features: Float32Array): CalibrationSample => ({
    features,
    visit,
    target: 'middle',
    point: { x: step === 'shut' ? 1 : 0, y: 0 },
});

/** Teaches the board what this person's closed eyes look like, by closing them twice. */
export class LidRun {
    readonly #random: RandomSource;
    readonly #openBefore: readonly Float32Array[];
    readonly #samples: CalibrationSample[] = [];
    readonly #plain: CalibrationSample[] = [];
    #step = 0;
    #elapsed = 0;
    #lastSampleAt = -Infinity;
    #lastTime: number | null = null;

    /** `openBefore` are frames with the eyes open, looking everywhere. Looking down half closes the lids. */
    constructor(random: RandomSource, openBefore: readonly Float32Array[] = []) {
        this.#random = random;
        this.#openBefore = openBefore;
    }

    get isFinished(): boolean {
        return this.#step >= STEPS.length;
    }

    get step(): LidStep {
        return STEPS[this.#step]?.kind ?? 'open';
    }

    get completed(): number {
        const total = STEPS.reduce((sum, step) => sum + step.milliseconds, 0);
        const before = STEPS.slice(0, this.#step).reduce((sum, step) => sum + step.milliseconds, 0);

        return Math.min((before + this.#elapsed) / total, 1);
    }

    observe(reading: EyeReading | null, now: number): void {
        const step = STEPS[this.#step];
        const delta = Math.min(now - (this.#lastTime ?? now), LONGEST_FRAME_MS);
        this.#lastTime = now;

        if (!reading || !step) {
            return;
        }

        this.#elapsed += delta;

        if (this.#elapsed >= REACTION_MS && now - this.#lastSampleAt >= SAMPLE_EVERY_MS) {
            const features = describeReading(reading);
            const copies = imagineReadings(reading, REFLECTION_COPIES, this.#random);

            this.#lastSampleAt = now;
            this.#plain.push(label(step.kind, step.visit, features));
            this.#samples.push(
                ...[features, ...copies].map((each) => label(step.kind, step.visit, each)),
            );
        }

        if (this.#elapsed >= step.milliseconds) {
            this.#step += 1;
            this.#elapsed = 0;
        }
    }

    finish(): LidOutcome | null {
        const before = this.#openBefore.map((features, index) =>
            label('open', index % 2, features),
        );
        const trial = fitCalibration(
            [...this.#samples, ...before].filter((sample) => sample.visit === 0),
            LID_BLOCKS,
        );
        const model = fitCalibration([...this.#samples, ...before], LID_BLOCKS);

        if (!trial || !model) {
            return null;
        }

        const second = this.#plain.filter((sample) => sample.visit === 1);
        const getShare = (isShut: boolean) => {
            const frames = second.filter((sample) => sample.point.x === (isShut ? 1 : 0));
            const right = frames.filter(
                (sample) => measureClosure(trial, sample.features) > HALF_SHUT === isShut,
            );

            return frames.length === 0 ? 0 : right.length / frames.length;
        };

        return { model, shutShare: getShare(true), openShare: getShare(false) };
    }
}
