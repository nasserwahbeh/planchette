import type { BoardSound } from '../audio/sounds';
import {
    followOpenLevel,
    getPersonalBlinkConfig,
    initialBlinkState,
    updateBlink,
} from '../core/blink';
import type { BlinkConfig, BlinkState } from '../core/blink';
import type { ZoneId } from '../core/board';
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
import type { SavedCalibration } from '../settings/saved-calibration';
import type { Settings } from '../settings/settings';
import type { EyeReading } from '../tracking/eye-features';
import { VOCABULARY } from '../words/vocabulary';
import { GazeEstimator } from './gaze-estimator';

const FACE_TIMEOUT_MS = 500;

// A hidden tab or a sleeping laptop stops the clock. That gap is not a look.
const STALL_MS = 500;

const TYPICAL_OPEN_LEVEL = 0.15;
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
    #calibration: SavedCalibration | null = null;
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
            this.#update({ isFaceSeen: null });
        }
    }

    setCalibration(calibration: SavedCalibration | null): void {
        this.#calibration = calibration;
        this.#gaze.reset();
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
            this.#loseFace(now);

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

        this.#readClosure(reading, now);

        if (this.#blink.closedSince === null) {
            this.#openLevel = followOpenLevel(this.#openLevel, reading.closedScore, elapsed);
        }

        this.#look = this.#readLook(reading, now);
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
            return {
                zone: this.#scan.zone,
                progress: Math.min(this.#scan.elapsed / this.#settings.scanStep, 1),
            };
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
        return { ...DEFAULT_DWELL_CONFIG, dwellDuration: this.#settings.dwellDuration };
    }

    get #scanConfig(): ScanConfig {
        return { ...DEFAULT_SCAN_CONFIG, scanStep: this.#settings.scanStep };
    }

    get #blinkConfig(): BlinkConfig {
        // Calibration saw the eyes look down as well, which the running level may not have yet.
        return getPersonalBlinkConfig(Math.max(this.#openLevel, this.#calibration?.openLevel ?? 0));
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
            this.#update({ isFaceSeen: false });
        }
    }

    #readLook(reading: EyeReading, now: number): Look {
        if (this.#blink.closedSince !== null) {
            this.#gaze.reset();

            return CLOSED;
        }

        if (this.#settings.mode !== 'gaze' || !this.#calibration) {
            return MIDDLE;
        }

        const zone = this.#gaze.estimate(this.#calibration.model, reading.features, now);

        return zone === null ? MIDDLE : { kind: 'zone', zone };
    }

    #readClosure(reading: EyeReading, now: number): void {
        const { state, event } = updateBlink(
            this.#blink,
            reading.closedScore,
            now,
            this.#blinkConfig,
        );
        this.#blink = state;
        this.#giveClosureCue(now);

        if (event === 'long-closure') {
            this.goBack(now);
        }

        if (event === 'deliberate-closure') {
            this.chooseScanned(now);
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
