/** How the person sounds. */
export interface VoiceChoice {
    /** Empty means the device's own default. */
    readonly voiceUri: string;
    readonly rate: number;
}

let privateVoices: readonly SpeechSynthesisVoice[] = [];

/** Whether this browser can speak at all. */
export function canSpeak(): boolean {
    return 'speechSynthesis' in window;
}

/**
 * Voices on this device. Online voices are left out: they would send the message to a server.
 * Returns the same list until the voices change, so React can compare it.
 */
export function getPrivateVoices(): readonly SpeechSynthesisVoice[] {
    const found = canSpeak()
        ? window.speechSynthesis.getVoices().filter((voice) => voice.localService)
        : [];
    const isSame =
        found.length === privateVoices.length &&
        found.every((voice, index) => voice.voiceURI === privateVoices[index]?.voiceURI);

    if (!isSame) {
        privateVoices = found;
    }

    return privateVoices;
}

/** Calls back when the list of voices is ready or changes. Returns the unsubscribe function. */
export function subscribeToVoices(onChange: () => void): () => void {
    if (!canSpeak()) {
        return () => undefined;
    }

    window.speechSynthesis.addEventListener('voiceschanged', onChange);

    return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', onChange);
    };
}

/**
 * Says the words aloud, replacing anything still being said.
 * Returns false when the device has no private voice, so the interface can say so.
 */
export function speak(text: string, choice: VoiceChoice): boolean {
    const voices = getPrivateVoices();
    const language = navigator.language.slice(0, 2);
    const voice =
        voices.find((candidate) => candidate.voiceURI === choice.voiceUri) ??
        voices.find((candidate) => candidate.default) ??
        voices.find((candidate) => candidate.lang.startsWith(language)) ??
        voices[0];

    if (!voice) {
        return false;
    }

    // Some voices spell out words written in capitals.
    const utterance = new SpeechSynthesisUtterance(text.toLowerCase());
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = choice.rate;

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);

    return true;
}
