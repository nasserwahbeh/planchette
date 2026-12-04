import { getCluster, getSignInCluster } from './board';
import type { Cluster, SignType, ZoneId } from './board';

/** Which of the two looks comes next. */
export type Stage =
    | { readonly kind: 'choosing-cluster' }
    | { readonly kind: 'choosing-sign'; readonly cluster: Cluster };

/** One thing the person chose. A word remembers the letters it replaced, so it can be undone. */
export type MessageEntry =
    | { readonly kind: 'letter'; readonly value: string }
    | { readonly kind: 'space' }
    | {
          readonly kind: 'word';
          readonly value: string;
          readonly replaced: readonly MessageEntry[];
      };

/** Something the board must do outside itself. */
export type Effect =
    { readonly kind: 'say'; readonly text: string } | { readonly kind: 'ring-bell' };

export interface SpellerState {
    readonly stage: Stage;
    readonly message: readonly MessageEntry[];
}

export interface SpellerResult {
    readonly state: SpellerState;
    readonly effects: readonly Effect[];
}

interface SignOutcome {
    readonly message: readonly MessageEntry[];
    readonly effects?: readonly Effect[];
}

const CHOOSING_CLUSTER: Stage = { kind: 'choosing-cluster' };

/** An empty message, waiting for the first look. */
export function initialState(): SpellerState {
    return { stage: CHOOSING_CLUSTER, message: [] };
}

/** The letters of the word being spelled, which may be none. */
function getOpenLetters(message: readonly MessageEntry[]): readonly MessageEntry[] {
    const lastBreak = message.findLastIndex((entry) => entry.kind !== 'letter');

    return message.slice(lastBreak + 1);
}

/** The message as it is shown and spoken. A whispered word brings its own space. */
export function messageToString(message: readonly MessageEntry[]): string {
    return message
        .map((entry) => {
            switch (entry.kind) {
                case 'letter':
                    return entry.value;
                case 'space':
                    return ' ';
                case 'word':
                    return `${entry.value} `;
            }
        })
        .join('');
}

/** The unfinished word at the end of the message. Empty after a space or a whisper. */
export function getIncompleteWord(message: readonly MessageEntry[]): string {
    return messageToString(getOpenLetters(message));
}

/** The last finished word, or null at the start of a message. */
export function getPreviousWord(message: readonly MessageEntry[]): string | null {
    const finished = message.slice(0, message.length - getOpenLetters(message).length);

    return messageToString(finished).trim().split(' ').at(-1) || null;
}

function deleteLast(message: readonly MessageEntry[]): readonly MessageEntry[] {
    const last = message.at(-1);
    const rest = message.slice(0, -1);

    return last?.kind === 'word' ? [...rest, ...last.replaced] : rest;
}

function speakMessage(message: readonly MessageEntry[]): SignOutcome {
    const text = messageToString(message).trim();

    return text === '' ? { message } : { message: [], effects: [{ kind: 'say', text }] };
}

function acceptWhisper(message: readonly MessageEntry[], word: string | undefined): SignOutcome {
    if (!word) {
        return { message };
    }

    const replaced = getOpenLetters(message);
    const kept = message.slice(0, message.length - replaced.length);

    return { message: [...kept, { kind: 'word', value: word, replaced }] };
}

function applySign(
    sign: SignType,
    message: readonly MessageEntry[],
    whispers: readonly string[],
): SignOutcome {
    switch (sign.kind) {
        case 'letter':
            return { message: [...message, { kind: 'letter', value: sign.value }] };
        case 'space':
            return {
                message:
                    getOpenLetters(message).length === 0
                        ? message
                        : [...message, { kind: 'space' }],
            };
        case 'yes':
            return { message, effects: [{ kind: 'say', text: 'YES' }] };
        case 'no':
            return { message, effects: [{ kind: 'say', text: 'NO' }] };
        case 'bell':
            return { message, effects: [{ kind: 'ring-bell' }] };
        case 'delete':
            return { message: deleteLast(message) };
        case 'speak':
            return speakMessage(message);
        case 'whisper':
            return acceptWhisper(message, whispers[sign.index]);
    }
}

/** Applies one look. The first opens a cluster, the second uses a sign and returns to the start. */
export function selectZone(
    state: SpellerState,
    zone: ZoneId,
    whispers: readonly string[],
): SpellerResult {
    if (state.stage.kind === 'choosing-cluster') {
        const stage: Stage = { kind: 'choosing-sign', cluster: getCluster(zone) };

        return { state: { ...state, stage }, effects: [] };
    }

    const sign = getSignInCluster(state.stage.cluster, zone);
    const { message, effects = [] } = applySign(sign, state.message, whispers);

    return { state: { stage: CHOOSING_CLUSTER, message }, effects };
}

/** Goes back one look. The message is never changed. */
export function goBack(state: SpellerState): SpellerState {
    return state.stage.kind === 'choosing-cluster' ? state : { ...state, stage: CHOOSING_CLUSTER };
}
