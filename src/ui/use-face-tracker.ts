import { useEffect, useState } from 'react';

import type { EyeListener } from '../session/eye-feed';
import { startFaceTracker, TrackerError } from '../tracking/face-tracker';
import type { FaceTracker, TrackerProblem } from '../tracking/face-tracker';

/** What the camera is doing. */
export type CameraState =
    | { readonly kind: 'off' }
    | { readonly kind: 'starting' }
    | { readonly kind: 'running'; readonly stream: MediaStream }
    | { readonly kind: 'failed'; readonly problem: TrackerProblem };

const OFF: CameraState = { kind: 'off' };
const STARTING: CameraState = { kind: 'starting' };

/** Runs the camera only while it is needed. Change `attempt` to try again after a failure. */
export function useFaceTracker(
    isNeeded: boolean,
    attempt: number,
    onReading: EyeListener,
): CameraState {
    const [result, setResult] = useState<CameraState>(STARTING);

    useEffect(() => {
        if (!isNeeded) {
            return;
        }

        let isCancelled = false;
        let tracker: FaceTracker | null = null;

        const start = async () => {
            try {
                const started = await startFaceTracker(onReading);

                if (isCancelled) {
                    started.stop();

                    return;
                }

                tracker = started;
                setResult({ kind: 'running', stream: started.stream });
            } catch (error) {
                if (!isCancelled) {
                    const problem = error instanceof TrackerError ? error.problem : 'model-failed';
                    setResult({ kind: 'failed', problem });
                }
            }
        };

        void start();

        return () => {
            isCancelled = true;
            tracker?.stop();
            setResult(STARTING);
        };
    }, [isNeeded, attempt, onReading]);

    return isNeeded ? result : OFF;
}
