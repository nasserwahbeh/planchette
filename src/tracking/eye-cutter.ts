import { EYE_HEIGHT, EYE_WIDTH } from '../core/eye-appearance';
import type { EyePicture } from '../core/eye-appearance';
import type { EyeSquare } from './read-eyes';

const CHANNELS = 4;

/** Cuts small level pictures of the eyes out of the camera picture. Only the current pair exists. */
export class EyeCutter {
    readonly #context: CanvasRenderingContext2D;

    constructor() {
        const canvas = document.createElement('canvas');
        canvas.width = EYE_WIDTH;
        canvas.height = EYE_HEIGHT;

        const context = canvas.getContext('2d', { willReadFrequently: true });

        if (!context) {
            throw new Error('This browser cannot read pictures from a canvas.');
        }

        context.imageSmoothingQuality = 'high';
        this.#context = context;
    }

    /**
     * Returns the red part of the picture only. Coatings on glasses reflect a screen in blue and
     * green, and the warm light of a lamp is strongest in red.
     */
    cut(video: HTMLVideoElement, { x, y, size, tilt }: EyeSquare): EyePicture {
        const scale = EYE_WIDTH / size;

        this.#context.setTransform(1, 0, 0, 1, EYE_WIDTH / 2, EYE_HEIGHT / 2);
        this.#context.rotate(-tilt);
        this.#context.scale(scale, scale);
        this.#context.drawImage(video, -x, -y);

        const { data } = this.#context.getImageData(0, 0, EYE_WIDTH, EYE_HEIGHT);

        return Uint8Array.from(
            { length: EYE_WIDTH * EYE_HEIGHT },
            (_, pixel) => data[pixel * CHANNELS] ?? 0,
        );
    }
}
