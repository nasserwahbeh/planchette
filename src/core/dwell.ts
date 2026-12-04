import type { ZoneId } from './board';

/** What the person is doing with their eyes at one instant. */
export type Look =
    | { readonly kind: 'zone'; readonly zone: ZoneId }
    /** Resting in the middle, or looking away. */
    | { readonly kind: 'middle' }
    /** Eyes shut: time stands still. */
    | { readonly kind: 'closed' }
    /** No face: progress is dropped at once. */
    | { readonly kind: 'lost' };

/** All times are in milliseconds. */
export interface DwellConfig {
    readonly dwellDuration: number;
    readonly flickerGrace: number;
    readonly restPeriod: number;
}

export const DEFAULT_DWELL_CONFIG: DwellConfig = {
    dwellDuration: 1000,
    flickerGrace: 150,
    restPeriod: 400,
};

export interface DwellState {
    /** The zone gathering progress. */
    readonly zone: ZoneId | null;
    readonly heldFor: number;
    readonly awayFor: number;
    /** The zone just chosen. The look must leave it before it can be chosen again. */
    readonly latchedZone: ZoneId | null;
    readonly latchAwayFor: number;
    readonly restUntil: number;
    readonly lastTime: number;
}

export interface DwellOutput {
    readonly state: DwellState;
    /** Not null on the one update where a look has been held long enough. */
    readonly selection: ZoneId | null;
}

const NO_PROGRESS = { zone: null, heldFor: 0, awayFor: 0 } as const;

export function initialDwellState(now: number): DwellState {
    return { ...NO_PROGRESS, latchedZone: null, latchAwayFor: 0, restUntil: now, lastTime: now };
}

function updateLatch(
    state: DwellState,
    lookedAt: ZoneId | null,
    elapsed: number,
    config: DwellConfig,
): Pick<DwellState, 'latchedZone' | 'latchAwayFor'> {
    if (state.latchedZone === null || lookedAt === state.latchedZone) {
        return { latchedZone: state.latchedZone, latchAwayFor: 0 };
    }

    const latchAwayFor = state.latchAwayFor + elapsed;

    return latchAwayFor >= config.flickerGrace
        ? { latchedZone: null, latchAwayFor: 0 }
        : { latchedZone: state.latchedZone, latchAwayFor };
}

/** Moves a look forward in time. One continuous look can make at most one selection. */
export function updateDwell(
    state: DwellState,
    look: Look,
    now: number,
    config: DwellConfig,
): DwellOutput {
    const elapsed = now - state.lastTime;

    if (look.kind === 'closed') {
        return { state: { ...state, lastTime: now }, selection: null };
    }

    if (look.kind === 'lost') {
        return { state: { ...state, ...NO_PROGRESS, lastTime: now }, selection: null };
    }

    const lookedAt = look.kind === 'zone' ? look.zone : null;
    const latch = updateLatch(state, lookedAt, elapsed, config);
    const current: DwellState = { ...state, ...latch, lastTime: now };

    if (now < state.restUntil) {
        return { state: current, selection: null };
    }

    const target = lookedAt === latch.latchedZone ? null : lookedAt;

    if (state.zone === null || target !== state.zone) {
        const awayFor = state.awayFor + elapsed;
        const isFlicker = state.zone !== null && awayFor < config.flickerGrace;

        return {
            state: isFlicker
                ? { ...current, awayFor }
                : { ...current, ...NO_PROGRESS, zone: target },
            selection: null,
        };
    }

    const heldFor = state.heldFor + elapsed;

    if (heldFor < config.dwellDuration) {
        return { state: { ...current, heldFor, awayFor: 0 }, selection: null };
    }

    return {
        state: {
            ...NO_PROGRESS,
            latchedZone: state.zone,
            latchAwayFor: 0,
            restUntil: now + config.restPeriod,
            lastTime: now,
        },
        selection: state.zone,
    };
}

/** How much of the look has been held, 0 to 1. */
export function getProgress(state: DwellState, config: DwellConfig): number {
    return Math.min(state.heldFor / config.dwellDuration, 1);
}
