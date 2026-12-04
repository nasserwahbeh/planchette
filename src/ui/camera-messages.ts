import type { TrackerProblem } from '../tracking/face-tracker';

/** What went wrong with the camera and what to do about it. */
export const CAMERA_PROBLEMS: Readonly<Record<TrackerProblem, string>> = {
    'no-camera': 'No camera found. Plug one in, then try again.',
    'permission-denied':
        'The camera is blocked. Allow it from the icon beside the web address, then try again.',
    'camera-busy': 'Another app is using the camera. Close that app, then try again.',
    'model-failed': 'Face tracking could not start. Try again, or use a recent Chrome or Edge.',
};
