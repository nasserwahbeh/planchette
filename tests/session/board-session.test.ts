import { describe, expect, it } from 'vitest';

import type { BoardSound } from '../../src/audio/sounds';
import type { CalibrationTarget } from '../../src/core/calibration';
import { BoardSession } from '../../src/session/board-session';
import { CalibrationRun } from '../../src/session/calibration-run';
import { LidRun } from '../../src/session/lid-run';
import { DEFAULT_SETTINGS } from '../../src/settings/settings';
import type { InputMode, Settings } from '../../src/settings/settings';
import type { EyeReading } from '../../src/tracking/eye-reading';
import { DIM_ROOM, FRAME_MS, GLASSES, GOOD_ROOM, SimulatedEyes } from './simulated-eyes';

const MAX_LESSON_FRAMES = 5000;

function calibrate(eyes: SimulatedEyes) {
    const run = new CalibrationRun(eyes.random);

    for (let frame = 0; !run.isFinished && frame < MAX_LESSON_FRAMES; frame += 1) {
        run.observe(eyes.lookAt(run.getProgress().point), frame * FRAME_MS);
    }

    const outcome = run.finish();

    if (!outcome) {
        throw new Error('Nothing was learned.');
    }

    return outcome;
}

function teachLids(eyes: SimulatedEyes) {
    const run = new LidRun(eyes.random);
    const places: readonly CalibrationTarget[] = [0, 1, 2, 'middle', 5, 4, 3];

    for (let frame = 0; !run.isFinished && frame < MAX_LESSON_FRAMES; frame += 1) {
        const place = places[Math.floor(frame / 12) % places.length] ?? 'middle';
        run.observe(run.step === 'shut' ? eyes.shut() : eyes.lookAt(place), frame * FRAME_MS);
    }

    const outcome = run.finish();

    if (!outcome) {
        throw new Error('Nothing was learned.');
    }

    return outcome;
}

class Conversation {
    readonly spoken: string[] = [];
    readonly sounds: BoardSound[] = [];
    readonly session: BoardSession;
    rings = 0;
    now = 0;

    constructor(mode: InputMode, changes: Partial<Settings> = {}) {
        this.session = new BoardSession(
            {
                say: (text) => {
                    this.spoken.push(text);
                },
                ringBell: () => {
                    this.rings += 1;
                },
                playSound: (sound) => {
                    this.sounds.push(sound);
                },
                saveWords: () => undefined,
            },
            { ...DEFAULT_SETTINGS, mode, ...changes },
            new Map(),
            0,
        );
    }

    get message(): string {
        return this.session.getSnapshot().message;
    }

    play(milliseconds: number, read: () => EyeReading | null): void {
        const end = this.now + milliseconds;

        while (this.now < end) {
            this.now += FRAME_MS;
            this.session.observeFace(read(), this.now);
            this.session.tick(this.now);
        }
    }

    /** A look, then a glance back to the middle, as people do with a real letter board. */
    look(eyes: SimulatedEyes, targets: readonly CalibrationTarget[]): void {
        targets.forEach((target) => {
            this.play(1900, () => eyes.lookAt(target));
            this.play(900, () => eyes.lookAt('middle'));
        });
    }
}

describe.each([
    ['a good room', GOOD_ROOM, 0.95],
    ['a dim room', DIM_ROOM, 0.85],
    ['glasses that reflect the screen', GLASSES, 0.75],
] as const)('gaze in %s', (_, conditions, leastAccuracy) => {
    const eyes = new SimulatedEyes(11, conditions);
    const { model, check } = calibrate(eyes);

    it('is read correctly on looks it has not learned from', () => {
        expect(check.accuracy).toBeGreaterThan(leastAccuracy);
    });

    it('spells HI, says it and starts again', () => {
        const conversation = new Conversation('gaze');
        conversation.session.setGazeModel(model);
        conversation.play(500, () => eyes.lookAt('middle'));

        conversation.look(eyes, [1, 1, 1, 2]);
        expect(conversation.message).toBe('HI');

        conversation.look(eyes, [5, 5]);
        expect(conversation.spoken).toEqual(['HI']);
        expect(conversation.message).toBe('');
    });
});

describe('gaze', () => {
    const eyes = new SimulatedEyes(21);
    const { model } = calibrate(eyes);
    const lids = teachLids(eyes).model;

    const startTalking = () => {
        const conversation = new Conversation('gaze');
        conversation.session.setGazeModel(model);
        conversation.session.setLidModel(lids);
        conversation.play(500, () => eyes.lookAt('middle'));

        return conversation;
    };

    it('never chooses twice from one long stare', () => {
        const conversation = startTalking();

        conversation.play(20_000, () => eyes.lookAt(0));
        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-sign');
        expect(conversation.message).toBe('');
    });

    it('chooses nothing while looking at the middle or while the face is gone', () => {
        const conversation = startTalking();

        conversation.play(10_000, () => eyes.lookAt('middle'));
        conversation.play(700, () => eyes.lookAt(2));
        conversation.play(10_000, () => null);

        expect(conversation.session.getSnapshot().isFaceSeen).toBe(false);
        expect(conversation.sounds).toEqual([]);
    });

    it('survives ordinary blinks in the middle of a look', () => {
        const conversation = startTalking();

        conversation.play(500, () => eyes.lookAt(3));
        conversation.play(180, () => eyes.shut());
        conversation.play(1200, () => eyes.lookAt(3));

        expect(conversation.sounds).toEqual(['open']);
    });

    it('finishes a look although the camera keeps missing frames', () => {
        const conversation = startTalking();
        let frame = 0;

        conversation.play(2600, () => {
            frame += 1;

            return frame % 4 === 0 ? null : eyes.lookAt(3);
        });

        expect(conversation.sounds).toEqual(['open']);
    });

    it('goes back after a long closure, with a sound to say when', () => {
        const conversation = startTalking();

        conversation.look(eyes, [0]);
        conversation.play(1300, () => eyes.shut());
        conversation.play(200, () => eyes.lookAt('middle'));

        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-cluster');
        expect(conversation.sounds).toEqual(['open', 'closure', 'back']);
    });

    it('rings the bell without touching the message', () => {
        const conversation = startTalking();

        conversation.look(eyes, [0, 2, 5, 4]);

        expect(conversation.rings).toBe(1);
        expect(conversation.message).toBe('C');
    });

    it('learns more from another round', () => {
        const first = calibrate(eyes);
        const run = new CalibrationRun(eyes.random, first.samples);

        for (let frame = 0; !run.isFinished && frame < MAX_LESSON_FRAMES; frame += 1) {
            run.observe(eyes.lookAt(run.getProgress().point), frame * FRAME_MS);
        }

        const second = run.finish();
        expect(second?.samples.length).toBeGreaterThan(first.samples.length);
        expect(new Set(second?.samples.map((sample) => sample.visit)).size).toBe(5);
    });
});

describe.each([
    ['a good room', GOOD_ROOM],
    ['a dim room', DIM_ROOM],
    ['glasses that reflect the screen', GLASSES],
    ['lids that droop', { ...GOOD_ROOM, droop: 0.35 }],
] as const)('a taught blink with %s', (_, conditions) => {
    const eyes = new SimulatedEyes(5, conditions);
    const { model, shutShare, openShare } = teachLids(eyes);

    const start = (changes: Partial<Settings> = {}) => {
        const conversation = new Conversation('blink', changes);
        conversation.session.setLidModel(model);

        return conversation;
    };

    it('is recognised from the first closure to the second', () => {
        expect(shutShare).toBeGreaterThan(0.9);
        expect(openShare).toBeGreaterThan(0.9);
    });

    it('chooses where the planchette was when the eyes closed', () => {
        const conversation = start();

        conversation.play(1400 * 2 + 700, () => eyes.lookAt('middle'));
        expect(conversation.session.getAim().zone).toBe(2);

        conversation.play(700, () => eyes.shut());
        expect(conversation.session.getSnapshot().areEyesShut).toBe(true);
        conversation.play(100, () => eyes.lookAt('middle'));

        const { stage } = conversation.session.getSnapshot().speller;
        expect(stage.kind === 'choosing-sign' && stage.cluster.signs[0]).toEqual({
            kind: 'letter',
            value: 'M',
        });
    });

    it('ignores ordinary blinks and sleep', () => {
        const conversation = start();

        conversation.play(500, () => eyes.lookAt('middle'));
        conversation.play(200, () => eyes.shut());
        conversation.play(300, () => eyes.lookAt('middle'));
        conversation.play(9000, () => eyes.shut());
        conversation.play(100, () => eyes.lookAt('middle'));

        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-cluster');
    });

    it('takes as long as the person set it to', () => {
        const conversation = start({ closureDuration: 1000 });

        conversation.play(500, () => eyes.lookAt('middle'));
        conversation.play(700, () => eyes.shut());
        conversation.play(200, () => eyes.lookAt('middle'));
        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-cluster');

        conversation.play(1300, () => eyes.shut());
        conversation.play(200, () => eyes.lookAt('middle'));
        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-sign');
    });
});

describe('blinking', () => {
    const eyes = new SimulatedEyes(5);

    it('works without a lesson, even after a bad eye calibration', () => {
        const conversation = new Conversation('blink');
        conversation.session.setGazeModel(calibrate(new SimulatedEyes(9, GLASSES)).model);

        conversation.play(700, () => eyes.lookAt('middle'));
        conversation.play(700, () => eyes.shut());
        conversation.play(200, () => eyes.lookAt('middle'));

        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-sign');
    });

    it('explains itself to someone who keeps blinking too quickly', () => {
        const conversation = new Conversation('blink');

        conversation.play(500, () => eyes.lookAt('middle'));
        expect(conversation.session.getSnapshot().isBlinkingTooFast).toBe(false);

        for (let blink = 0; blink < 4; blink += 1) {
            conversation.play(170, () => eyes.shut());
            conversation.play(350, () => eyes.lookAt('middle'));
        }

        expect(conversation.session.getSnapshot().isBlinkingTooFast).toBe(true);

        conversation.play(700, () => eyes.shut());
        conversation.play(200, () => eyes.lookAt('middle'));
        expect(conversation.session.getSnapshot().isBlinkingTooFast).toBe(false);
    });

    it('waits while the face is lost', () => {
        const conversation = new Conversation('blink');

        conversation.play(500, () => eyes.lookAt('middle'));
        const { zone } = conversation.session.getAim();
        conversation.play(10_000, () => null);

        expect(conversation.session.getAim().zone).toBe(zone);
    });
});

describe('a tab that was hidden', () => {
    it('does not count the time away as a look', () => {
        const conversation = new Conversation('pointer');

        conversation.session.pointAt(0);
        conversation.session.tick(16);
        conversation.session.tick(60_000);
        conversation.session.tick(60_016);

        expect(conversation.sounds).toEqual([]);
    });
});

describe('resting', () => {
    it('chooses nothing, however long someone looks', () => {
        const eyes = new SimulatedEyes(3);
        const conversation = new Conversation('gaze');
        conversation.session.setGazeModel(calibrate(eyes).model);

        conversation.session.setResting(true, 0);
        conversation.look(eyes, [0, 1, 2]);

        expect(conversation.sounds).toEqual([]);
    });
});
