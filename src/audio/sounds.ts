/** The four things the board can be heard doing. */
export type BoardSound = 'open' | 'place' | 'back' | 'closure';

interface Partial {
    readonly ratio: number;
    readonly gain: number;
    readonly seconds: number;
}

const BELL_FUNDAMENTAL_HZ = 1180;
const BELL_STRIKES = [0, 0.28, 0.56, 1.3, 1.58, 1.86];

// Inharmonic partials are what make a struck metal sound like a bell and not an organ.
const BELL_PARTIALS: readonly Partial[] = [
    { ratio: 0.5, gain: 0.25, seconds: 1.6 },
    { ratio: 1, gain: 0.5, seconds: 1.2 },
    { ratio: 1.19, gain: 0.25, seconds: 0.9 },
    { ratio: 2.02, gain: 0.3, seconds: 0.6 },
    { ratio: 2.74, gain: 0.15, seconds: 0.35 },
];

const KNOCKS: Readonly<Record<BoardSound, readonly number[]>> = {
    open: [196],
    place: [196, 294],
    back: [147],
    closure: [392],
};

const KNOCK_SPACING_SECONDS = 0.07;
const KNOCK_SECONDS = 0.16;
const KNOCK_GAIN = 0.22;

let context: AudioContext | null = null;

function getContext(): AudioContext {
    context ??= new AudioContext();

    if (context.state === 'suspended') {
        void context.resume().catch(() => undefined);
    }

    return context;
}

function strike(audio: AudioContext, hertz: number, at: number, gain: number, seconds: number) {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();

    oscillator.frequency.value = hertz;
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(gain, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + seconds);

    oscillator.connect(envelope).connect(audio.destination);
    oscillator.start(at);
    oscillator.stop(at + seconds);
}

/** Browsers keep sound off until a click or key press. Call this from one, so the bell works later. */
export function unlockSound(): void {
    getContext();
}

/** A soft wooden knock for a step on the board. */
export function playBoardSound(sound: BoardSound): void {
    const audio = getContext();

    KNOCKS[sound].forEach((hertz, index) => {
        const at = audio.currentTime + index * KNOCK_SPACING_SECONDS;
        strike(audio, hertz, at, KNOCK_GAIN, KNOCK_SECONDS);
    });
}

/** Two bursts of three strikes, loud enough to call someone from the next room. */
export function ringBell(): void {
    const audio = getContext();

    BELL_STRIKES.forEach((offset) => {
        BELL_PARTIALS.forEach((partial) => {
            strike(
                audio,
                BELL_FUNDAMENTAL_HZ * partial.ratio,
                audio.currentTime + offset,
                partial.gain,
                partial.seconds,
            );
        });
    });
}
