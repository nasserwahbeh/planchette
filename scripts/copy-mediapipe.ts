import { cpSync, mkdirSync } from 'node:fs';

const SOURCE = 'node_modules/@mediapipe/tasks-vision/wasm';
const DESTINATION = 'public/mediapipe/wasm';
const FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

mkdirSync(DESTINATION, { recursive: true });

FILES.forEach((file) => {
    cpSync(`${SOURCE}/${file}`, `${DESTINATION}/${file}`);
});
