import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { BoardAudio } from '../audio/board-audio';
import { unlockSound } from '../audio/sounds';
import { ZONES } from '../core/board';
import { BoardSession } from '../session/board-session';
import { EyeFeed } from '../session/eye-feed';
import { loadCalibration, saveCalibration } from '../settings/saved-calibration';
import type { SavedCalibration } from '../settings/saved-calibration';
import { loadLearnedWords } from '../settings/saved-words';
import { loadSettings, saveSettings } from '../settings/settings';
import type { InputMode, Settings } from '../settings/settings';
import { Board } from './Board';
import { Calibration } from './Calibration';
import { ControlBar } from './ControlBar';
import { Recovery } from './Recovery';
import { SettingsSheet } from './SettingsSheet';
import { useFaceTracker } from './use-face-tracker';
import { Welcome } from './Welcome';

type Screen = 'welcome' | 'calibration' | 'board';

interface AppServices {
    readonly session: BoardSession;
    readonly audio: BoardAudio;
    readonly feed: EyeFeed;
}

const CARER_CONTROLS = '[data-controls], [role="dialog"]';

function createServices(settings: Settings, onSilent: () => void): AppServices {
    const audio = new BoardAudio(settings, onSilent);
    const session = new BoardSession(audio, settings, loadLearnedWords(), performance.now());
    const feed = new EyeFeed();

    session.setCalibration(loadCalibration());
    feed.subscribe((reading, now) => {
        session.observeFace(reading, now);
    });

    return { session, audio, feed };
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
        setScreen(mode === 'gaze' && !loadCalibration() ? 'calibration' : 'board');
    };

    const finishCalibration = (calibration: SavedCalibration) => {
        saveCalibration(calibration);
        session.setCalibration(calibration);
        session.setResting(false, performance.now());
        setScreen('board');
    };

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

    const recalibrate = () => {
        setIsSettingsOpen(false);
        session.setResting(true, performance.now());
        setScreen('calibration');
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

    return (
        <main className="talking">
            <ControlBar
                camera={camera}
                isFaceSeen={snapshot.isFaceSeen}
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
                    onRecalibrate={recalibrate}
                    onForgetWords={() => {
                        session.forgetWords();
                    }}
                />
            </Recovery>
        </main>
    );
}
