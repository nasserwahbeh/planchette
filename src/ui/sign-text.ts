import type { SignType } from '../core/board';

/** What a sign is called by a screen reader. */
export function getSignName(sign: SignType, whispers: readonly string[]): string {
    switch (sign.kind) {
        case 'letter':
            return sign.value;
        case 'space':
            return 'Space';
        case 'yes':
            return 'Yes';
        case 'no':
            return 'No';
        case 'delete':
            return 'Delete';
        case 'whisper':
            return whispers[sign.index] ?? 'No word';
        case 'bell':
            return 'Ring the bell';
        case 'speak':
            return 'Speak';
    }
}
