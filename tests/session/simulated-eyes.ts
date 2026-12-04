import type { Point } from '../../src/core/board';
import { EYE_HEIGHT, EYE_WIDTH } from '../../src/core/eye-appearance';
import type { EyePicture } from '../../src/core/eye-appearance';
import { getTargetPoint } from '../../src/core/calibration';
import type { CalibrationTarget } from '../../src/core/calibration';
import type { EyeReading } from '../../src/tracking/eye-reading';

export const FRAME_MS = 33;

/** What makes a webcam picture of eyes hard to read. */
export interface Conditions {
    /** Grey levels of sensor noise. */
    readonly noise: number;
    /** 1 is a well-lit room. */
    readonly light: number;
    /** Chance that a frame has a screen reflection on each lens. */
    readonly glare: number;
    /** How shut the open eyes look, for drooping lids. */
    readonly droop: number;
}

export const GOOD_ROOM: Conditions = { noise: 4, light: 1, glare: 0, droop: 0 };
export const DIM_ROOM: Conditions = { noise: 9, light: 0.35, glare: 0, droop: 0 };
export const GLASSES: Conditions = { noise: 5, light: 0.7, glare: 0.35, droop: 0 };

const SKIN = 165;
const WHITE = 205;
const IRIS = 70;
const BLINK_OPEN = 0.1;
const BLINK_SHUT = 0.6;

/** Repeatable randomness, so a failure can be run again. */
export function createRandom(seed: number): () => number {
    let state = seed;

    return () => {
        state = (state * 48271) % 2147483647;

        return state / 2147483647;
    };
}

/**
 * Draws a person's eyes as a webcam would see them. Crude, but it shares what is hard about the real
 * thing: the iris moves a few pixels, looking down lowers the lids, and the picture is bad.
 * The real measure is `scripts/benchmark-gaze.ts`, which uses footage of real people.
 */
export class SimulatedEyes {
    readonly #random: () => number;
    readonly #conditions: Conditions;
    #sway = 0;

    constructor(seed: number, conditions: Conditions = GOOD_ROOM) {
        this.#random = createRandom(seed);
        this.#conditions = conditions;
    }

    readonly random = (): number => this.#random();

    lookAt(target: CalibrationTarget | Point): EyeReading {
        return this.#read(typeof target === 'object' ? target : getTargetPoint(target), 0);
    }

    shut(): EyeReading {
        return this.#read({ x: 0.5, y: 0.5 }, 1);
    }

    #between(low: number, high: number): number {
        return low + (high - low) * this.#random();
    }

    #read(point: Point, closure: number): EyeReading {
        this.#sway += this.#between(-0.02, 0.02) - this.#sway * 0.05;

        const down = point.y - 0.5;
        const lid = Math.min(closure + this.#conditions.droop + Math.max(0, down) * 0.35, 1);
        const pictures = [this.#draw(point, lid), this.#draw(point, lid)] as const;
        const opening = 0.34 * (1 - lid) + this.#between(-0.02, 0.02);
        const blink = BLINK_OPEN + lid * (BLINK_SHUT - BLINK_OPEN) + this.#between(-0.04, 0.04);
        const across = (point.x - 0.5) * 0.12;

        return {
            pictures,
            head: Float32Array.of(
                across,
                down * 0.03,
                opening,
                across,
                down * 0.03,
                opening,
                (point.x - 0.5) * 0.7 + this.#between(-0.15, 0.15),
                -down * 0.4 + this.#between(-0.15, 0.15),
                blink,
                blink,
                this.#sway,
                this.#sway,
                this.#sway,
                this.#sway,
                0,
                this.#sway * 0.2,
                0.05,
                0.1,
            ),
            eyeDistance: 0.1,
            offCenter: 0.05,
            brightness: 120 * this.#conditions.light,
        };
    }

    #draw(point: Point, lid: number): EyePicture {
        const { noise, light, glare } = this.#conditions;
        const center = { x: EYE_WIDTH / 2 + this.#between(-0.7, 0.7), y: EYE_HEIGHT / 2 };
        const iris = { x: center.x - (point.x - 0.5) * 13, y: center.y + (point.y - 0.5) * 5 };
        const hasGlare = this.#random() < glare;
        const shine = { x: this.#between(22, 42), y: this.#between(14, 24) };
        const upper = 9 * (1 - lid);

        return Uint8Array.from({ length: EYE_WIDTH * EYE_HEIGHT }, (_, index) => {
            const x = index % EYE_WIDTH;
            const y = Math.floor(index / EYE_WIDTH);
            const reach = Math.max(1 - ((x - center.x) / 20) ** 2, 0);
            const isInside = y > center.y - upper * reach && y < center.y + 6 * reach && lid < 0.95;
            const isIris = Math.hypot(x - iris.x, y - iris.y) < 7;
            const isLash = Math.abs(y - (center.y - upper * reach)) < 1.2 && reach > 0;
            const plain = isInside ? (isIris ? IRIS : WHITE) : isLash ? 60 : SKIN;
            const reflection =
                hasGlare && Math.hypot((x - shine.x) / 7, (y - shine.y) / 3) < 1 ? 150 : 0;

            return Math.min(
                Math.max(plain * light + reflection + this.#between(-noise, noise) * 1.7, 0),
                255,
            );
        });
    }
}
