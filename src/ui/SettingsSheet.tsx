import type { InputMode, Settings } from '../settings/settings';

interface SettingsSheetProps {
    readonly isOpen: boolean;
    readonly settings: Settings;
    readonly onOpenChange: (isOpen: boolean) => void;
    readonly onChange: (changes: Partial<Settings>) => void;
    readonly onChooseMode: (mode: InputMode) => void;
    readonly onRecalibrate: () => void;
    readonly onForgetWords: () => void;
}

/** Everything a carer can change. */
export function SettingsSheet({ isOpen }: SettingsSheetProps) {
    return isOpen ? <p>Settings</p> : null;
}
