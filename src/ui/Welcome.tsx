import { Eye, EyeClosed, MousePointer2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { InputMode } from '../settings/settings';
import { PlanchetteArt } from './art/PlanchetteArt';

interface Choice {
    readonly mode: InputMode;
    readonly Icon: LucideIcon;
    readonly title: string;
    readonly detail: string;
}

const CHOICES: readonly Choice[] = [
    {
        mode: 'gaze',
        Icon: Eye,
        title: 'Use my eyes',
        detail: 'Hold a look to choose. Needs a webcam and half a minute of setup.',
    },
    {
        mode: 'blink',
        Icon: EyeClosed,
        title: 'Use a blink',
        detail: 'The planchette moves by itself. Close your eyes to stop it, or press a switch set to the space bar.',
    },
    {
        mode: 'pointer',
        Icon: MousePointer2,
        title: 'Use a pointer',
        detail: 'Mouse, touch, head mouse or number keys. No camera.',
    },
];

const LENS_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface WelcomeProps {
    readonly onChoose: (mode: InputMode) => void;
}

/** The first screen: what this is, and how the person wants to use it. */
export function Welcome({ onChoose }: WelcomeProps) {
    return (
        <main className="welcome">
            <div className="welcome-words">
                <h1>Planchette</h1>
                <p className="welcome-line">
                    People once asked this board to speak for spirits. Now it speaks for you.
                </p>
                <p>
                    For people who cannot speak or type. Look at a group of letters, look again, and
                    the board says what you mean.
                </p>

                <ul className="welcome-choices">
                    {CHOICES.map(({ mode, Icon, title, detail }) => (
                        <li key={mode}>
                            <button
                                type="button"
                                onClick={() => {
                                    onChoose(mode);
                                }}
                            >
                                <Icon />
                                <span>
                                    <strong>{title}</strong>
                                    <span>{detail}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>

                <p className="welcome-notice">
                    The camera picture never leaves this device. Planchette is not a medical device:
                    keep the usual call button within reach.
                </p>
            </div>

            <div className="welcome-art" aria-hidden="true">
                <div className="glow" />
                <PlanchetteArt />
                <div className="welcome-letters">
                    {LENS_LETTERS.map((letter) => (
                        <span key={letter}>{letter}</span>
                    ))}
                </div>
            </div>
        </main>
    );
}
