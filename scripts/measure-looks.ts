import { ALL_CLUSTERS, getSignInCluster, ZONES } from '../src/core/board';
import {
    getIncompleteWord,
    getPreviousWord,
    initialState,
    messageToString,
    selectZone,
} from '../src/core/speller';
import type { SpellerState } from '../src/core/speller';
import { predictWords } from '../src/core/whispers';
import { VOCABULARY } from '../src/words/vocabulary';

/**
 * Counts the looks a person needs for everyday messages if they take every useful whisper.
 * The board starts without any learned words. Looks to speak the message are not counted.
 */
const MESSAGES = [
    'I AM COLD',
    'PLEASE TURN ME OVER',
    'MY LEFT LEG HURTS',
    'CAN YOU CLOSE THE WINDOW',
    'I WANT TO SEE MY SISTER',
    'THE TUBE IS UNCOMFORTABLE',
    'WHAT TIME IS IT',
    'THANK YOU FOR STAYING',
    'I AM NOT IN PAIN',
    'DID THE DOG EAT TODAY',
];

function choose(
    state: SpellerState,
    kind: string,
    value: string | number,
    whispers: readonly string[],
) {
    for (const home of ZONES) {
        for (const place of ZONES) {
            const sign = getSignInCluster(ALL_CLUSTERS[home], place);
            const isWanted =
                sign.kind === kind &&
                (sign.kind !== 'letter' || sign.value === value) &&
                (sign.kind !== 'whisper' || sign.index === value);

            if (isWanted) {
                return selectZone(selectZone(state, home, whispers).state, place, whispers).state;
            }
        }
    }

    throw new Error(`No sign for ${kind} ${value}`);
}

function countLooks(message: string, useWhispers: boolean): number {
    let state = initialState();
    let looks = 0;

    while (messageToString(state.message).trim() !== message) {
        const written = messageToString(state.message);
        const partial = getIncompleteWord(state.message);
        const word = message.slice(written.length - partial.length).split(' ')[0] ?? '';
        const whispers = predictWords(
            partial,
            getPreviousWord(state.message),
            VOCABULARY,
            new Map(),
        );
        const whisper = whispers.indexOf(word);
        const next = message[written.length];

        if (useWhispers && whisper >= 0) {
            state = choose(state, 'whisper', whisper, whispers);
        } else if (next === ' ') {
            state = choose(state, 'space', '', whispers);
        } else {
            state = choose(state, 'letter', next ?? '', whispers);
        }

        looks += 2;
    }

    return looks;
}

const rows = MESSAGES.map((message) => ({
    message,
    'letters only': countLooks(message, false),
    'with whispers': countLooks(message, true),
}));
const lettersOnly = rows.reduce((total, row) => total + row['letters only'], 0);
const withWhispers = rows.reduce((total, row) => total + row['with whispers'], 0);

console.table(rows);
console.log(
    `${lettersOnly} looks letter by letter, ${withWhispers} with whispers: ${Math.round((1 - withWhispers / lettersOnly) * 100)}% fewer.`,
);
