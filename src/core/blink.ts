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
    closeAbove: 0.55,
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
