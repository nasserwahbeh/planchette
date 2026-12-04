import { readFileSync } from 'node:fs';

import { getZoneAt } from '../src/core/board';
import type { ZoneId } from '../src/core/board';
import { applyCalibration, fitCalibration } from '../src/core/calibration';
import type { CalibrationSample, FeatureBlock } from '../src/core/calibration';
import {
    describeEye,
    EYE_DESCRIPTION,
    EYE_HEIGHT,
    EYE_WIDTH,
    imagineReflection,
} from '../src/core/eye-appearance';

/**
 * Runs the shipped gaze code on real webcam footage: MPIIFaceGaze, 15 people at their own laptops.
 * The footage is for research only, so it is not in this repository. See docs/gaze.md.
 */
const [folder = '.', condition = 'clean', looksArgument = '60', copiesArgument = '2'] =
    process.argv.slice(2);
const LOOKS = Number(looksArgument);
const COPIES = Number(copiesArgument);
const HEAD_LENGTH = 16;
const ROUNDS = 3;
const BORDER = 0.06;
const PIXELS = EYE_WIDTH * EYE_HEIGHT;

const BLOCKS: readonly FeatureBlock[] = [
    { length: EYE_DESCRIPTION.edges, weight: 0.5 },
    { length: EYE_DESCRIPTION.thumbnail, weight: 0.5 },
    { length: EYE_DESCRIPTION.edges, weight: 0.5 },
    { length: EYE_DESCRIPTION.thumbnail, weight: 0.5 },
    { length: HEAD_LENGTH, weight: 0.4 },
];

interface Look {
    readonly eyes: readonly [Uint8Array, Uint8Array];
    readonly head: Float32Array;
    readonly x: number;
    readonly y: number;
}

function createRandom(seed: number) {
    let state = seed;

    return () => {
        state = (state * 48271) % 2147483647;

        return state / 2147483647;
    };
}

function join(left: Float32Array, right: Float32Array, head: Float32Array): Float32Array {
    const features = new Float32Array(left.length + right.length + head.length);
    features.set(left);
    features.set(right, left.length);
    features.set(head, left.length + right.length);

    return features;
}

const eyes = new Uint8Array(readFileSync(`${folder}/${condition}.eyes`));
const headBytes = readFileSync(`${folder}/${condition}.head`);
const heads = new Float32Array(new Uint8Array(headBytes).buffer);
const rows = JSON.parse(readFileSync(`${folder}/${condition}.json`, 'utf8')) as [
    string,
    number,
    number,
][];

const sittings = new Map<string, Look[]>();

rows.forEach(([sitting, x, y], index) => {
    const start = index * 2 * PIXELS;
    const look: Look = {
        eyes: [
            eyes.subarray(start, start + PIXELS),
            eyes.subarray(start + PIXELS, start + 2 * PIXELS),
        ],
        head: heads.subarray(index * HEAD_LENGTH, (index + 1) * HEAD_LENGTH),
        x: Math.min(Math.max(x, 0), 1),
        y: Math.min(Math.max(y, 0), 1),
    };
    sittings.set(sitting, [...(sittings.get(sitting) ?? []), look]);
});

const isClear = ({ x, y }: Look) =>
    [Math.abs(x - 1 / 3), Math.abs(x - 2 / 3), Math.abs(y - 0.36), Math.abs(y - 0.64)].every(
        (distance) => distance > BORDER,
    );

const shares: number[] = [];
const falseChoices: number[] = [];
let fitMilliseconds = 0;
let fits = 0;

for (const looks of sittings.values()) {
    if (looks.length < LOOKS + 30) {
        continue;
    }

    const random = createRandom(7 + shares.length);
    const shuffled = looks
        .map((look) => ({ look, order: random() }))
        .sort((a, b) => a.order - b.order)
        .map(({ look }) => look);

    const samples = shuffled.slice(0, LOOKS).flatMap((look, index): CalibrationSample[] => {
        const describe = (eyePictures: readonly [ArrayLike<number>, ArrayLike<number>]) => ({
            features: join(describeEye(eyePictures[0]), describeEye(eyePictures[1]), look.head),
            target: 'middle' as const,
            point: { x: look.x, y: look.y },
            visit: index % ROUNDS,
        });

        return [
            describe(look.eyes),
            ...Array.from({ length: COPIES }, () =>
                describe([
                    imagineReflection(look.eyes[0], random),
                    imagineReflection(look.eyes[1], random),
                ]),
            ),
        ];
    });

    const started = performance.now();
    const model = fitCalibration(samples, BLOCKS);
    fitMilliseconds += performance.now() - started;
    fits += 1;

    if (!model) {
        throw new Error('The model could not be fitted.');
    }

    const results = shuffled
        .slice(LOOKS)
        .filter(isClear)
        .map((look) => {
            const features = join(describeEye(look.eyes[0]), describeEye(look.eyes[1]), look.head);
            const found: ZoneId | null = getZoneAt(applyCalibration(model, features, BLOCKS));
            const wanted = getZoneAt(look);

            return { isRight: found === wanted, isFalse: found !== null && found !== wanted };
        });

    shares.push(results.filter((result) => result.isRight).length / results.length);
    falseChoices.push(results.filter((result) => result.isFalse).length / results.length);
}

const sorted = [...shares].sort((a, b) => a - b);
const average = (values: readonly number[]) =>
    values.reduce((total, value) => total + value, 0) / values.length;
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

console.log(
    `${condition}, ${LOOKS} looks, ${COPIES} copies: ${percent(average(shares))} right, ${percent(average(falseChoices))} wrong area, worst tenth ${percent(sorted[Math.floor(sorted.length / 10)] ?? 0)}, ${shares.length} sittings, fit ${(fitMilliseconds / fits).toFixed(0)} ms`,
);
