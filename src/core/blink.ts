const HYSTERESIS = 0.15;
const CLOSE_MARGIN = 0.28;
const LOWEST_CLOSE = 0.42;
const HIGHEST_CLOSE = 0.78;
const OPEN_LEVEL_SECONDS = 3;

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

/** Thresholds for someone whose open eyes score this much. Drooping lids need a higher one. */
export function getPersonalBlinkConfig(openLevel: number): BlinkConfig {
    const closeAbove = Math.min(Math.max(openLevel + CLOSE_MARGIN, LOWEST_CLOSE), HIGHEST_CLOSE);

    return { ...DEFAULT_BLINK_CONFIG, closeAbove, openBelow: closeAbove - HYSTERESIS };
}

/** Slowly follows the score of a person's open eyes. Call it only while they are open. */
export function followOpenLevel(openLevel: number, closedScore: number, elapsed: number): number {
    const share = 1 - Math.exp(-elapsed / 1000 / OPEN_LEVEL_SECONDS);

    return openLevel + (closedScore - openLevel) * share;
}
