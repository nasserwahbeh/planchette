import type { Point } from '../core/board';
import type { CalibrationAnchor, CalibrationModel } from '../core/calibration';
import { FEATURE_VERSION } from '../tracking/eye-features';
import { isNumberList, isRecord, loadSaved, save } from './storage';

const STORAGE_KEY = 'planchette.calibration';

/** What the board learned about one person's eyes. Numbers only, never a picture. */
export interface SavedCalibration {
    readonly model: CalibrationModel;
    /** Above this score the eyes count as shut. Looking down half closes the lids, so it is personal. */
    readonly closeAbove: number;
}

function isPoint(value: unknown): value is Point {
    return isRecord(value) && Number.isFinite(value['x']) && Number.isFinite(value['y']);
}

function isAnchor(value: unknown): value is CalibrationAnchor {
    return isRecord(value) && isPoint(value['from']) && isPoint(value['to']);
}

/** The last calibration on this device, or null if it is missing or from an older version. */
export function loadCalibration(): SavedCalibration | null {
    const saved = loadSaved(STORAGE_KEY);

    if (!isRecord(saved) || saved['version'] !== FEATURE_VERSION || !isRecord(saved['model'])) {
        return null;
    }

    const { means, scales, weightsX, weightsY, anchors } = saved['model'];
    const closeAbove = saved['closeAbove'];

    if (
        !isNumberList(means) ||
        !isNumberList(scales) ||
        !isNumberList(weightsX) ||
        !isNumberList(weightsY) ||
        !Array.isArray(anchors) ||
        !anchors.every(isAnchor) ||
        typeof closeAbove !== 'number'
    ) {
        return null;
    }

    const isConsistent =
        scales.length === means.length &&
        weightsX.length === means.length + 1 &&
        weightsY.length === means.length + 1;

    return isConsistent
        ? { model: { means, scales, weightsX, weightsY, anchors }, closeAbove }
        : null;
}

export function saveCalibration(calibration: SavedCalibration): void {
    save(STORAGE_KEY, { version: FEATURE_VERSION, ...calibration });
}
