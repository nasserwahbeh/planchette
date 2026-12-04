const MAX_PREDICTIONS = 4;

/** The words the board knows before it has met anyone. All in capitals. */
export interface WhisperVocabulary {
    /** Most useful first. */
    readonly rankedWords: readonly string[];
    /** Previous word to likely next words, best first. The empty key starts a message. */
    readonly followers: ReadonlyMap<string, readonly string[]>;
}

/** The person's own words and how often they have used them. */
export type LearnedWords = ReadonlyMap<string, number>;

/**
 * Up to four words that could come next. Each starts with the letters so far.
 * Usual followers of the previous word come first, then the person's own words, then common words.
 */
export function predictWords(
    partialWord: string,
    previousWord: string | null,
    vocabulary: WhisperVocabulary,
    learned: LearnedWords,
): readonly string[] {
    const partial = partialWord.toUpperCase();
    const followers = vocabulary.followers.get(previousWord?.toUpperCase() ?? '') ?? [];
    const ownWords = [...learned].sort(([, a], [, b]) => b - a).map(([word]) => word);

    const candidates = [...followers, ...ownWords, ...vocabulary.rankedWords].filter(
        (word) => word.startsWith(partial) && word.length > partial.length,
    );

    return [...new Set(candidates)].slice(0, MAX_PREDICTIONS);
}

/** Counts the words of a finished message. */
export function learnWords(learned: LearnedWords, words: readonly string[]): LearnedWords {
    return words
        .map((word) => word.toUpperCase())
        .filter((word) => word !== '')
        .reduce<LearnedWords>(
            (counts, word) => new Map([...counts, [word, (counts.get(word) ?? 0) + 1]]),
            learned,
        );
}
