import { Eye, EyeClosed, EyeOff, Pause, Play, Settings2 } from 'lucide-react';

import { CAMERA_PROBLEMS } from './camera-messages';
import type { CameraState } from './use-face-tracker';

interface ControlBarProps {
    readonly camera: CameraState;
    readonly isFaceSeen: boolean | null;
    readonly areEyesShut: boolean | null;
    readonly isResting: boolean;
    readonly isSilent: boolean;
    readonly onRest: (isResting: boolean) => void;
    readonly onOpenSettings: () => void;
    readonly onRetryCamera: () => void;
}

function CameraStatus({
    camera,
    isFaceSeen,
    areEyesShut,
}: Pick<ControlBarProps, 'camera' | 'isFaceSeen' | 'areEyesShut'>) {
    if (camera.kind === 'off') {
        return null;
    }

    if (camera.kind === 'failed') {
        return <span>{CAMERA_PROBLEMS[camera.problem]}</span>;
    }

    if (camera.kind === 'starting' || isFaceSeen === null) {
        return <span>Starting the camera</span>;
    }

    if (!isFaceSeen) {
        return (
            <span className="status-warning">
                <EyeOff /> I have lost your face
            </span>
        );
    }

    return (
        <span className="status-good">
            {areEyesShut ? <EyeClosed /> : <Eye />}
            {areEyesShut ? 'Your eyes are closed' : 'I can see your eyes'}
        </span>
    );
}

/** The carer's strip along the top. Everything the person needs is on the board itself. */
export function ControlBar({
    camera,
    isFaceSeen,
    areEyesShut,
    isResting,
    isSilent,
    onRest,
    onOpenSettings,
    onRetryCamera,
}: ControlBarProps) {
    return (
        <header className="control-bar" data-controls="">
            <h1>Planchette</h1>
            <div className="status" role="status">
                <CameraStatus camera={camera} isFaceSeen={isFaceSeen} areEyesShut={areEyesShut} />
                {isSilent ? (
                    <span className="status-warning">
                        This device has no private voice, so words are shown and not spoken.
                    </span>
                ) : null}
            </div>
            {camera.kind === 'failed' ? (
                <button type="button" className="button" onClick={onRetryCamera}>
                    Try again
                </button>
            ) : null}
            <button
                type="button"
                className="button"
                onClick={() => {
                    onRest(!isResting);
                }}
            >
                {isResting ? <Play /> : <Pause />}
                {isResting ? 'Carry on' : 'Rest'}
            </button>
            <button type="button" className="button" onClick={onOpenSettings}>
                <Settings2 />
                Settings
            </button>
        </header>
    );
}
