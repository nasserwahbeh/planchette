import type { LearnedWords } from '../core/whispers';
import type { BoardOutput } from '../session/board-session';
import { saveLearnedWords } from '../settings/saved-words';
import type { Settings } from '../settings/settings';
import { playBoardSound, ringBell } from './sounds';
import type { BoardSound } from './sounds';
import { speak } from './speech';

/** Carries out what the board decides: speaking, ringing, knocking, remembering words. */
export class BoardAudio implements BoardOutput {
    readonly #onSilent: () => void;
    #settings: Settings;

    /** `onSilent` is called when the device has no voice that keeps words private. */
    constructor(settings: Settings, onSilent: () => void) {
        this.#settings = settings;
        this.#onSilent = onSilent;
    }

    configure(settings: Settings): void {
        this.#settings = settings;
    }

    say(text: string): void {
        const { voiceUri, speechRate } = this.#settings;

        if (!speak(text, { voiceUri, rate: speechRate })) {
            this.#onSilent();
        }
    }

    ringBell(): void {
        ringBell();
    }

    playSound(sound: BoardSound): void {
        if (this.#settings.boardSounds) {
            playBoardSound(sound);
        }
    }

    saveWords(words: LearnedWords): void {
        saveLearnedWords(words);
    }
}
