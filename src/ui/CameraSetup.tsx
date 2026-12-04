import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import type { EyeFeed } from '../session/eye-feed';
import { getSetupAdvice } from '../session/setup-advice';
import type { SetupAdvice } from '../session/setup-advice';
import { CAMERA_PROBLEMS } from './camera-messages';
import { CameraMirror } from './CameraMirror';
import type { CameraState } from './use-face-tracker';

const ADVICE: Readonly<Record<SetupAdvice, string>> = {
    'no-face': 'I cannot see a face yet.',
    'too-far': 'Come a little closer.',
    'too-close': 'Move back a little.',
    'off-center': 'Bring the face to the middle of the picture.',
    'too-dark': 'It is dark. A lamp in front of the face would help.',
    ready: 'I can see your eyes well.',
};

const ADVICE_EVERY_MS = 400;

interface CameraSetupProps {
    readonly title: string;
    readonly children: ReactNode;
    readonly camera: CameraState;
    readonly feed: EyeFeed;
    readonly onBegin: () => void;
    readonly onRetryCamera: () => void;
    readonly onLeave: () => void;
    readonly leaveLabel: string;
}

function useSetupAdvice(feed: EyeFeed): SetupAdvice {
    const [advice, setAdvice] = useState<SetupAdvice>('no-face');

    useEffect(() => {
        let lastTime = -Infinity;

        return feed.subscribe((reading, now) => {
            if (now - lastTime >= ADVICE_EVERY_MS) {
                lastTime = now;
                setAdvice(getSetupAdvice(reading));
            }
        });
    }, [feed]);

    return advice;
}

/** The moment before a lesson: the camera starts, and the board says what would help. */
export function CameraSetup({
    title,
    children,
    camera,
    feed,
    onBegin,
    onRetryCamera,
    onLeave,
    leaveLabel,
}: CameraSetupProps) {
    const advice = useSetupAdvice(feed);

    if (camera.kind === 'failed') {
        return (
            <main className="setup">
                <h1>The camera did not start</h1>
                <p role="alert">{CAMERA_PROBLEMS[camera.problem]}</p>
                <div className="setup-actions">
                    <button type="button" className="button primary" onClick={onRetryCamera}>
                        Try again
                    </button>
                    <button type="button" className="button" onClick={onLeave}>
                        {leaveLabel}
                    </button>
                </div>
            </main>
        );
    }

    if (camera.kind !== 'running') {
        return (
            <main className="setup">
                <h1>Waking the board</h1>
                <p role="status">
                    If the browser asks, allow the camera. The first time takes a few seconds.
                </p>
                <div className="mirror mirror-empty" />
                <div className="setup-actions">
                    <button type="button" className="button" onClick={onLeave}>
                        {leaveLabel}
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="setup">
            <h1>{title}</h1>
            {children}
            <CameraMirror stream={camera.stream} />
            <p className="advice" data-ready={advice === 'ready'} role="status">
                {advice === 'ready' ? <Check /> : null}
                {ADVICE[advice]}
            </p>
            <div className="setup-actions">
                <button
                    type="button"
                    className="button primary"
                    disabled={advice === 'no-face'}
                    onClick={onBegin}
                >
                    Begin
                </button>
                <button type="button" className="button" onClick={onLeave}>
                    {leaveLabel}
                </button>
            </div>
        </main>
    );
}
