import { useEffect, useRef, useState } from 'react';

import { ZONES } from '../core/board';
import type { CalibrationTarget } from '../core/calibration';
import { CalibrationRun } from '../session/calibration-run';
import type { CalibrationOutcome } from '../session/calibration-run';
import type { EyeFeed } from '../session/eye-feed';
import type { SavedCalibration } from '../settings/saved-calibration';
import { PlanchetteArt } from './art/PlanchetteArt';
import { getLensSize, getPlanchetteAngle, getPlanchettePoint } from './board-layout';
import { CameraMirror } from './CameraMirror';
import { CAMERA_PROBLEMS } from './camera-messages';
import type { CameraState } from './use-face-tracker';

const CLEAR_SHARE = 0.7;
const ENOUGH_CLEAR_AREAS = 5;

interface CalibrationProps {
    readonly camera: CameraState;
    readonly feed: EyeFeed;
    readonly onDone: (calibration: SavedCalibration) => void;
    readonly onUseBlink: () => void;
    readonly onRetryCamera: () => void;
    readonly onLeave: () => void;
}

interface FollowProps {
    readonly feed: EyeFeed;
    readonly onFinish: (outcome: CalibrationOutcome) => void;
}

/** The planchette visits seven places twice while the person follows it with their eyes. */
function FollowThePlanchette({ feed, onFinish }: FollowProps) {
    const [target, setTarget] = useState<CalibrationTarget>('middle');
    const [isFaceSeen, setIsFaceSeen] = useState(true);
    const [size, setSize] = useState({ width: 0, height: 0 });
    const areaRef = useRef<HTMLDivElement>(null);
    const fuseRef = useRef<SVGCircleElement>(null);

    useEffect(() => {
        const area = areaRef.current;

        if (!area) {
            return;
        }

        const observer = new ResizeObserver(([entry]) => {
            if (entry) {
                setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
            }
        });
        observer.observe(area);

        return () => {
            observer.disconnect();
        };
    }, []);

    useEffect(() => {
        const run = new CalibrationRun();

        const unsubscribe = feed.subscribe((reading, now) => {
            run.observe(reading, now);
            setIsFaceSeen(reading !== null);

            if (run.isFinished) {
                unsubscribe();
                onFinish(run.finish());

                return;
            }

            const progress = run.getProgress();
            setTarget(progress.target);

            if (fuseRef.current) {
                fuseRef.current.style.strokeDashoffset = String(1 - progress.completed);
            }
        });

        return unsubscribe;
    }, [feed, onFinish]);

    const zone = target === 'middle' ? null : target;
    const point = getPlanchettePoint(zone, size);

    return (
        <div ref={areaRef} className="follow" style={{ '--lens': `${getLensSize(size)}px` }}>
            <div
                className="planchette follow-planchette"
                data-face={isFaceSeen}
                style={{
                    transform: `translate3d(${point.x}px, ${point.y}px, 0) rotate(${getPlanchetteAngle(zone)}deg)`,
                }}
            >
                <PlanchetteArt fuseRef={fuseRef} />
                <span className="follow-point" />
            </div>
            <p className="follow-hint" role="status">
                {isFaceSeen
                    ? 'Follow the light with your eyes. Keep your head still if you can.'
                    : 'Waiting for your face. Nothing is lost.'}
            </p>
        </div>
    );
}

/** Teaches the board one person's eyes, then says honestly how well it went. */
export function Calibration({
    camera,
    feed,
    onDone,
    onUseBlink,
    onRetryCamera,
    onLeave,
}: CalibrationProps) {
    const [isFollowing, setIsFollowing] = useState(false);
    const [outcome, setOutcome] = useState<CalibrationOutcome | null>(null);

    const start = () => {
        setOutcome(null);
        setIsFollowing(true);
    };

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
                        Choose another way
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
                        Go back
                    </button>
                </div>
            </main>
        );
    }

    if (isFollowing && !outcome) {
        return (
            <main className="follow-screen">
                <h1 className="visually-hidden">Follow the planchette</h1>
                <FollowThePlanchette feed={feed} onFinish={setOutcome} />
            </main>
        );
    }

    if (outcome) {
        const { calibration, check } = outcome;
        const clearAreas = ZONES.filter((zone) => (check?.perTarget.get(zone) ?? 0) >= CLEAR_SHARE);
        const middleShare = check?.perTarget.get('middle') ?? 0;
        const isMiddleClear = middleShare >= CLEAR_SHARE;
        const isGood =
            calibration !== null && isMiddleClear && clearAreas.length >= ENOUGH_CLEAR_AREAS;

        return (
            <main className="setup">
                <h1>{isGood ? 'The board can follow you' : 'The board is unsure of your eyes'}</h1>
                <p role="status">
                    It read {clearAreas.length} of 6 areas clearly on the second visit
                    {isMiddleClear
                        ? ', and it knows when you are resting in the middle.'
                        : ', but it cannot always tell when you are resting in the middle.'}
                    {isGood
                        ? ''
                        : ' More light on the face and a camera at eye height usually help. Blinking needs no setup.'}
                </p>
                <ol className="check" aria-label="How clearly each area was read">
                    {ZONES.map((zone) => {
                        const share = Math.round((check?.perTarget.get(zone) ?? 0) * 100);

                        return (
                            <li key={zone} data-clear={clearAreas.includes(zone)}>
                                {share}%
                            </li>
                        );
                    })}
                    <li className="check-middle" data-clear={isMiddleClear}>
                        Middle {Math.round(middleShare * 100)}%
                    </li>
                </ol>
                <div className="setup-actions">
                    {calibration ? (
                        <button
                            type="button"
                            className={isGood ? 'button primary' : 'button'}
                            onClick={() => {
                                onDone(calibration);
                            }}
                        >
                            {isGood ? 'Start talking' : 'Use it anyway'}
                        </button>
                    ) : null}
                    <button
                        type="button"
                        className={isGood ? 'button' : 'button primary'}
                        onClick={start}
                    >
                        Do it again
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

    return (
        <main className="setup">
            <h1>Teach the board your eyes</h1>
            <p>
                Sit about an arm’s length away, with the face in the middle and light on it. The
                planchette will visit seven places, twice. Just look at the light in its lens.
            </p>
            <CameraMirror stream={camera.stream} />
            <div className="setup-actions">
                <button type="button" className="button primary" onClick={start}>
                    Begin
                </button>
                <button type="button" className="button" onClick={onLeave}>
                    Go back
                </button>
            </div>
        </main>
    );
}
