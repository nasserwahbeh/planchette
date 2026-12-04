import type { CalibrationModel } from '../core/calibration';
import { FEATURE_VERSION } from '../tracking/eye-reading';
import { isRecord, loadSaved, save } from './storage';

/** What has been learned about one person: where they look, and how their closed eyes look. */
export type SavedModel = 'gaze' | 'lids';

const STORAGE_KEYS: Readonly<Record<SavedModel, string>> = {
    gaze: 'planchette.calibration',
    lids: 'planchette.lids',
};

const BYTES_PER_NUMBER = 4;

/** Thousands of weights are a third of the size this way. */
function pack(numbers: Float32Array): string {
    const bytes = new Uint8Array(numbers.buffer, numbers.byteOffset, numbers.byteLength);

    return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
}

function unpack(value: unknown): Float32Array | null {
    if (typeof value !== 'string') {
        return null;
    }

    try {
        const bytes = Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
        const isWhole = bytes.length > 0 && bytes.length % BYTES_PER_NUMBER === 0;
        const numbers = isWhole ? new Float32Array(bytes.buffer) : null;

        return numbers?.every(Number.isFinite) ? numbers : null;
    } catch {
        return null;
    }
}

/** A model from an earlier visit, or null if it is missing, damaged or from an older version. */
export function loadModel(kind: SavedModel): CalibrationModel | null {
    const saved = loadSaved(STORAGE_KEYS[kind]);

    if (!isRecord(saved) || saved['version'] !== FEATURE_VERSION) {
        return null;
    }

    const { x, y } = saved;
    const means = unpack(saved['means']);
    const scales = unpack(saved['scales']);
    const weightsX = unpack(saved['weightsX']);
    const weightsY = unpack(saved['weightsY']);

    if (
        !means ||
        !scales ||
        !weightsX ||
        !weightsY ||
        typeof x !== 'number' ||
        typeof y !== 'number'
    ) {
        return null;
    }

    const isConsistent = [scales, weightsX, weightsY].every((list) => list.length === means.length);

    return isConsistent ? { means, scales, weightsX, weightsY, center: { x, y } } : null;
}

/** Saves averages and weights, on this device. The averages hold a 16 by 10 smudge of each eye, no photograph. */
export function saveModel(kind: SavedModel, model: CalibrationModel): void {
    save(STORAGE_KEYS[kind], {
        version: FEATURE_VERSION,
        means: pack(model.means),
        scales: pack(model.scales),
        weightsX: pack(model.weightsX),
        weightsY: pack(model.weightsY),
        ...model.center,
    });
}
