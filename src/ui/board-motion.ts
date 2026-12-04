import type { Cluster } from '../core/board';
import type { PlanchetteAim } from '../session/board-session';
import {
    getLensSize,
    getPlanchetteAngle,
    getPlanchettePoint,
    getSignPlacement,
    PLACED_SIGNS,
} from './board-layout';
import type { BoardSize, PlacedSign } from './board-layout';
import { Spring } from './spring';
import type { SpringFeel } from './spring';

const MOVE: SpringFeel = { damping: 1, response: 0.4 };
const TURN: SpringFeel = { damping: 0.8, response: 0.4 };
const SPREAD: SpringFeel = { damping: 1, response: 0.38 };
const FADE: SpringFeel = { damping: 1, response: 0.25 };

const RESTING_OPACITY = 0.16;
const MAX_FRAME_SECONDS = 0.05;

/** The elements this moves. Signs are in the order of `PLACED_SIGNS`. */
export interface BoardElements {
    readonly planchette: HTMLElement;
    readonly glow: HTMLElement;
    readonly fuse: SVGCircleElement;
    readonly signs: readonly HTMLElement[];
}

interface SignSprings {
    readonly placed: PlacedSign;
    readonly element: HTMLElement;
    readonly x: Spring;
    readonly y: Spring;
    readonly scale: Spring;
    readonly opacity: Spring;
}

/** Moves the planchette and the signs. Everything can change its mind halfway. */
export class BoardMotion {
    readonly #elements: BoardElements;
    readonly #x = new Spring(0, MOVE);
    readonly #y = new Spring(0, MOVE);
    readonly #angle = new Spring(0, TURN);
    readonly #opacity = new Spring(RESTING_OPACITY, FADE);
    readonly #signs: readonly SignSprings[];
    #size: BoardSize = { width: 0, height: 0 };
    #lastTime: number | null = null;
    #isPlaced = false;

    constructor(elements: BoardElements) {
        this.#elements = elements;
        this.#signs = PLACED_SIGNS.flatMap((placed, index) => {
            const element = elements.signs[index];

            return element
                ? [
                      {
                          placed,
                          element,
                          x: new Spring(0, SPREAD),
                          y: new Spring(0, SPREAD),
                          scale: new Spring(0, SPREAD),
                          opacity: new Spring(0, FADE),
                      },
                  ]
                : [];
        });
    }

    /** A new size is not a movement: everything goes straight to its place. */
    resize(size: BoardSize): void {
        this.#size = size;
        this.#isPlaced = false;
    }

    draw(aim: PlanchetteAim, opened: Cluster | null, isReduced: boolean, now: number): void {
        const seconds =
            this.#lastTime === null
                ? 0
                : Math.min((now - this.#lastTime) / 1000, MAX_FRAME_SECONDS);
        this.#lastTime = now;

        this.#aimPlanchette(aim, opened);

        const springs = [
            this.#x,
            this.#y,
            this.#angle,
            this.#opacity,
            ...this.#signs.flatMap(({ x, y, scale, opacity }) => [x, y, scale, opacity]),
        ];

        springs.forEach((spring) => {
            if (isReduced || !this.#isPlaced) {
                spring.settle();
            } else {
                spring.advance(seconds);
            }
        });

        this.#isPlaced = true;
        this.#write(aim);
    }

    #aimPlanchette(aim: PlanchetteAim, opened: Cluster | null): void {
        const point = getPlanchettePoint(aim.zone, this.#size);
        const angle = getPlanchetteAngle(aim.zone);

        // Turn the short way round.
        const turns = Math.round((this.#angle.value - angle) / 360);

        this.#x.target = point.x;
        this.#y.target = point.y;
        this.#angle.target = angle + turns * 360;
        this.#opacity.target = aim.zone === null ? RESTING_OPACITY : 1;

        this.#signs.forEach((sign) => {
            const placement = getSignPlacement(sign.placed, opened, this.#size);
            const zone = opened === null ? sign.placed.home : sign.placed.place;

            sign.x.target = placement.x;
            sign.y.target = placement.y;
            sign.scale.target = placement.scale;
            sign.opacity.target = placement.opacity;
            sign.element.dataset['lit'] = String(zone === aim.zone);
        });
    }

    #write(aim: PlanchetteAim): void {
        const { planchette, glow, fuse } = this.#elements;
        const position = `translate3d(${this.#x.value}px, ${this.#y.value}px, 0)`;
        const isOnZone = this.#opacity.value > (1 + RESTING_OPACITY) / 2;

        planchette.style.transform = `${position} rotate(${this.#angle.value}deg)`;
        planchette.style.opacity = String(this.#opacity.value);
        glow.style.transform = position;
        glow.style.opacity = String(
            Math.max(0, (this.#opacity.value - RESTING_OPACITY) / (1 - RESTING_OPACITY)),
        );
        fuse.style.strokeDashoffset = String(isOnZone ? 1 - aim.progress : 1);

        const lens = getLensSize(this.#size);

        this.#signs.forEach(({ element, x, y, scale, opacity }) => {
            element.style.transform = `translate3d(${x.value}px, ${y.value}px, 0) translate(-50%, -50%) scale(${scale.value})`;
            element.style.opacity = String(opacity.value);
            element.style.visibility = opacity.value < 0.01 ? 'hidden' : 'visible';
        });

        planchette.style.setProperty('--lens', `${lens}px`);
        glow.style.setProperty('--lens', `${lens}px`);
    }
}
