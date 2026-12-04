import { Eye, EyeClosed } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { playBoardSound } from '../audio/sounds';
import type { EyeFeed } from '../session/eye-feed';
import { LidRun } from '../session/lid-run';
import type { LidOutcome, LidStep } from '../session/lid-run';
import { CameraSetup } from './CameraSetup';
import type { CameraState } from './use-face-tracker';

const CLEAR_SHARE = 0.8;

// Long enough for the screen to change before the sums begin.
const LEARNING_DELAY_MS = 60;

type Step =
    | { readonly kind: 'setup' }
    | { readonly kind: 'watching' }
    | { readonly kind: 'learning'; readonly run: LidRun }
    | { readonly kind: 'unsure'; readonly outcome: LidOutcome | null };

interface LidLessonProps {
    readonly camera: CameraState;
    readonly feed: EyeFeed;
    /** Frames with the eyes open, from learning the gaze just before. */
    readonly openBefore: readonly Float32Array[];
    readonly onDone: (outcome: LidOutcome) => void;
    readonly onSkip: () => void;
    readonly onRetryCamera: () => void;
}

interface WatchProps {
    readonly feed: EyeFeed;
    readonly openBefore: readonly Float32Array[];
    readonly onFinish: (run: LidRun) => void;
}

/** Asks for two closures. Every change has a sound, because half of it happens with closed eyes. */
function WatchTheLids({ feed, openBefore, onFinish }: WatchProps) {
    const [lidStep, setLidStep] = useState<LidStep>('open');
    const progressRef = useRef<HTMLProgressElement>(null);

    useEffect(() => {
        const run = new LidRun(Math.random, openBefore);
        let current: LidStep = run.step;

        const unsubscribe = feed.subscribe((reading, now) => {
            run.observe(reading, now);

            if (progressRef.current) {
                progressRef.current.value = run.completed;
            }

            if (run.step !== current || run.isFinished) {
                current = run.step;
                playBoardSound(current === 'shut' ? 'closure' : 'place');
                setLidStep(current);
            }

            if (run.isFinished) {
                unsubscribe();
                onFinish(run);
            }
        });

        return unsubscribe;
    }, [feed, openBefore, onFinish]);

    return (
        <main className="setup lid-lesson">
            {lidStep === 'shut' ? <EyeClosed /> : <Eye />}
            <h1 role="status">
                {lidStep === 'shut'
                    ? 'Close your eyes until the next knock'
                    : 'Look around the screen'}
            </h1>
            <progress ref={progressRef} max={1} value={0} aria-label="Progress" />
        </main>
    );
}

/** Teaches the board what this person's closed eyes look like. */
export function LidLesson({
    camera,
    feed,
    openBefore,
    onDone,
    onSkip,
    onRetryCamera,
}: LidLessonProps) {
    const [step, setStep] = useState<Step>({ kind: 'setup' });
    const [learn] = useState(() => (run: LidRun) => {
        setStep({ kind: 'learning', run });
    });

    useEffect(() => {
        if (step.kind !== 'learning') {
            return;
        }

        const timer = setTimeout(() => {
            const outcome = step.run.finish();
            const isClear =
                outcome && outcome.shutShare >= CLEAR_SHARE && outcome.openShare >= CLEAR_SHARE;

            if (isClear) {
                onDone(outcome);
            } else {
                setStep({ kind: 'unsure', outcome });
            }
        }, LEARNING_DELAY_MS);

        return () => {
            clearTimeout(timer);
        };
    }, [step, onDone]);

    const watch = () => {
        setStep({ kind: 'watching' });
    };

    if (step.kind === 'setup' || camera.kind !== 'running') {
        return (
            <CameraSetup
                title="Teach the board your blink"
                camera={camera}
                feed={feed}
                onBegin={watch}
                onRetryCamera={onRetryCamera}
                onLeave={onSkip}
                leaveLabel="Skip this"
            >
                <p>
                    You will hear a knock. Close your eyes, and keep them closed until the next
                    knock. That happens twice. Turn the sound on.
                </p>
            </CameraSetup>
        );
    }

    if (step.kind === 'watching') {
        return <WatchTheLids feed={feed} openBefore={openBefore} onFinish={learn} />;
    }

    if (step.kind === 'learning') {
        return (
            <main className="setup">
                <h1>Learning your blink</h1>
                <p role="status">This takes a moment.</p>
            </main>
        );
    }

    const { outcome } = step;

    return (
        <main className="setup">
            <h1>The board is not sure of your blink</h1>
            <p role="status">
                It recognised {Math.round((outcome?.shutShare ?? 0) * 100)}% of the second closure.
                Keep your eyes closed from one knock to the next, and tilt the screen if it reflects
                in your glasses.
            </p>
            <div className="setup-actions">
                <button type="button" className="button primary" onClick={watch}>
                    Do it again
                </button>
                {outcome ? (
                    <button
                        type="button"
                        className="button"
                        onClick={() => {
                            onDone(outcome);
                        }}
                    >
                        Use it anyway
                    </button>
                ) : null}
                <button type="button" className="button" onClick={onSkip}>
                    Skip this
                </button>
            </div>
        </main>
    );
}
