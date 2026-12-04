export interface FilterConfig {
    readonly minCutoff: number;
    readonly beta: number;
    readonly dcutoff: number;
}

export interface FilterState {
    readonly x: number;
    readonly dx: number;
    readonly lastTime: number;
}

/**
 * Initial state
 */
export function initialFilterState(initialValue: number, now: number): FilterState {
    return {
        x: initialValue,
        dx: 0,
        lastTime: now,
    };
}

/**
 * Apply filter to a new sample
 */
export function filter(
    state: FilterState,
    value: number,
    now: number,
    config: FilterConfig,
): FilterState {
    const dt = (now - state.lastTime) / 1000;

    if (dt <= 0) {
        return state;
    }

    const alpha = (cutoff: number): number => {
        const tau = 1 / (2 * Math.PI * cutoff);
        return 1 / (1 + tau / dt);
    };

    const rawDx = (value - state.x) / dt;
    const alphaDx = alpha(config.dcutoff);
    const dx = alphaDx * rawDx + (1 - alphaDx) * state.dx;

    const cutoff = config.minCutoff + config.beta * Math.abs(dx);
    const alphaX = alpha(cutoff);
    const x = alphaX * value + (1 - alphaX) * state.x;

    return {
        x,
        dx,
        lastTime: now,
    };
}

/**
 * Get the current filtered value
 */
export function getValue(state: FilterState): number {
    return state.x;
}
