import type { BoardSound } from '../audio/sounds';
import {
    DEFAULT_BLINK_CONFIG,
    followOpenLevel,
    getPersonalBlinkConfig,
    initialBlinkState,
    updateBlink,
} from '../core/blink';
import type { BlinkConfig, BlinkState } from '../core/blink';
import type { ZoneId } from '../core/board';
import type { CalibrationModel } from '../core/calibration';
import { DEFAULT_DWELL_CONFIG, getProgress, initialDwellState, updateDwell } from '../core/dwell';
import type { DwellConfig, DwellState, Look } from '../core/dwell';
import { DEFAULT_SCAN_CONFIG, initialScanState, restartScan, updateScan } from '../core/scan';
import type { ScanConfig, ScanState } from '../core/scan';
import {
    getIncompleteWord,
    getPreviousWord,
    goBack,
    initialState,
    messageToString,
    selectZone,
} from '../core/speller';
import type { SpellerState } from '../core/speller';
import { learnWords, predictWords } from '../core/whispers';
import type { LearnedWords } from '../core/whispers';
import type { Settings } from '../settings/settings';
import { describeReading } from '../tracking/eye-reading';
import type { EyeReading } from '../tracking/eye-reading';
import { VOCABULARY } from '../words/vocabulary';
import { GazeEstimator } from './gaze-estimator';
import { measureClosure } from './lid-run';

const FACE_TIMEOUT_MS = 500;

// Dim rooms and glasses lose single frames. For this long a look pauses, and does not start again.
const FACE_GAP_MS = 450;

// A webcam's guess at the gaze jumps for a frame or two, even while the eyes are still.
const GAZE_FLICKER_MS = 300;

// A hidden tab or a sleeping laptop stops the clock. That gap is not a look.
const STALL_MS = 500;

const TYPICAL_OPEN_LEVEL = 0.15;

// A taught board scores about 0 for open and 1 for shut.
const TAUGHT_CLOSE_ABOVE = 0.6;
const TAUGHT_OPEN_BELOW = 0.4;

// A closure this many times longer than a choice goes back.
const LONG_CLOSURE_RATIO = 2.5;

// Someone who blinks this often is trying to choose, and needs to know why nothing happens.
const QUICK_BLINKS = 3;
const QUICK_BLINK_WINDOW_MS = 4000;
const LID_BLINK_LEFT = 8;
const LID_BLINK_RIGHT = 9;

const MIDDLE: Look = { kind: 'middle' };
const LOST: Look = { kind: 'lost' };
const CLOSED: Look = { kind: 'closed' };

/** What the board does to the world outside it. */
export interface BoardOutput {
    say(text: string): void;
    ringBell(): void;
    playSound(sound: BoardSound): void;
    saveWords(words: LearnedWords): void;
}

/** What the interface shows. Replaced, never changed, so React can compare it. */
export interface BoardSnapshot {
    readonly speller: SpellerState;
    readonly message: string;
    readonly whispers: readonly string[];
    readonly isResting: boolean;
    /** Null when the camera is not being used. */
    readonly isFaceSeen: boolean | null;
    /** Null when the camera is not watching the eyelids. */
    readonly areEyesShut: boolean | null;
    /** True when someone keeps blinking too quickly to choose. */
    readonly isBlinkingTooFast: boolean;
    readonly lastSpoken: string | null;
    readonly bellCount: number;
}

/** Where the planchette should be on this frame. */
export interface PlanchetteAim {
    readonly zone: ZoneId | null;
    readonly progress: number;
}

/** One person's conversation: every way of choosing ends up here and follows the same rules. */
export class BoardSession {
    readonly #output: BoardOutput;
    readonly #listeners = new Set<() => void>();
    readonly #gaze = new GazeEstimator();
    #settings: Settings;
    #gazeModel: CalibrationModel | null = null;
    #lidModel: CalibrationModel | null = null;
    #quickBlinks: readonly number[] = [];
    #learned: LearnedWords;
    #snapshot: BoardSnapshot;
    #dwell: DwellState;
    #scan: ScanState;
    #blink: BlinkState = initialBlinkState();
    #look: Look = MIDDLE;
    #lastFaceTime: number | null = null;
    #closureCues = 0;
    #openLevel = TYPICAL_OPEN_LEVEL;
    #lastTick: number;

    constructor(output: BoardOutput, settings: Settings, learned: LearnedWords, now: number) {
        this.#output = output;
        this.#settings = settings;
        this.#learned = learned;
        this.#lastTick = now;
        this.#dwell = initialDwellState(now);
        this.#scan = initialScanState(now);
        this.#snapshot = {
            speller: initialState(),
            message: '',
            whispers: predictWords('', null, VOCABULARY, learned),
            isResting: false,
            isFaceSeen: null,
            areEyesShut: null,
            isBlinkingTooFast: false,
            lastSpoken: null,
            bellCount: 0,
        };
    }

    readonly subscribe = (listener: () => void): (() => void) => {
        this.#listeners.add(listener);

        return () => {
            this.#listeners.delete(listener);
        };
    };

    readonly getSnapshot = (): BoardSnapshot => this.#snapshot;

    /** Applies new settings. Changing the way of choosing starts the timing again. */
    configure(settings: Settings, now: number): void {
        const isNewMode = settings.mode !== this.#settings.mode;
        this.#settings = settings;

        if (isNewMode) {
            this.#lastFaceTime = null;
            this.#clearTiming(now);
            this.#update({ isFaceSeen: null, areEyesShut: null, isBlinkingTooFast: false });
        }
    }

    /** What the board knows about where this person looks. */
    setGazeModel(model: CalibrationModel | null): void {
        this.#gazeModel = model;
        this.#gaze.reset();
    }

    /** What the board knows about this person's closed eyes. */
    setLidModel(model: CalibrationModel | null): void {
        this.#lidModel = model;
        this.#blink = initialBlinkState();
    }

    /** While resting, nothing a person looks at or points to is chosen. */
    setResting(isResting: boolean, now: number): void {
        this.#clearTiming(now);
        this.#update({ isResting });
    }

    /** Pointer mode: the area under the pointer, or null when it is elsewhere. */
    pointAt(zone: ZoneId | null): void {
        if (this.#settings.mode === 'pointer') {
            this.#look = zone === null ? MIDDLE : { kind: 'zone', zone };
        }
    }

    /** Camera modes: what one frame showed. */
    observeFace(reading: EyeReading | null, now: number): void {
        if (this.#settings.mode === 'pointer') {
            return;
        }

        if (!reading) {
            if (this.#lastFaceTime !== null && now - this.#lastFaceTime < FACE_GAP_MS) {
                this.#look = CLOSED;
            } else {
                this.#loseFace(now);
            }

            return;
        }

        const elapsed = now - (this.#lastFaceTime ?? now);
        this.#lastFaceTime = now;

        if (this.#snapshot.isFaceSeen !== true) {
            this.#update({ isFaceSeen: true });
        }

        if (this.#snapshot.isResting) {
            return;
        }

        const features = describeReading(reading);

        this.#readClosure(reading, features, elapsed, now);
        this.#look = this.#readLook(features, now);
    }

    /** Moves time forward. Called once per animation frame. */
    tick(now: number): void {
        const hasStalled = now - this.#lastTick > STALL_MS;
        this.#lastTick = now;

        if (hasStalled) {
            this.#clearTiming(now);
        }

        if (this.#snapshot.isResting) {
            return;
        }

        if (this.#lastFaceTime !== null && now - this.#lastFaceTime > FACE_TIMEOUT_MS) {
            this.#loseFace(now);
        }

        if (this.#settings.mode === 'blink') {
            const isHeld = this.#blink.closedSince !== null || this.#snapshot.isFaceSeen === false;
            this.#scan = updateScan(this.#scan, isHeld, now, this.#scanConfig);

            return;
        }

        const { state, selection } = updateDwell(this.#dwell, this.#look, now, this.#dwellConfig);
        this.#dwell = state;

        if (selection !== null) {
            this.#select(selection);
        }
    }

    getAim(): PlanchetteAim {
        if (this.#snapshot.isResting) {
            return { zone: null, progress: 0 };
        }

        if (this.#settings.mode === 'blink') {
            // With the eyes shut the ring shows the closure instead, so a carer can see it work.
            const { closedSince } = this.#blink;
            const progress =
                closedSince === null
                    ? this.#scan.elapsed / this.#settings.scanStep
                    : ((this.#lastFaceTime ?? closedSince) - closedSince) /
                      this.#settings.closureDuration;

            return { zone: this.#scan.zone, progress: Math.min(progress, 1) };
        }

        // After a choice the planchette stays with the eyes, even though nothing is building up.
        const lookedAt = this.#look.kind === 'zone' ? this.#look.zone : null;

        return {
            zone: this.#dwell.zone ?? lookedAt,
            progress: getProgress(this.#dwell, this.#dwellConfig),
        };
    }

    /** Chooses an area at once: a click, a tap, a number key. */
    choose(zone: ZoneId, now: number): void {
        this.#dwell = {
            ...initialDwellState(now),
            latchedZone: zone,
            restUntil: now + this.#dwellConfig.restPeriod,
        };
        this.#scan = restartScan(now, this.#scanConfig);
        this.#select(zone);
    }

    /** Blink mode: chooses the area the planchette is on. Also what a single switch does. */
    chooseScanned(now: number): void {
        if (this.#settings.mode === 'blink' && !this.#snapshot.isResting) {
            this.choose(this.#scan.zone, now);
        }
    }

    goBack(now: number): void {
        const speller = goBack(this.#snapshot.speller);

        this.#scan = restartScan(now, this.#scanConfig);

        if (speller === this.#snapshot.speller) {
            return;
        }

        this.#output.playSound('back');
        this.#update({ speller });
    }

    forgetWords(): void {
        this.#learned = new Map();
        this.#output.saveWords(this.#learned);
        this.#update({});
    }

    get #dwellConfig(): DwellConfig {
        const { dwellDuration, mode } = this.#settings;
        const flickerGrace = mode === 'gaze' ? GAZE_FLICKER_MS : DEFAULT_DWELL_CONFIG.flickerGrace;

        return { ...DEFAULT_DWELL_CONFIG, dwellDuration, flickerGrace };
    }

    get #scanConfig(): ScanConfig {
        return { ...DEFAULT_SCAN_CONFIG, scanStep: this.#settings.scanStep };
    }

    get #blinkConfig(): BlinkConfig {
        const thresholds = this.#lidModel
            ? {
                  ...DEFAULT_BLINK_CONFIG,
                  closeAbove: TAUGHT_CLOSE_ABOVE,
                  openBelow: TAUGHT_OPEN_BELOW,
              }
            : getPersonalBlinkConfig(this.#openLevel);
        const deliberateFrom = this.#settings.closureDuration;

        return {
            ...thresholds,
            deliberateFrom,
            longFrom: Math.max(thresholds.longFrom, deliberateFrom * LONG_CLOSURE_RATIO),
        };
    }

    #clearTiming(now: number): void {
        this.#dwell = initialDwellState(now);
        this.#scan = restartScan(now, this.#scanConfig);
        this.#blink = initialBlinkState();
        this.#look = MIDDLE;
        this.#closureCues = 0;
        this.#gaze.reset();
    }

    #loseFace(now: number): void {
        this.#lastFaceTime = null;
        this.#blink = initialBlinkState();
        this.#closureCues = 0;
        this.#look = LOST;
        this.#gaze.reset();
        this.#dwell = updateDwell(this.#dwell, LOST, now, this.#dwellConfig).state;

        if (this.#snapshot.isFaceSeen !== false) {
            this.#update({ isFaceSeen: false, areEyesShut: null });
        }
    }

    #readLook(features: Float32Array, now: number): Look {
        if (this.#blink.closedSince !== null) {
            this.#gaze.reset();

            return CLOSED;
        }

        if (this.#settings.mode !== 'gaze' || !this.#gazeModel) {
            return MIDDLE;
        }

        const zone = this.#gaze.estimate(this.#gazeModel, features, now);

        return zone === null ? MIDDLE : { kind: 'zone', zone };
    }

    #readClosure({ head }: EyeReading, features: Float32Array, elapsed: number, now: number): void {
        const lids = ((head[LID_BLINK_LEFT] ?? 0) + (head[LID_BLINK_RIGHT] ?? 0)) / 2;
        const closure = this.#lidModel ? measureClosure(this.#lidModel, features) : lids;
        const { state, event } = updateBlink(this.#blink, closure, now, this.#blinkConfig);

        this.#blink = state;
        this.#giveClosureCue(now);

        const areEyesShut = state.closedSince !== null;

        if (!areEyesShut) {
            this.#openLevel = followOpenLevel(this.#openLevel, lids, elapsed);
        }

        if (areEyesShut !== this.#snapshot.areEyesShut) {
            this.#update({ areEyesShut });
        }

        if (event === 'ordinary-blink' && this.#settings.mode === 'blink') {
            this.#noticeQuickBlink(now);
        }

        if (event === 'long-closure') {
            this.goBack(now);
        }

        if (event === 'deliberate-closure') {
            this.#quickBlinks = [];
            this.#update({ isBlinkingTooFast: false });
            this.chooseScanned(now);
        }
    }

    #noticeQuickBlink(now: number): void {
        this.#quickBlinks = [...this.#quickBlinks, now].filter(
            (time) => now - time < QUICK_BLINK_WINDOW_MS,
        );

        const isBlinkingTooFast = this.#quickBlinks.length >= QUICK_BLINKS;

        if (isBlinkingTooFast !== this.#snapshot.isBlinkingTooFast) {
            this.#update({ isBlinkingTooFast });
        }
    }

    /** With the eyes shut, sound is the only way to know the closure has been long enough. */
    #giveClosureCue(now: number): void {
        if (this.#blink.closedSince === null) {
            this.#closureCues = 0;

            return;
        }

        const { deliberateFrom, longFrom } = this.#blinkConfig;
        const closedFor = now - this.#blink.closedSince;
        const marks = this.#settings.mode === 'blink' ? [deliberateFrom, longFrom] : [longFrom];
        const reached = marks.filter((mark) => closedFor >= mark).length;

        if (reached > this.#closureCues) {
            this.#closureCues = reached;
            this.#output.playSound('closure');
        }
    }

    #select(zone: ZoneId): void {
        const before = this.#snapshot;
        const { state, effects } = selectZone(before.speller, zone, before.whispers);
        const spoken = effects.find((effect) => effect.kind === 'say');
        const hasRung = effects.some((effect) => effect.kind === 'ring-bell');

        this.#output.playSound(state.stage.kind === 'choosing-sign' ? 'open' : 'place');

        if (hasRung) {
            this.#output.ringBell();
        }

        if (spoken) {
            this.#output.say(spoken.text);
        }

        // Only a finished message teaches new words. YES and NO leave the message alone.
        if (before.message !== '' && state.message.length === 0 && spoken) {
            this.#learned = learnWords(this.#learned, before.message.trim().split(/\s+/));
            this.#output.saveWords(this.#learned);
        }

        this.#update({
            speller: state,
            bellCount: before.bellCount + (hasRung ? 1 : 0),
            lastSpoken: this.#getLastSpoken(state, spoken?.text ?? null),
        });
    }

    #getLastSpoken(state: SpellerState, spoken: string | null): string | null {
        if (spoken !== null) {
            return spoken;
        }

        return state.message === this.#snapshot.speller.message ? this.#snapshot.lastSpoken : null;
    }

    #update(changes: Partial<BoardSnapshot>): void {
        const speller = changes.speller ?? this.#snapshot.speller;

        this.#snapshot = {
            ...this.#snapshot,
            ...changes,
            message: messageToString(speller.message),
            whispers: predictWords(
                getIncompleteWord(speller.message),
                getPreviousWord(speller.message),
                VOCABULARY,
                this.#learned,
            ),
        };

        this.#listeners.forEach((listener) => {
            listener();
        });
    }
}
