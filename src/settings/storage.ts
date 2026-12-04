/** Reads one saved value. Anything missing, broken or from an older version becomes null. */
export function loadSaved(key: string): unknown {
    try {
        const saved = localStorage.getItem(key);

        return saved === null ? null : JSON.parse(saved);
    } catch {
        return null;
    }
}

/** Saves one value on this device. A full or blocked store is not worth interrupting someone for. */
export function save(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        return;
    }
}

/** Whether a value is a plain object whose fields can be checked one by one. */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether a value is a list of real numbers. */
export function isNumberList(value: unknown): value is readonly number[] {
    return Array.isArray(value) && value.every((item) => Number.isFinite(item));
}
