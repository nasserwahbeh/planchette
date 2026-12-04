const CLOSE_MARGIN = 0.22;
const HYSTERESIS = 0.1;
const HIGHEST_OPEN_LEVEL = 0.35;
const OPEN_LEVEL_MS = 8000;

/** Times are in milliseconds, scores from 0 (wide open) to 1 (shut). */
export interface BlinkConfig {
    readonly deliberateFrom: number;
    readonly longFrom: number;
    /** Longer than this and the person may be asleep. */
    readonly asleepFrom: number;
    readonly closeAbove: number;
    /** Lower than `closeAbove`, so a half-closed eye does not flutter between the two. */
    readonly openBelow: number;
}

export const DEFAULT_BLINK_CONFIG: BlinkConfig = {
    deliberateFrom: 400,
    longFrom: 1000,
    asleepFrom: 5000,
    closeAbove: 0.5,
    openBelow: 0.35,
};

export interface BlinkState {
    /** When the eyes closed, or null while they are open. */
    readonly closedSince: number | null;
}

/** What a closure meant. Reported once, when the eyes open again. */
export type BlinkEvent = 'ordinary-blink' | 'deliberate-closure' | 'long-closure' | 'asleep';

export interface BlinkOutput {
    readonly state: BlinkState;
    readonly event: BlinkEvent | null;
}

export function initialBlinkState(): BlinkState {
    return { closedSince: null };
}

function classifyClosure(duration: number, config: BlinkConfig): BlinkEvent {
    if (duration > config.asleepFrom) {
        return 'asleep';
    }

    if (duration >= config.longFrom) {
        return 'long-closure';
    }

    return duration >= config.deliberateFrom ? 'deliberate-closure' : 'ordinary-blink';
}

/** Reads one frame's closed score. */
export function updateBlink(
    state: BlinkState,
    closedScore: number,
    now: number,
    config: BlinkConfig,
): BlinkOutput {
    if (state.closedSince === null) {
        const closedSince = closedScore > config.closeAbove ? now : null;

        return { state: { closedSince }, event: null };
    }

    if (closedScore >= config.openBelow) {
        return { state, event: null };
    }

    return {
        state: { closedSince: null },
        event: classifyClosure(now - state.closedSince, config),
    };
}

/**
 * Thresholds for someone who has not taught the board their closed eyes, from how shut their open
 * eyes look. The level is capped, so a bad guess can never put a closure out of reach.
 */
export function getPersonalBlinkConfig(openLevel: number): BlinkConfig {
    const closeAbove = Math.min(openLevel, HIGHEST_OPEN_LEVEL) + CLOSE_MARGIN;

    return { ...DEFAULT_BLINK_CONFIG, closeAbove, openBelow: closeAbove - HYSTERESIS };
}

/** Slowly follows the score of a person's open eyes. Call it only while they are open. */
export function followOpenLevel(openLevel: number, closedScore: number, elapsed: number): number {
    const share = 1 - Math.exp(-elapsed / OPEN_LEVEL_MS);

    return openLevel + (closedScore - openLevel) * share;
}
