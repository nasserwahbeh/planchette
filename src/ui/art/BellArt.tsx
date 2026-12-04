import { useId } from 'react';

/** The brass hand bell that calls someone. */
export function BellArt() {
    const id = useId();

    return (
        <svg className="bell-art" viewBox="0 0 100 160" aria-hidden="true">
            <defs>
                <linearGradient id={`${id}-brass`}>
                    <stop offset="0" className="brass-dark" />
                    <stop offset="0.35" className="brass-light" />
                    <stop offset="0.65" className="brass-middle" />
                    <stop offset="1" className="brass-dark" />
                </linearGradient>
            </defs>
            <g fill={`url(#${id}-brass)`}>
                <circle cx="50" cy="147" r="9" />
                <circle cx="50" cy="13" r="12" />
                <path d="M44 23h12c-2 9 4 15 4 27 0 11-4 15-4 24H44c0-9-4-13-4-24 0-12 6-18 4-27z" />
                <path d="M38 72h24c2 0 3 5 0 6 13 4 14 14 16 27 2 14 8 22 17 29 4 3 3 8-2 8H7c-5 0-6-5-2-8 9-7 15-15 17-29 2-13 3-23 16-27-3-1-2-6 0-6z" />
            </g>
            <path className="bell-bands" d="M31 85q19 5 38 0M15 127q35 9 70 0" />
        </svg>
    );
}
