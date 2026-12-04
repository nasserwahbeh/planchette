import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Flame } from 'lucide-react';

import { getSignInCluster, getZoneBounds, ZONES } from '../core/board';
import type { Cluster, ZoneId } from '../core/board';
import type { BoardSession, BoardSnapshot } from '../session/board-session';
import type { InputMode } from '../settings/settings';
import { PlanchetteArt } from './art/PlanchetteArt';
import { getLensSize, PLACED_SIGNS } from './board-layout';
import { BoardMotion } from './board-motion';
import { SignFace } from './SignFace';
import { getSignName } from './sign-text';
import { useMediaQuery } from './use-media-query';

const HINTS: Readonly<Record<InputMode, string>> = {
    gaze: 'Look at a group of letters',
    blink: 'Close your eyes until you hear a knock',
    pointer: 'Rest on a group of letters, or click it',
};

const MEDIUM_MESSAGE_LENGTH = 22;
const LONG_MESSAGE_LENGTH = 48;

interface BoardProps {
    readonly session: BoardSession;
    readonly mode: InputMode;
}

function getMessageSize(message: string): 'short' | 'medium' | 'long' {
    if (message.length > LONG_MESSAGE_LENGTH) {
        return 'long';
    }

    return message.length > MEDIUM_MESSAGE_LENGTH ? 'medium' : 'short';
}

function getHint(snapshot: BoardSnapshot, mode: InputMode): string {
    if (snapshot.isResting) {
        return 'Resting. Nothing will be chosen.';
    }

    return snapshot.lastSpoken ?? HINTS[mode];
}

function getZoneName(zone: ZoneId, opened: Cluster | null, whispers: readonly string[]): string {
    if (opened) {
        return getSignName(getSignInCluster(opened, zone), whispers);
    }

    return PLACED_SIGNS.filter((placed) => placed.home === zone)
        .map((placed) => getSignName(placed.sign, whispers))
        .join(', ');
}

/** The talking board: six areas, the planchette, and the message in the middle. */
export function Board({ session, mode }: BoardProps) {
    const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);
    const isReduced = useMediaQuery('(prefers-reduced-motion: reduce)');
    const boardRef = useRef<HTMLDivElement>(null);
    const planchetteRef = useRef<HTMLDivElement>(null);
    const glowRef = useRef<HTMLDivElement>(null);
    const fuseRef = useRef<SVGCircleElement>(null);

    const { stage } = snapshot.speller;
    const opened = stage.kind === 'choosing-sign' ? stage.cluster : null;
    const hasMessage = snapshot.message !== '';

    useEffect(() => {
        const board = boardRef.current;
        const planchette = planchetteRef.current;
        const glow = glowRef.current;
        const fuse = fuseRef.current;

        if (!board || !planchette || !glow || !fuse) {
            return;
        }

        const signs = [...board.querySelectorAll<HTMLElement>('.sign')];
        const motion = new BoardMotion({ planchette, glow, fuse, signs });
        let frameRequest = 0;

        const observer = new ResizeObserver(([entry]) => {
            if (entry) {
                const { width, height } = entry.contentRect;
                board.style.setProperty('--lens', `${getLensSize({ width, height })}px`);
                motion.resize({ width, height });
            }
        });
        observer.observe(board);

        const drawFrame = (now: number) => {
            session.tick(now);

            const { speller } = session.getSnapshot();
            const cluster = speller.stage.kind === 'choosing-sign' ? speller.stage.cluster : null;
            motion.draw(session.getAim(), cluster, isReduced, now);
            frameRequest = requestAnimationFrame(drawFrame);
        };
        frameRequest = requestAnimationFrame(drawFrame);

        return () => {
            cancelAnimationFrame(frameRequest);
            observer.disconnect();
        };
    }, [session, isReduced]);

    return (
        <div ref={boardRef} className="board" data-resting={snapshot.isResting}>
            <div ref={glowRef} className="glow" aria-hidden="true" />
            <div ref={planchetteRef} className="planchette" aria-hidden="true">
                <PlanchetteArt fuseRef={fuseRef} />
            </div>

            <div aria-hidden="true">
                {PLACED_SIGNS.map((placed) => (
                    <div
                        key={placed.key}
                        className="sign"
                        data-kind={placed.sign.kind}
                        data-open={opened === placed.cluster}
                    >
                        <SignFace sign={placed.sign} whispers={snapshot.whispers} />
                    </div>
                ))}
            </div>

            <section className="message" aria-label="Message">
                {hasMessage ? (
                    <p className="message-text" data-size={getMessageSize(snapshot.message)}>
                        {snapshot.message}
                        <span className="message-caret" aria-hidden="true" />
                    </p>
                ) : (
                    <p className="message-hint">{getHint(snapshot, mode)}</p>
                )}

                {snapshot.isBlinkingTooFast ? (
                    <p className="blink-help" role="status">
                        I see you blinking. Keep your eyes closed until the knock.
                    </p>
                ) : null}

                <ul className="whispers" aria-label="Suggested words">
                    {snapshot.whispers.map((word) => (
                        <li key={word}>
                            <Flame />
                            {word}
                        </li>
                    ))}
                </ul>
            </section>

            <p className="visually-hidden" role="status">
                {snapshot.lastSpoken ?? snapshot.message}
            </p>

            {ZONES.map((zone) => {
                const bounds = getZoneBounds(zone);

                return (
                    <button
                        key={zone}
                        type="button"
                        className="zone"
                        data-zone={zone}
                        aria-label={getZoneName(zone, opened, snapshot.whispers)}
                        aria-keyshortcuts={String(zone + 1)}
                        style={{
                            insetInlineStart: `${bounds.x * 100}%`,
                            insetBlockStart: `${bounds.y * 100}%`,
                            inlineSize: `${bounds.width * 100}%`,
                            blockSize: `${bounds.height * 100}%`,
                        }}
                        onPointerEnter={(event) => {
                            if (event.pointerType !== 'touch') {
                                session.pointAt(zone);
                            }
                        }}
                        onPointerLeave={() => {
                            session.pointAt(null);
                        }}
                        onClick={() => {
                            session.choose(zone, performance.now());
                        }}
                    />
                );
            })}
        </div>
    );
}
