import type { EyeReading } from '../tracking/eye-features';

/** Receives every camera frame. Null means no face was found. */
export type EyeListener = (reading: EyeReading | null, now: number) => void;

/** Passes each reading from the camera to whichever screen is listening. */
export class EyeFeed {
    readonly #listeners = new Set<EyeListener>();

    readonly publish: EyeListener = (reading, now) => {
        this.#listeners.forEach((listener) => {
            listener(reading, now);
        });
    };

    subscribe(listener: EyeListener): () => void {
        this.#listeners.add(listener);

        return () => {
            this.#listeners.delete(listener);
        };
    }
}
