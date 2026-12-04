import * as Dialog from '@radix-ui/react-dialog';
import * as Slider from '@radix-ui/react-slider';
import * as Switch from '@radix-ui/react-switch';
import { Eye, EyeClosed, MousePointer2, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useId, useSyncExternalStore } from 'react';

import { getPrivateVoices, speak, subscribeToVoices } from '../audio/speech';
import type { InputMode, Settings } from '../settings/settings';
import { CLOSURE_RANGE, DWELL_RANGE, SCAN_RANGE, SPEECH_RATE_RANGE } from '../settings/settings';
import type { Range } from '../settings/settings';

const VOICE_SAMPLE = 'I am here';

const MODES: readonly {
    readonly mode: InputMode;
    readonly label: string;
    readonly Icon: LucideIcon;
}[] = [
    { mode: 'gaze', label: 'Eyes', Icon: Eye },
    { mode: 'blink', label: 'Blink', Icon: EyeClosed },
    { mode: 'pointer', label: 'Pointer', Icon: MousePointer2 },
];

interface SettingsSheetProps {
    readonly isOpen: boolean;
    readonly settings: Settings;
    readonly onOpenChange: (isOpen: boolean) => void;
    readonly onChange: (changes: Partial<Settings>) => void;
    readonly onChooseMode: (mode: InputMode) => void;
    readonly onTeachAgain: () => void;
    readonly onForgetWords: () => void;
}

interface SettingSliderProps {
    readonly label: string;
    readonly value: number;
    readonly range: Range;
    readonly format: (value: number) => string;
    readonly onChange: (value: number) => void;
}

interface SettingSwitchProps {
    readonly label: string;
    readonly checked: boolean;
    readonly onChange: (checked: boolean) => void;
}

const formatSeconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(1)} s`;

const formatRate = (rate: number) => `${Math.round(rate * 100)}%`;

function SettingSlider({ label, value, range, format, onChange }: SettingSliderProps) {
    return (
        <div>
            <div className="setting-row">
                <span>{label}</span>
                <span className="setting-value">{format(value)}</span>
            </div>
            <Slider.Root
                className="slider"
                value={[value]}
                min={range.min}
                max={range.max}
                step={range.step}
                onValueChange={([next]) => {
                    if (next !== undefined) {
                        onChange(next);
                    }
                }}
            >
                <Slider.Track className="slider-track">
                    <Slider.Range className="slider-range" />
                </Slider.Track>
                <Slider.Thumb
                    className="slider-thumb"
                    aria-label={label}
                    aria-valuetext={format(value)}
                />
            </Slider.Root>
        </div>
    );
}

function SettingSwitch({ label, checked, onChange }: SettingSwitchProps) {
    const labelId = useId();

    return (
        <div className="setting-row">
            <span id={labelId}>{label}</span>
            <Switch.Root
                className="switch"
                checked={checked}
                onCheckedChange={onChange}
                aria-labelledby={labelId}
            >
                <Switch.Thumb className="switch-thumb" />
            </Switch.Root>
        </div>
    );
}

/** Everything a carer can change. */
export function SettingsSheet({
    isOpen,
    settings,
    onOpenChange,
    onChange,
    onChooseMode,
    onTeachAgain,
    onForgetWords,
}: SettingsSheetProps) {
    const voices = useSyncExternalStore(subscribeToVoices, getPrivateVoices);

    return (
        <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="sheet-scrim" />
                <Dialog.Content className="sheet" aria-describedby={undefined}>
                    <div className="sheet-header">
                        <Dialog.Title asChild>
                            <h2>Settings</h2>
                        </Dialog.Title>
                        <Dialog.Close className="button" aria-label="Close settings">
                            <X />
                        </Dialog.Close>
                    </div>

                    <section>
                        <h3>Way of choosing</h3>
                        <div className="choice-row">
                            {MODES.map(({ mode, label, Icon }) => (
                                <button
                                    key={mode}
                                    type="button"
                                    className="button"
                                    aria-pressed={settings.mode === mode}
                                    onClick={() => {
                                        onChooseMode(mode);
                                    }}
                                >
                                    <Icon />
                                    {label}
                                </button>
                            ))}
                        </div>
                        {settings.mode !== 'pointer' ? (
                            <button type="button" className="button" onClick={onTeachAgain}>
                                {settings.mode === 'gaze'
                                    ? 'Teach the board my eyes again'
                                    : 'Teach the board my blink again'}
                            </button>
                        ) : null}
                    </section>

                    <section>
                        <h3>Timing</h3>
                        {settings.mode !== 'blink' ? (
                            <SettingSlider
                                label="Hold a look for"
                                value={settings.dwellDuration}
                                range={DWELL_RANGE}
                                format={formatSeconds}
                                onChange={(value) => {
                                    onChange({ dwellDuration: value });
                                }}
                            />
                        ) : null}
                        {settings.mode === 'blink' ? (
                            <SettingSlider
                                label="Planchette rests for"
                                value={settings.scanStep}
                                range={SCAN_RANGE}
                                format={formatSeconds}
                                onChange={(value) => {
                                    onChange({ scanStep: value });
                                }}
                            />
                        ) : null}
                        {settings.mode !== 'pointer' ? (
                            <SettingSlider
                                label="Keep eyes closed for"
                                value={settings.closureDuration}
                                range={CLOSURE_RANGE}
                                format={formatSeconds}
                                onChange={(value) => {
                                    onChange({ closureDuration: value });
                                }}
                            />
                        ) : null}
                    </section>

                    <section>
                        <h3>Voice</h3>
                        <label>
                            <span className="visually-hidden">Voice</span>
                            <select
                                className="select"
                                value={settings.voiceUri}
                                onChange={(event) => {
                                    onChange({ voiceUri: event.target.value });
                                }}
                            >
                                <option value="">Device default</option>
                                {voices.map((voice) => (
                                    <option key={voice.voiceURI} value={voice.voiceURI}>
                                        {voice.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        <SettingSlider
                            label="Speed"
                            value={settings.speechRate}
                            range={SPEECH_RATE_RANGE}
                            format={formatRate}
                            onChange={(value) => {
                                onChange({ speechRate: value });
                            }}
                        />
                        <button
                            type="button"
                            className="button"
                            onClick={() => {
                                speak(VOICE_SAMPLE, {
                                    voiceUri: settings.voiceUri,
                                    rate: settings.speechRate,
                                });
                            }}
                        >
                            Try the voice
                        </button>
                    </section>

                    <section>
                        <h3>Board</h3>
                        <SettingSwitch
                            label="Board sounds"
                            checked={settings.boardSounds}
                            onChange={(checked) => {
                                onChange({ boardSounds: checked });
                            }}
                        />
                        <SettingSwitch
                            label="Plain lettering"
                            checked={settings.plainLettering}
                            onChange={(checked) => {
                                onChange({ plainLettering: checked });
                            }}
                        />
                        <SettingSwitch
                            label="Daylight board"
                            checked={settings.appearance === 'daylight'}
                            onChange={(checked) => {
                                onChange({ appearance: checked ? 'daylight' : 'candlelight' });
                            }}
                        />
                    </section>

                    <section>
                        <h3>Words</h3>
                        <p className="sheet-note">
                            The board remembers words you use, on this device only.
                        </p>
                        <button type="button" className="button" onClick={onForgetWords}>
                            Forget my words
                        </button>
                    </section>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
