import { CALIBRATION_TARGETS } from '../core/calibration';
import type { CalibrationModel, TargetScore } from '../core/calibration';
import { FEATURE_VERSION } from '../tracking/eye-features';
import { isNumberList, isRecord, loadSaved, save } from './storage';

const STORAGE_KEY = 'planchette.calibration';

/** What the board learned about one person's eyes. Numbers only, never a picture. */
export interface SavedCalibration {
    readonly model: CalibrationModel;
    /** How shut this person's open eyes look, at the most. Looking down half closes the lids. */
    readonly openLevel: number;
}

function isTargetScore(value: unknown, width: number): value is TargetScore {
    return (
        isRecord(value) &&
        CALIBRATION_TARGETS.some((target) => target === value['target']) &&
        isNumberList(value['weights']) &&
        value['weights'].length === width + 1
    );
}

/** The last calibration on this device, or null if it is missing or from an older version. */
export function loadCalibration(): SavedCalibration | null {
    const saved = loadSaved(STORAGE_KEY);

    if (!isRecord(saved) || saved['version'] !== FEATURE_VERSION || !isRecord(saved['model'])) {
        return null;
    }

    const { means, scales, scores } = saved['model'];
    const openLevel = saved['openLevel'];

    if (!isNumberList(means) || !isNumberList(scales) || scales.length !== means.length) {
        return null;
    }

    const isScore = (value: unknown): value is TargetScore => isTargetScore(value, means.length);

    if (!Array.isArray(scores) || !scores.every(isScore) || typeof openLevel !== 'number') {
        return null;
    }

    return scores.length === 0 ? null : { model: { means, scales, scores }, openLevel };
}

export function saveCalibration(calibration: SavedCalibration): void {
    save(STORAGE_KEY, { version: FEATURE_VERSION, ...calibration });
}
