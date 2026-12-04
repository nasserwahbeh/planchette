import { describe, expect, it } from 'vitest';

import type { BoardSound } from '../../src/audio/sounds';
import type { CalibrationTarget } from '../../src/core/calibration';
import { BoardSession } from '../../src/session/board-session';
import { CalibrationRun } from '../../src/session/calibration-run';
import type { CalibrationOutcome } from '../../src/session/calibration-run';
import { DEFAULT_SETTINGS } from '../../src/settings/settings';
import type { InputMode } from '../../src/settings/settings';
import type { EyeReading } from '../../src/tracking/eye-features';
import { FRAME_MS, SimulatedEyes } from './simulated-eyes';

const WEBCAM_NOISE = 0.12;
const MAX_CALIBRATION_FRAMES = 5000;

function calibrate(eyes: SimulatedEyes): CalibrationOutcome {
    const run = new CalibrationRun();

    for (let frame = 0; !run.isFinished && frame < MAX_CALIBRATION_FRAMES; frame += 1) {
        run.observe(eyes.lookAt(run.getProgress().target), frame * FRAME_MS);
    }

    expect(run.isFinished).toBe(true);

    return run.finish();
}

class Conversation {
    readonly spoken: string[] = [];
    readonly sounds: BoardSound[] = [];
    readonly session: BoardSession;
    rings = 0;
    now = 0;

    constructor(mode: InputMode) {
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
            { ...DEFAULT_SETTINGS, mode },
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
            this.play(1500, () => eyes.lookAt(target));
            this.play(600, () => eyes.lookAt('middle'));
        });
    }
}

describe('gaze, from simulated webcam readings', () => {
    const eyes = new SimulatedEyes(11, WEBCAM_NOISE);
    const { calibration, check } = calibrate(eyes);

    const startTalking = () => {
        const conversation = new Conversation('gaze');
        conversation.session.setCalibration(calibration);
        conversation.play(500, () => eyes.lookAt('middle'));

        return conversation;
    };

    it('learns noisy eyes well enough to tell the areas apart', () => {
        expect(check?.accuracy).toBeGreaterThan(0.9);
    });

    it('spells HI, says it and starts again', () => {
        const conversation = startTalking();

        conversation.look(eyes, [1, 1, 1, 2]);
        expect(conversation.message).toBe('HI');

        conversation.look(eyes, [5, 5]);
        expect(conversation.spoken).toEqual(['HI']);
        expect(conversation.message).toBe('');
    });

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
        conversation.play(900, () => eyes.lookAt(3));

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
});

describe('blinking, with the planchette moving by itself', () => {
    const eyes = new SimulatedEyes(5, WEBCAM_NOISE);

    it('chooses where the planchette was when the eyes closed', () => {
        const conversation = new Conversation('blink');

        conversation.play(1400 * 2 + 700, () => eyes.lookAt('middle'));
        expect(conversation.session.getAim().zone).toBe(2);

        conversation.play(700, () => eyes.shut());
        conversation.play(100, () => eyes.lookAt('middle'));

        const { stage } = conversation.session.getSnapshot().speller;
        expect(stage.kind === 'choosing-sign' && stage.cluster.signs[0]).toEqual({
            kind: 'letter',
            value: 'M',
        });
    });

    it('ignores ordinary blinks and sleep', () => {
        const conversation = new Conversation('blink');

        conversation.play(500, () => eyes.lookAt('middle'));
        conversation.play(200, () => eyes.shut());
        conversation.play(300, () => eyes.lookAt('middle'));
        conversation.play(9000, () => eyes.shut());
        conversation.play(100, () => eyes.lookAt('middle'));

        expect(conversation.session.getSnapshot().speller.stage.kind).toBe('choosing-cluster');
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
        const eyes = new SimulatedEyes(3, WEBCAM_NOISE);
        const conversation = new Conversation('gaze');
        conversation.session.setCalibration(calibrate(eyes).calibration);

        conversation.session.setResting(true, 0);
        conversation.look(eyes, [0, 1, 2]);

        expect(conversation.sounds).toEqual([]);
    });
});
