import { useEffect, useRef, useState } from 'react';

import { ZONES } from '../core/board';
import type { CalibrationSample } from '../core/calibration';
import { CalibrationRun } from '../session/calibration-run';
import type { CalibrationOutcome, CalibrationProgress } from '../session/calibration-run';
import type { EyeFeed } from '../session/eye-feed';
import { PlanchetteArt } from './art/PlanchetteArt';
import { getLensSize, getPlanchetteAngle } from './board-layout';
import { CameraSetup } from './CameraSetup';
import type { CameraState } from './use-face-tracker';

const CLEAR_SHARE = 0.7;
const ENOUGH_CLEAR_AREAS = 5;

// Long enough for the screen to change before the sums begin.
const LEARNING_DELAY_MS = 60;

type Step =
    | { readonly kind: 'setup' }
    | { readonly kind: 'following'; readonly known: readonly CalibrationSample[] }
    | { readonly kind: 'learning'; readonly run: CalibrationRun }
    | { readonly kind: 'finished'; readonly outcome: CalibrationOutcome | null };

interface CalibrationProps {
    readonly camera: CameraState;
    readonly feed: EyeFeed;
    readonly onDone: (outcome: CalibrationOutcome) => void;
    readonly onUseBlink: () => void;
    readonly onRetryCamera: () => void;
    readonly onLeave: () => void;
}

interface FollowProps {
    readonly feed: EyeFeed;
    readonly known: readonly CalibrationSample[];
    readonly onFinish: (run: CalibrationRun) => void;
}

interface ResultProps {
    readonly outcome: CalibrationOutcome | null;
    readonly onDone: (outcome: CalibrationOutcome) => void;
    readonly onAgain: (known: readonly CalibrationSample[]) => void;
    readonly onUseBlink: () => void;
}

function getHint(isFaceSeen: boolean, isPausing: boolean): string {
    if (!isFaceSeen) {
        return 'Waiting for your face. Nothing is lost.';
    }

    return isPausing
        ? 'Get comfortable. You can move a little.'
        : 'Follow the light with your eyes.';
}

/** The planchette visits places all over the board while the person follows its light. */
function FollowThePlanchette({ feed, known, onFinish }: FollowProps) {
    const [target, setTarget] = useState<CalibrationProgress['target']>('middle');
    const [isPausing, setIsPausing] = useState(true);
    const [isFaceSeen, setIsFaceSeen] = useState(true);
    const areaRef = useRef<HTMLDivElement>(null);
    const planchetteRef = useRef<HTMLDivElement>(null);
    const fuseRef = useRef<SVGCircleElement>(null);

    const angle = getPlanchetteAngle(target === 'middle' ? null : target);

    useEffect(() => {
        const area = areaRef.current;
        const planchette = planchetteRef.current;

        if (!area || !planchette) {
            return;
        }

        const run = new CalibrationRun(Math.random, known);

        const draw = ({ point, completed, isCollecting }: CalibrationProgress) => {
            const { width, height } = area.getBoundingClientRect();

            area.style.setProperty('--lens', `${getLensSize({ width, height })}px`);
            planchette.dataset['collecting'] = String(isCollecting);
            planchette.style.translate = `${point.x * width}px ${point.y * height}px`;
            fuseRef.current?.style.setProperty('stroke-dashoffset', String(1 - completed));
        };
        draw(run.getProgress());

        const unsubscribe = feed.subscribe((reading, now) => {
            run.observe(reading, now);
            setIsFaceSeen(reading !== null);

            const progress = run.getProgress();
            setTarget(progress.target);
            setIsPausing(progress.isPausing);
            draw(progress);

            if (run.isFinished) {
                unsubscribe();
                onFinish(run);
            }
        });

        return unsubscribe;
    }, [feed, known, onFinish]);

    return (
        <div ref={areaRef} className="follow">
            <div
                ref={planchetteRef}
                className="planchette follow-planchette"
                data-face={isFaceSeen}
                style={{ rotate: `${angle}deg` }}
            >
                <PlanchetteArt fuseRef={fuseRef} />
                <span className="follow-point" />
            </div>
            <p className="follow-hint" role="status">
                {getHint(isFaceSeen, isPausing)}
            </p>
        </div>
    );
}

/** Says honestly how well it went, on looks the board had not learned from. */
function CalibrationResult({ outcome, onDone, onAgain, onUseBlink }: ResultProps) {
    const getShare = (target: (typeof ZONES)[number] | 'middle') =>
        outcome?.check.perTarget.get(target) ?? 0;
    const clearAreas = ZONES.filter((zone) => getShare(zone) >= CLEAR_SHARE);
    const isMiddleClear = getShare('middle') >= CLEAR_SHARE;
    const isGood = isMiddleClear && clearAreas.length >= ENOUGH_CLEAR_AREAS;

    return (
        <main className="setup">
            <h1>{isGood ? 'The board can follow you' : 'The board is not sure yet'}</h1>
            <p role="status">
                In the last round it read {clearAreas.length} of 6 areas clearly
                {isMiddleClear
                    ? ', and it knows when you are resting in the middle.'
                    : ', but it cannot always tell when you are resting in the middle.'}
                {isGood ? '' : ' Another round usually helps. It adds to what it has learned.'}
            </p>
            <ol className="check" aria-label="How clearly each area was read">
                {ZONES.map((zone) => (
                    <li key={zone} data-clear={clearAreas.includes(zone)}>
                        {Math.round(getShare(zone) * 100)}%
                    </li>
                ))}
                <li className="check-middle" data-clear={isMiddleClear}>
                    Middle {Math.round(getShare('middle') * 100)}%
                </li>
            </ol>
            {isGood ? null : (
                <p className="advice">
                    Wearing glasses? Tilt the screen until its reflection leaves your eyes.
                </p>
            )}
            <div className="setup-actions">
                {outcome ? (
                    <>
                        <button
                            type="button"
                            className={isGood ? 'button primary' : 'button'}
                            onClick={() => {
                                onDone(outcome);
                            }}
                        >
                            {isGood ? 'Carry on' : 'Use it anyway'}
                        </button>
                        <button
                            type="button"
                            className={isGood ? 'button' : 'button primary'}
                            onClick={() => {
                                onAgain(outcome.samples);
                            }}
                        >
                            Add a round
                        </button>
                    </>
                ) : null}
                <button
                    type="button"
                    className="button"
                    onClick={() => {
                        onAgain([]);
                    }}
                >
                    Start over
                </button>
                {isGood ? null : (
                    <button type="button" className="button" onClick={onUseBlink}>
                        Use a blink instead
                    </button>
                )}
            </div>
        </main>
    );
}

/** Teaches the board where one person looks. */
export function Calibration({
    camera,
    feed,
    onDone,
    onUseBlink,
    onRetryCamera,
    onLeave,
}: CalibrationProps) {
    const [step, setStep] = useState<Step>({ kind: 'setup' });
    const [learn] = useState(() => (run: CalibrationRun) => {
        setStep({ kind: 'learning', run });
    });

    useEffect(() => {
        if (step.kind !== 'learning') {
            return;
        }

        const timer = setTimeout(() => {
            setStep({ kind: 'finished', outcome: step.run.finish() });
        }, LEARNING_DELAY_MS);

        return () => {
            clearTimeout(timer);
        };
    }, [step]);

    if (step.kind === 'setup' || camera.kind !== 'running') {
        return (
            <CameraSetup
                title="Teach the board your eyes"
                camera={camera}
                feed={feed}
                onBegin={() => {
                    setStep({ kind: 'following', known: [] });
                }}
                onRetryCamera={onRetryCamera}
                onLeave={onLeave}
                leaveLabel="Choose another way"
            >
                <p>
                    Sit as you usually do and follow the light in the planchette. There are three
                    short rounds, about a minute in all. Glasses are fine. Tilt the screen if it
                    reflects in them.
                </p>
            </CameraSetup>
        );
    }

    if (step.kind === 'following') {
        return (
            <main className="follow-screen">
                <h1 className="visually-hidden">Follow the planchette</h1>
                <FollowThePlanchette feed={feed} known={step.known} onFinish={learn} />
            </main>
        );
    }

    if (step.kind === 'learning') {
        return (
            <main className="setup">
                <h1>Learning your eyes</h1>
                <p role="status">This takes a moment.</p>
            </main>
        );
    }

    return (
        <CalibrationResult
            outcome={step.outcome}
            onDone={onDone}
            onAgain={(known) => {
                setStep({ kind: 'following', known });
            }}
            onUseBlink={onUseBlink}
        />
    );
}
