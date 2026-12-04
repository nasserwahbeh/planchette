import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
    initialState,
    selectZone,
    messageToString,
    getIncompleteWord,
    getPreviousWord,
    goBack,
    type MessageEntry,
} from '../../src/core/speller';

describe('speller', () => {
    describe('Bell, YES, NO Preserve Message', () => {
        // Validates: Requirement 7.8, 10.3, 11.2
        it('bell, YES, NO never change the message', () => {
            fc.assert(
                fc.property(
                    fc.array(
                        fc.oneof(
                            fc.constant({ kind: 'letter' as const, value: 'A' }),
                            fc.constant({ kind: 'space' as const }),
                        ),
                    ),
                    fc.array(fc.integer({ min: 0, max: 5 })),
                    (entries, actions) => {
                        let state = initialState();
                        for (const entry of entries) {
                            if (entry.kind === 'letter') {
                                state = selectZone(state, 0, []).state;
                                state = selectZone(state, 0, []).state;
                            } else {
                                state = selectZone(state, 4, []).state;
                                state = selectZone(state, 2, []).state;
                            }
                        }

                        const messageBefore = messageToString(state.message);

                        for (const action of actions) {
                            if (action === 0) {
                                state = selectZone(state, 4, []).state;
                                state = selectZone(state, 3, []).state;
                            } else if (action === 1) {
                                state = selectZone(state, 4, []).state;
                                state = selectZone(state, 4, []).state;
                            } else if (action === 2) {
                                state = selectZone(state, 5, []).state;
                                state = selectZone(state, 4, []).state;
                            }
                        }

                        const messageAfter = messageToString(state.message);
                        expect(messageAfter).toBe(messageBefore);
                    },
                ),
            );
        });
    });

    describe('Delete Idempotence on Empty', () => {
        // Validates: Requirement 8.2
        it('delete on empty message does nothing', () => {
            fc.assert(
                fc.property(fc.integer({ min: 1, max: 100 }), (deleteCount) => {
                    let state = initialState();
                    for (let i = 0; i < deleteCount; i++) {
                        state = selectZone(state, 4, []).state;
                        state = selectZone(state, 5, []).state;
                    }
                    expect(state.message.length).toBe(0);
                    expect(state.stage.kind).toBe('choosing-cluster');
                }),
            );
        });
    });

    describe('Delete Inverse', () => {
        // Validates: Requirement 8.1, 8.3
        it('adding then deleting restores original message', () => {
            fc.assert(
                fc.property(
                    fc.array(
                        fc.oneof(
                            fc.constant({ kind: 'letter' as const, value: 'A' }),
                            fc.constant({ kind: 'space' as const }),
                        ),
                        { maxLength: 10 },
                    ),
                    (entries) => {
                        let state = initialState();
                        for (const entry of entries) {
                            if (entry.kind === 'letter') {
                                state = selectZone(state, 0, []).state;
                                state = selectZone(state, 0, []).state;
                            } else {
                                state = selectZone(state, 4, []).state;
                                state = selectZone(state, 2, []).state;
                            }
                        }

                        const originalMessage = [...state.message];

                        state = selectZone(state, 0, []).state;
                        state = selectZone(state, 1, []).state;

                        state = selectZone(state, 4, []).state;
                        state = selectZone(state, 5, []).state;

                        expect(state.message).toEqual(originalMessage);
                    },
                ),
            );
        });
    });

    describe('Whisper Completion', () => {
        // Validates: Requirement 7.4
        it('whisper completes partial word and adds space', () => {
            let state = initialState();

            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            state = selectZone(state, 0, []).state;
            state = selectZone(state, 1, []).state;

            expect(getIncompleteWord(state.message)).toBe('AB');

            state = selectZone(state, 5, ['ABOUT', 'ABOVE', 'ABLE', 'ABSENCE']).state;
            state = selectZone(state, 2, ['ABOUT', 'ABOVE', 'ABLE', 'ABSENCE']).state;

            const text = messageToString(state.message);
            expect(text).toBe('ABLE ');
        });
    });

    describe('Message String Consistency', () => {
        // Validates: Requirement 7.1, 7.2, 7.4
        it('message to string preserves text content', () => {
            fc.assert(
                fc.property(
                    fc.array(fc.oneof(fc.constantFrom('A', 'B', 'C'), fc.constant(' ')), {
                        maxLength: 20,
                    }),
                    (chars) => {
                        const entries: MessageEntry[] = [];
                        for (const char of chars) {
                            if (char === ' ') {
                                entries.push({ kind: 'space' });
                            } else {
                                entries.push({ kind: 'letter', value: char });
                            }
                        }

                        const result = messageToString(entries);

                        for (let i = 0; i < chars.length; i++) {
                            expect(result[i]).toBe(chars[i]);
                        }
                    },
                ),
            );
        });
    });

    describe('review: YES NO bell delete on empty return to cluster', () => {
        it('YES from choosing-sign returns to choosing-cluster', () => {
            let state = initialState();
            state = selectZone(state, 4, []).state;
            expect(state.stage.kind).toBe('choosing-sign');

            const result = selectZone(state, 3, []);
            expect(result.state.stage.kind).toBe('choosing-cluster');
            expect(result.effects.length).toBe(1);
            expect(result.effects[0]).toEqual({ kind: 'say', text: 'YES' });
        });

        it('NO from choosing-sign returns to choosing-cluster', () => {
            let state = initialState();
            state = selectZone(state, 4, []).state;
            expect(state.stage.kind).toBe('choosing-sign');

            const result = selectZone(state, 4, []);
            expect(result.state.stage.kind).toBe('choosing-cluster');
            expect(result.effects.length).toBe(1);
            expect(result.effects[0]).toEqual({ kind: 'say', text: 'NO' });
        });

        it('bell from choosing-sign returns to choosing-cluster', () => {
            let state = initialState();
            state = selectZone(state, 5, []).state;
            expect(state.stage.kind).toBe('choosing-sign');

            const result = selectZone(state, 4, []);
            expect(result.state.stage.kind).toBe('choosing-cluster');
            expect(result.effects.length).toBe(1);
            expect(result.effects[0]).toEqual({ kind: 'ring-bell' });
        });

        it('delete on empty from choosing-sign returns to choosing-cluster', () => {
            let state = initialState();
            state = selectZone(state, 4, []).state;
            expect(state.stage.kind).toBe('choosing-sign');

            const result = selectZone(state, 5, []);
            expect(result.state.stage.kind).toBe('choosing-cluster');
            expect(result.state.message.length).toBe(0);
        });
    });

    describe('review: speak', () => {
        it('speak says the message and starts new', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            const result = selectZone(state, 5, []).state;
            const speakResult = selectZone(result, 5, []);

            expect(speakResult.effects.length).toBe(1);
            expect(speakResult.effects[0]).toEqual({ kind: 'say', text: 'A' });
            expect(speakResult.state.message.length).toBe(0);
        });

        it('speak trims the message', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;

            const result = selectZone(state, 5, []).state;
            const speakResult = selectZone(result, 5, []);

            expect(speakResult.effects[0]).toEqual({ kind: 'say', text: 'A' });
        });

        it('speak on empty says nothing', () => {
            let state = initialState();
            state = selectZone(state, 5, []).state;
            const result = selectZone(state, 5, []);

            expect(result.effects.length).toBe(0);
            expect(result.state.message.length).toBe(0);
        });

        it('speak on all spaces says nothing', () => {
            let state = initialState();
            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;
            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;

            state = selectZone(state, 5, []).state;
            const result = selectZone(state, 5, []);

            expect(result.effects.length).toBe(0);
        });
    });

    describe('review: whisper trailing space', () => {
        it('whisper adds word entry without separate space', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            state = selectZone(state, 5, ['ABOUT']).state;
            state = selectZone(state, 0, ['ABOUT']).state;

            expect(state.message.length).toBe(1);
            expect(state.message[0]).toEqual({
                kind: 'word',
                value: 'ABOUT',
                replaced: [{ kind: 'letter', value: 'A' }],
            });

            const text = messageToString(state.message);
            expect(text).toBe('ABOUT ');
        });

        it('delete on whisper restores replaced letters', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 1, []).state;

            state = selectZone(state, 5, ['ABOUT']).state;
            state = selectZone(state, 0, ['ABOUT']).state;

            expect(messageToString(state.message)).toBe('ABOUT ');

            state = selectZone(state, 4, []).state;
            state = selectZone(state, 5, []).state;

            expect(messageToString(state.message)).toBe('AB');
        });

        it('space after word entry does nothing', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            state = selectZone(state, 5, ['ABOUT']).state;
            state = selectZone(state, 0, ['ABOUT']).state;

            expect(messageToString(state.message)).toBe('ABOUT ');

            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;

            expect(messageToString(state.message)).toBe('ABOUT ');
        });
    });

    describe('review: getPreviousWord', () => {
        it('returns last word finished by space', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;

            expect(getPreviousWord(state.message)).toBe('A');
        });

        it('returns last word finished by being a whisper', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            state = selectZone(state, 5, ['ABOUT']).state;
            state = selectZone(state, 0, ['ABOUT']).state;

            expect(getPreviousWord(state.message)).toBe('ABOUT');
        });

        it('returns null at the start', () => {
            const state = initialState();
            expect(getPreviousWord(state.message)).toBe(null);
        });
    });

    describe('message building', () => {
        it('starts with empty message', () => {
            const state = initialState();
            expect(state.message.length).toBe(0);
            expect(state.stage.kind).toBe('choosing-cluster');
        });

        it('builds message with letters', () => {
            let state = initialState();

            state = selectZone(state, 0, []).state;
            expect(state.stage.kind).toBe('choosing-sign');

            state = selectZone(state, 0, []).state;
            expect(state.stage.kind).toBe('choosing-cluster');
            expect(state.message.length).toBe(1);
            expect(state.message[0]).toEqual({ kind: 'letter', value: 'A' });
        });

        it('handles space', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;

            expect(state.message.length).toBe(2);
            expect(state.message[0]).toEqual({ kind: 'letter', value: 'A' });
            expect(state.message[1]).toEqual({ kind: 'space' });
        });

        it('handles delete', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;

            expect(state.message.length).toBe(1);

            state = selectZone(state, 4, []).state;
            state = selectZone(state, 5, []).state;

            expect(state.message.length).toBe(0);
        });

        it('goBack returns to choosing cluster', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            expect(state.stage.kind).toBe('choosing-sign');

            state = goBack(state);
            expect(state.stage.kind).toBe('choosing-cluster');
            expect(state.message.length).toBe(0);
        });
    });

    describe('word tracking', () => {
        it('gets incomplete word', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 1, []).state;

            expect(getIncompleteWord(state.message)).toBe('AB');
        });

        it('gets previous word', () => {
            let state = initialState();
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 0, []).state;
            state = selectZone(state, 4, []).state;
            state = selectZone(state, 2, []).state;

            expect(getPreviousWord(state.message)).toBe('A');

            state = selectZone(state, 0, []).state;
            state = selectZone(state, 1, []).state;

            expect(getPreviousWord(state.message)).toBe('A');
        });
    });
});
