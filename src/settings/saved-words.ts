import type { LearnedWords } from '../core/whispers';
import { isRecord, loadSaved, save } from './storage';

const STORAGE_KEY = 'planchette.words';

/** The person's own words from earlier visits. */
export function loadLearnedWords(): LearnedWords {
    const saved = loadSaved(STORAGE_KEY);

    if (!isRecord(saved)) {
        return new Map();
    }

    return new Map(
        Object.entries(saved).flatMap(([word, count]): [string, number][] =>
            typeof count === 'number' && count > 0 ? [[word, count]] : [],
        ),
    );
}

export function saveLearnedWords(words: LearnedWords): void {
    save(STORAGE_KEY, Object.fromEntries(words));
}
