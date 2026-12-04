const MAX_STEP_SECONDS = 1 / 120;
const REST_DISTANCE = 0.0005;

/** How a spring moves. Damping 1 settles without overshoot; response is how quick it feels, in seconds. */
export interface SpringFeel {
    readonly damping: number;
    readonly response: number;
}

/** Follows a target that may change at any moment, always from where it is and at the speed it has. */
export class Spring {
    #value: number;
    #velocity = 0;
    #target: number;
    readonly #feel: SpringFeel;

    constructor(value: number, feel: SpringFeel) {
        this.#value = value;
        this.#target = value;
        this.#feel = feel;
    }

    get value(): number {
        return this.#value;
    }

    get velocity(): number {
        return this.#velocity;
    }

    set target(target: number) {
        this.#target = target;
    }

    /** Jumps to the target without moving through the space between. */
    settle(): void {
        this.#value = this.#target;
        this.#velocity = 0;
    }

    /** Moves on by this many seconds. Returns false once it is at rest. */
    advance(seconds: number): boolean {
        const stiffness = (2 * Math.PI) / this.#feel.response;
        const steps = Math.max(1, Math.ceil(seconds / MAX_STEP_SECONDS));
        const step = seconds / steps;

        for (let index = 0; index < steps; index += 1) {
            const pull = stiffness * stiffness * (this.#target - this.#value);
            const drag = 2 * this.#feel.damping * stiffness * this.#velocity;

            this.#velocity += (pull - drag) * step;
            this.#value += this.#velocity * step;
        }

        if (
            Math.abs(this.#target - this.#value) < REST_DISTANCE &&
            Math.abs(this.#velocity) < REST_DISTANCE
        ) {
            this.settle();

            return false;
        }

        return true;
    }
}
