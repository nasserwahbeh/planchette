import { isRecord, loadSaved, save } from './storage';

const STORAGE_KEY = 'planchette.settings';

/** The ways to move the planchette. */
export const INPUT_MODES = ['gaze', 'blink', 'pointer'] as const;
export type InputMode = (typeof INPUT_MODES)[number];

/** How the board looks. Daylight is the same board without the haunting. */
export const APPEARANCES = ['candlelight', 'daylight'] as const;
export type Appearance = (typeof APPEARANCES)[number];

/** Everything a person or their carer can change. */
export interface Settings {
    readonly mode: InputMode;
    /** Milliseconds a look must be held. */
    readonly dwellDuration: number;
    /** Milliseconds the planchette rests on each area in blink mode. */
    readonly scanStep: number;
    /** Milliseconds the eyes must stay closed to choose. */
    readonly closureDuration: number;
    readonly voiceUri: string;
    readonly speechRate: number;
    readonly boardSounds: boolean;
    readonly plainLettering: boolean;
    readonly appearance: Appearance;
}

/** An allowed range and the step between its values. */
export interface Range {
    readonly min: number;
    readonly max: number;
    readonly step: number;
}

export const DWELL_RANGE: Range = { min: 500, max: 2500, step: 100 };
export const SCAN_RANGE: Range = { min: 800, max: 3000, step: 100 };
export const CLOSURE_RANGE: Range = { min: 300, max: 1500, step: 100 };
export const SPEECH_RATE_RANGE: Range = { min: 0.6, max: 1.4, step: 0.1 };

export const DEFAULT_SETTINGS: Settings = {
    mode: 'pointer',
    dwellDuration: 1000,
    scanStep: 1400,
    closureDuration: 400,
    voiceUri: '',
    speechRate: 0.9,
    boardSounds: true,
    plainLettering: false,
    appearance: 'candlelight',
};

const readNumber = (value: unknown, range: Range, fallback: number) =>
    typeof value === 'number' && value >= range.min && value <= range.max ? value : fallback;

const readFlag = (value: unknown, fallback: boolean) =>
    typeof value === 'boolean' ? value : fallback;

/** The saved settings, field by field, with the default for anything missing or out of range. */
export function loadSettings(): Settings {
    const saved = loadSaved(STORAGE_KEY);

    if (!isRecord(saved)) {
        return DEFAULT_SETTINGS;
    }

    return {
        mode: INPUT_MODES.find((mode) => mode === saved['mode']) ?? DEFAULT_SETTINGS.mode,
        dwellDuration: readNumber(
            saved['dwellDuration'],
            DWELL_RANGE,
            DEFAULT_SETTINGS.dwellDuration,
        ),
        scanStep: readNumber(saved['scanStep'], SCAN_RANGE, DEFAULT_SETTINGS.scanStep),
        closureDuration: readNumber(
            saved['closureDuration'],
            CLOSURE_RANGE,
            DEFAULT_SETTINGS.closureDuration,
        ),
        voiceUri:
            typeof saved['voiceUri'] === 'string' ? saved['voiceUri'] : DEFAULT_SETTINGS.voiceUri,
        speechRate: readNumber(saved['speechRate'], SPEECH_RATE_RANGE, DEFAULT_SETTINGS.speechRate),
        boardSounds: readFlag(saved['boardSounds'], DEFAULT_SETTINGS.boardSounds),
        plainLettering: readFlag(saved['plainLettering'], DEFAULT_SETTINGS.plainLettering),
        appearance:
            APPEARANCES.find((appearance) => appearance === saved['appearance']) ??
            DEFAULT_SETTINGS.appearance,
    };
}

export function saveSettings(settings: Settings): void {
    save(STORAGE_KEY, settings);
}
