import { Delete, Flame, Space, Volume2 } from 'lucide-react';

import type { SignType } from '../core/board';
import { BellArt } from './art/BellArt';

interface SignFaceProps {
    readonly sign: SignType;
    readonly whispers: readonly string[];
}

/** What one sign looks like on the board. A whisper is only a flame until its cluster opens. */
export function SignFace({ sign, whispers }: SignFaceProps) {
    switch (sign.kind) {
        case 'letter':
            return <span className="sign-letter">{sign.value}</span>;
        case 'yes':
            return <span className="sign-word">Yes</span>;
        case 'no':
            return <span className="sign-word">No</span>;
        case 'space':
            return (
                <span className="sign-tool">
                    <Space />
                    <span className="sign-label">Space</span>
                </span>
            );
        case 'delete':
            return (
                <span className="sign-tool">
                    <Delete />
                    <span className="sign-label">Delete</span>
                </span>
            );
        case 'speak':
            return (
                <span className="sign-tool">
                    <Volume2 />
                    <span className="sign-label">Speak</span>
                </span>
            );
        case 'bell':
            return (
                <span className="sign-tool">
                    <BellArt />
                    <span className="sign-label">Call</span>
                </span>
            );
        case 'whisper': {
            const word = whispers[sign.index];

            return word === undefined ? (
                <span className="sign-tool sign-empty">
                    <Flame />
                </span>
            ) : (
                <span className="sign-tool">
                    <Flame className="sign-flame" />
                    <span className="sign-whisper" style={{ '--letters': word.length }}>
                        {word}
                    </span>
                </span>
            );
        }
    }
}
