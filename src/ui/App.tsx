import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { BoardAudio } from '../audio/board-audio';
import { unlockSound } from '../audio/sounds';
import { ZONES } from '../core/board';
import { BoardSession } from '../session/board-session';
import type { CalibrationOutcome } from '../session/calibration-run';
import { EyeFeed } from '../session/eye-feed';
import type { LidOutcome } from '../session/lid-run';
import { loadModel, saveModel } from '../settings/saved-calibration';
import { loadLearnedWords } from '../settings/saved-words';
import { loadSettings, saveSettings } from '../settings/settings';
import type { InputMode, Settings } from '../settings/settings';
import { Board } from './Board';
import { Calibration } from './Calibration';
import { ControlBar } from './ControlBar';
import { LidLesson } from './LidLesson';
import { Recovery } from './Recovery';
import { SettingsSheet } from './SettingsSheet';
import { useFaceTracker } from './use-face-tracker';
import { Welcome } from './Welcome';

type Screen = 'welcome' | 'calibration' | 'lids' | 'board';

interface AppServices {
    readonly session: BoardSession;
    readonly audio: BoardAudio;
    readonly feed: EyeFeed;
}

const NO_FRAMES: readonly Float32Array[] = [];

// Every so many frames is enough to show open eyes looking everywhere.
const OPEN_FRAME_STEP = 6;

const CARER_CONTROLS = '[data-controls], [role="dialog"]';

function createServices(settings: Settings, onSilent: () => void): AppServices {
    const audio = new BoardAudio(settings, onSilent);
    const session = new BoardSession(audio, settings, loadLearnedWords(), performance.now());
    const feed = new EyeFeed();

    session.setGazeModel(loadModel('gaze'));
    session.setLidModel(loadModel('lids'));
    feed.subscribe((reading, now) => {
        session.observeFace(reading, now);
    });

    return { session, audio, feed };
}

/** A mode that needs teaching starts with the lesson it has not had yet. */
function getFirstScreen(mode: InputMode): Screen {
    if (mode === 'gaze' && !loadModel('gaze')) {
        return 'calibration';
    }

    return mode === 'blink' && !loadModel('lids') ? 'lids' : 'board';
}

/** The whole app: welcome, teaching the board your eyes, and the board. */
export function App() {
    const [settings, setSettings] = useState(loadSettings);
    const [isSilent, setIsSilent] = useState(false);
    const [{ session, audio, feed }] = useState(() =>
        createServices(settings, () => {
            setIsSilent(true);
        }),
    );
    const [screen, setScreen] = useState<Screen>('welcome');
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [wasResting, setWasResting] = useState(false);
    const [openFrames, setOpenFrames] = useState(NO_FRAMES);
    const [cameraAttempt, setCameraAttempt] = useState(0);
    const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);

    const isCameraNeeded = screen !== 'welcome' && settings.mode !== 'pointer';
    const camera = useFaceTracker(isCameraNeeded, cameraAttempt, feed.publish);

    const changeSettings = useCallback(
        (changes: Partial<Settings>) => {
            const next = { ...settings, ...changes };

            setSettings(next);
            saveSettings(next);
            audio.configure(next);
            session.configure(next, performance.now());
        },
        [audio, session, settings],
    );

    useEffect(() => {
        document.documentElement.dataset['appearance'] = settings.appearance;
        document.documentElement.dataset['lettering'] = settings.plainLettering ? 'plain' : 'fell';
    }, [settings.appearance, settings.plainLettering]);

    useEffect(() => {
        if (screen !== 'board') {
            return;
        }

        const handleKey = (event: KeyboardEvent) => {
            const isCarerControl =
                event.target instanceof Element && event.target.closest(CARER_CONTROLS) !== null;

            if (isCarerControl || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }

            const zone = ZONES.find((candidate) => event.key === String(candidate + 1));

            if (zone !== undefined) {
                session.choose(zone, performance.now());
            }

            if (event.key === 'Escape') {
                session.goBack(performance.now());
            }

            if (event.key === ' ' && settings.mode === 'blink') {
                event.preventDefault();
                session.chooseScanned(performance.now());
            }
        };

        window.addEventListener('keydown', handleKey);

        return () => {
            window.removeEventListener('keydown', handleKey);
        };
    }, [screen, session, settings.mode]);

    const chooseMode = (mode: InputMode) => {
        unlockSound();
        changeSettings({ mode });
        session.setResting(false, performance.now());
        setScreen(getFirstScreen(mode));
    };

    const showBoard = () => {
        session.setResting(false, performance.now());
        setScreen('board');
    };

    const finishCalibration = ({ model, samples }: CalibrationOutcome) => {
        saveModel('gaze', model);
        session.setGazeModel(model);
        setOpenFrames(
            samples
                .filter((_, index) => index % OPEN_FRAME_STEP === 0)
                .map((sample) => sample.features),
        );
        setScreen('lids');
    };

    const finishLidLesson = useCallback(
        ({ model }: LidOutcome) => {
            saveModel('lids', model);
            session.setLidModel(model);
            session.setResting(false, performance.now());
            setScreen('board');
        },
        [session],
    );

    const retryCamera = () => {
        setCameraAttempt((attempt) => attempt + 1);
    };

    const openSettings = (isOpen: boolean) => {
        if (isOpen) {
            setWasResting(snapshot.isResting);
        }

        session.setResting(isOpen || wasResting, performance.now());
        setIsSettingsOpen(isOpen);
    };

    const teachAgain = () => {
        setIsSettingsOpen(false);
        session.setResting(true, performance.now());
        setScreen(settings.mode === 'gaze' ? 'calibration' : 'lids');
    };

    if (screen === 'welcome') {
        return <Welcome onChoose={chooseMode} />;
    }

    if (screen === 'calibration') {
        return (
            <Calibration
                camera={camera}
                feed={feed}
                onDone={finishCalibration}
                onUseBlink={() => {
                    chooseMode('blink');
                }}
                onRetryCamera={retryCamera}
                onLeave={() => {
                    setScreen('welcome');
                }}
            />
        );
    }

    if (screen === 'lids') {
        return (
            <LidLesson
                camera={camera}
                feed={feed}
                openBefore={openFrames}
                onDone={finishLidLesson}
                onSkip={showBoard}
                onRetryCamera={retryCamera}
            />
        );
    }

    return (
        <main className="talking">
            <ControlBar
                camera={camera}
                isFaceSeen={snapshot.isFaceSeen}
                areEyesShut={snapshot.areEyesShut}
                isResting={snapshot.isResting}
                isSilent={isSilent}
                onRest={(isResting) => {
                    session.setResting(isResting, performance.now());
                }}
                onOpenSettings={() => {
                    openSettings(true);
                }}
                onRetryCamera={retryCamera}
            />
            <Board session={session} mode={settings.mode} />
            <Recovery fallback={null}>
                <SettingsSheet
                    isOpen={isSettingsOpen}
                    settings={settings}
                    onOpenChange={openSettings}
                    onChange={changeSettings}
                    onChooseMode={(mode) => {
                        setIsSettingsOpen(false);
                        chooseMode(mode);
                    }}
                    onTeachAgain={teachAgain}
                    onForgetWords={() => {
                        session.forgetWords();
                    }}
                />
            </Recovery>
        </main>
    );
}
