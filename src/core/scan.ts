import { ZONES } from './board';
import type { ZoneId } from './board';

/** All times are in milliseconds. */
export interface ScanConfig {
    readonly scanStep: number;
    readonly restPeriod: number;
}

export const DEFAULT_SCAN_CONFIG: ScanConfig = { scanStep: 1400, restPeriod: 400 };

/** Where the planchette is while it moves by itself. */
export interface ScanState {
    readonly zone: ZoneId;
    /** Time spent on this zone with the eyes open. */
    readonly elapsed: number;
    readonly restUntil: number;
    readonly lastTime: number;
}

export function initialScanState(now: number): ScanState {
    return { zone: 0, elapsed: 0, restUntil: now, lastTime: now };
}

/** Moves the planchette on when its time is up. While the eyes are closed it stays where it is. */
export function updateScan(
    state: ScanState,
    eyesClosed: boolean,
    now: number,
    config: ScanConfig,
): ScanState {
    if (eyesClosed || now < state.restUntil) {
        return { ...state, lastTime: now };
    }

    const elapsed = state.elapsed + now - state.lastTime;

    if (elapsed < config.scanStep) {
        return { ...state, elapsed, lastTime: now };
    }

    return { ...state, zone: ZONES[state.zone + 1] ?? 0, elapsed: 0, lastTime: now };
}

/** Starts again from the first zone after a short rest. */
export function restartScan(now: number, config: ScanConfig): ScanState {
    return { ...initialScanState(now), restUntil: now + config.restPeriod };
}
