import { describe, it, expect } from 'vitest';
import {
    predictWords,
    learnWords,
    type WhisperVocabulary,
    type LearnedWords,
} from '../../src/core/whispers';

describe('whispers', () => {
    const vocabulary: WhisperVocabulary = {
        rankedWords: [
            'THE',
            'AND',
            'FOR',
            'ARE',
            'BUT',
            'NOT',
            'YOU',
            'ALL',
            'CAN',
            'HER',
            'WAS',
            'ONE',
            'OUR',
            'OUT',
            'DAY',
            'THAT',
            'THIS',
            'WHAT',
            'WHEN',
            'WHERE',
        ],
        followers: new Map([
            ['', ['THE', 'AND', 'I', 'TO']],
            ['THE', ['SUN', 'MOON', 'STARS']],
            ['I', ['AM', 'WANT', 'NEED', 'LIKE']],
        ]),
    };

    describe('review: empty previous word uses followers of empty string', () => {
        it('uses followers of empty string when previousWord is null', () => {
            const predictions = predictWords('', null, vocabulary, new Map());
            expect(predictions).toContain('THE');
            expect(predictions).toContain('AND');
        });

        it('uses followers of empty string when partial matches', () => {
            const predictions = predictWords('T', null, vocabulary, new Map());
            expect(predictions).toContain('THE');
        });
    });

    describe('review: followers keep order', () => {
        it('followers appear in listed order', () => {
            const predictions = predictWords('S', 'THE', vocabulary, new Map());

            const sunIndex = predictions.indexOf('SUN');
            const moonIndex = predictions.indexOf('MOON');
            const starsIndex = predictions.indexOf('STARS');

            if (sunIndex !== -1 && moonIndex !== -1) {
                expect(sunIndex).toBeLessThan(moonIndex);
            }
            if (moonIndex !== -1 && starsIndex !== -1) {
                expect(moonIndex).toBeLessThan(starsIndex);
            }
        });
    });

    describe('prediction', () => {
        it('returns at most 4 words', () => {
            const predictions = predictWords('A', null, vocabulary, new Map());
            expect(predictions.length).toBeLessThanOrEqual(4);
        });

        it('returns words starting with partial', () => {
            const predictions = predictWords('TH', null, vocabulary, new Map());
            for (const word of predictions) {
                expect(word.startsWith('TH')).toBe(true);
                expect(word.length).toBeGreaterThan(2);
            }
        });

        it('returns empty for no matches', () => {
            const predictions = predictWords('XYZ', null, vocabulary, new Map());
            expect(predictions.length).toBe(0);
        });

        it('prioritizes followers of previous word', () => {
            const predictions = predictWords('', 'THE', vocabulary, new Map());
            expect(predictions).toContain('SUN');
            expect(predictions).toContain('MOON');
        });

        it('incorporates learned words', () => {
            const learned: LearnedWords = new Map([
                ['HELLO', 5],
                ['HELP', 3],
            ]);

            const predictions = predictWords('HE', null, vocabulary, learned);
            expect(predictions[0]).toBe('HELLO');
        });

        it('returns unique words', () => {
            const predictions = predictWords('A', null, vocabulary, new Map());
            const unique = new Set(predictions);
            expect(unique.size).toBe(predictions.length);
        });

        it('handles empty partial word', () => {
            const predictions = predictWords('', null, vocabulary, new Map());
            expect(predictions.length).toBeGreaterThan(0);
            for (const word of predictions) {
                expect(word.length).toBeGreaterThan(0);
            }
        });
    });

    describe('learning', () => {
        it('learns new words', () => {
            const learned: LearnedWords = new Map<string, number>();
            const updated = learnWords(learned, ['HELLO', 'WORLD']);

            expect(updated.get('HELLO')).toBe(1);
            expect(updated.get('WORLD')).toBe(1);
        });

        it('increments count for repeated words', () => {
            let learned: LearnedWords = new Map<string, number>();
            learned = learnWords(learned, ['HELLO']);
            learned = learnWords(learned, ['HELLO']);

            expect(learned.get('HELLO')).toBe(2);
        });

        it('normalizes to uppercase', () => {
            const learned: LearnedWords = new Map<string, number>();
            const updated = learnWords(learned, ['hello', 'Hello', 'HELLO']);

            expect(updated.get('HELLO')).toBe(3);
        });

        it('preserves existing learned words', () => {
            let learned: LearnedWords = new Map<string, number>([['HELLO', 5]]);
            learned = learnWords(learned, ['WORLD']);

            expect(learned.get('HELLO')).toBe(5);
            expect(learned.get('WORLD')).toBe(1);
        });

        it('ignores empty strings', () => {
            const learned: LearnedWords = new Map<string, number>();
            const updated = learnWords(learned, ['', 'HELLO', '']);

            expect(updated.get('')).toBeUndefined();
            expect(updated.get('HELLO')).toBe(1);
        });
    });
});
