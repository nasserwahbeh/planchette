import { useId } from 'react';
import type { Ref } from 'react';

const VIEW_BOX = '-160 -160 320 360';

const HEART =
    'M0 186C-18 152-58 112-92 64C-120 24-141-12-141-50C-141-104-106-138-64-138C-34-138-10-126 0-108C10-126 34-138 64-138C106-138 141-104 141-50C141-12 120 24 92 64C58 112 18 152 0 186Z';

const CRACKS =
    'M-139-66q16 5 22 15t17 12M-117-51q2 12-7 22M-96-132q2 14-5 23t-1 20M-101-109q-10 3-16-3M-110 34q12-3 18-13M-77 80q8-8 6-19M104-131q-7 11-4 21t-7 19M100-110q10 5 18 2M140-38q-17-1-23 8t-15 8M117-30q2 12 10 17M96 58q-10-5-11-15M47 122q-7-9-3-19M-31 144q8-10 4-22M-27 122q-7-3-9-9';

const PINS = [
    { x: 0, y: -116 },
    { x: 0, y: 154 },
];

const LENS_RADIUS = 86;
const RIM_RADIUS = 91;
const FUSE_RADIUS = 101;

interface PlanchetteArtProps {
    /** The ring that burns down while a look is held. Its dash offset goes from 1 to 0. */
    readonly fuseRef?: Ref<SVGCircleElement>;
}

/**
 * The planchette. The lens is a real hole, centred on the origin, so the signs show through it.
 * The fuse is drawn apart from the bone, which would otherwise be painted again on every frame.
 */
export function PlanchetteArt({ fuseRef }: PlanchetteArtProps) {
    const id = useId();

    return (
        <>
            <svg className="planchette-art" viewBox={VIEW_BOX} aria-hidden="true">
                <defs>
                    <mask id={`${id}-lens`}>
                        <path d={HEART} fill="white" />
                        <circle r={LENS_RADIUS} fill="black" />
                    </mask>
                    <linearGradient id={`${id}-bone`} x1="0.1" y1="0" x2="0.4" y2="1">
                        <stop offset="0" className="bone-light" />
                        <stop offset="0.5" className="bone-middle" />
                        <stop offset="1" className="bone-dark" />
                    </linearGradient>
                    <linearGradient id={`${id}-brass`} x1="0" y1="0" x2="0.4" y2="1">
                        <stop offset="0" className="brass-light" />
                        <stop offset="0.5" className="brass-middle" />
                        <stop offset="1" className="brass-dark" />
                    </linearGradient>
                    <radialGradient id={`${id}-glass`}>
                        <stop offset="0.62" className="glass-clear" />
                        <stop offset="1" className="glass-edge" />
                    </radialGradient>
                    <filter id={`${id}-edge`} x="-5%" y="-5%" width="110%" height="110%">
                        <feGaussianBlur stdDeviation="5" />
                    </filter>
                    <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
                        <feTurbulence
                            type="fractalNoise"
                            baseFrequency="0.035 0.02"
                            numOctaves="4"
                            seed="4"
                        />
                        <feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.24  0 0 0 0 0.08  0 0 0 1.7 -0.72" />
                    </filter>
                </defs>

                <g mask={`url(#${id}-lens)`}>
                    <path d={HEART} fill={`url(#${id}-bone)`} />
                    <rect x="-150" y="-150" width="300" height="345" filter={`url(#${id}-grain)`} />
                    <path d={HEART} className="bone-edge" filter={`url(#${id}-edge)`} />
                    <path d={CRACKS} className="bone-cracks" />
                </g>

                <circle r={LENS_RADIUS} fill={`url(#${id}-glass)`} />
                <circle r={FUSE_RADIUS} className="fuse-groove" />
                <circle r={RIM_RADIUS} className="brass-rim" stroke={`url(#${id}-brass)`} />
                <circle r={LENS_RADIUS} className="lens-edge" />

                {PINS.map((pin) => (
                    <circle key={pin.y} cx={pin.x} cy={pin.y} r={4.5} fill={`url(#${id}-brass)`} />
                ))}
            </svg>

            {fuseRef ? (
                <svg className="planchette-art" viewBox={VIEW_BOX} aria-hidden="true">
                    <circle
                        ref={fuseRef}
                        r={FUSE_RADIUS}
                        className="fuse"
                        pathLength={1}
                        transform="rotate(-90)"
                    />
                </svg>
            ) : null}
        </>
    );
}
