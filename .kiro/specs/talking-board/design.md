# Design Document

## Overview

Planchette is a gaze-controlled communication application that enables users to spell messages through a two-look selection system. The application uses MediaPipe Face Landmarker for eye tracking and supports multiple input modes: gaze dwell, blink scanning, pointer, and keyboard. The design follows a pure functional core architecture where all core logic is side-effect-free and fully testable with property-based tests.

## Architecture

Planchette follows a pure functional core with imperative shell architecture. The core logic in `src/core/` contains no side effects, timers, or DOM dependencies, making it fully testable with property-based tests. The React interface layer manages time, MediaPipe integration, camera access, and rendering.

### Layer Separation

**Core Layer (`src/core/`):**
- Pure TypeScript functions and data structures
- Time is always passed as a parameter (milliseconds since epoch)
- No DOM, React, timers, or side effects
- Testable with Vitest and fast-check

**Interface Layer (`src/`):**
- React components for rendering
- MediaPipe Face Landmarker integration
- Camera and permissions management
- Speech synthesis and audio playback
- Local storage for settings and calibration

### Data Flow

1. **Input**: Camera frame → MediaPipe → eye features (iris position, blink scores, head pose)
2. **Processing**: Eye features → calibration → gaze coordinates → filtering → zone detection
3. **Selection**: Zone + time → dwell tracking → selection events
4. **State**: Selection events → speller reducer → new state + effects
5. **Output**: Effects → speech synthesis / audio / UI updates

## Components and Interfaces

The core is organized into seven pure TypeScript modules, each handling a specific aspect of the communication system. All modules export explicit TypeScript interfaces and functions with no side effects.

## Data Models

### board.ts

Defines the board geometry, zones, clusters, and sign types.

```typescript
// Zone numbering: 0=top-left, 1=top-centre, 2=top-right, 
// 3=bottom-left, 4=bottom-centre, 5=bottom-right
export type ZoneId = 0 | 1 | 2 | 3 | 4 | 5;

// Normalized board coordinates
export interface Point {
  readonly x: number; // 0..1
  readonly y: number; // 0..1
}

export interface Rect {
  readonly x: number;      // 0..1
  readonly y: number;      // 0..1
  readonly width: number;  // 0..1
  readonly height: number; // 0..1
}

export type SignType = 
  | { kind: 'letter'; value: string }
  | { kind: 'space' }
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'delete' }
  | { kind: 'whisper'; index: 0 | 1 | 2 | 3 }
  | { kind: 'bell' }
  | { kind: 'speak' };

export interface Cluster {
  readonly signs: readonly [SignType, SignType, SignType, SignType, SignType, SignType];
}

// Get the zone boundaries
export function getZoneBounds(zone: ZoneId): Rect;

// Check if a point is in the middle (non-active area)
export function isInMiddle(point: Point): boolean;

// Rows: top y < 0.36, bottom y > 0.64, middle between. Columns: thirds.
// Points up to 0.35 outside the board count as the nearest zone (20.7).
// current: the zone being looked at, which is kept until crossed by 0.04 (20.8).
export function getZoneAt(point: Point, current?: ZoneId | null): ZoneId | null;

// The point in the middle of a zone, where the planchette rests
export function getZoneCenter(zone: ZoneId): Point;

// Get the cluster assigned to a zone in the initial "choosing cluster" stage
export function getCluster(zone: ZoneId): Cluster;

// Get all six clusters
export const ALL_CLUSTERS: readonly [Cluster, Cluster, Cluster, Cluster, Cluster, Cluster];

// Get the sign at a specific position within a cluster
export function getSignInCluster(cluster: Cluster, position: ZoneId): SignType;
```

### speller.ts

Pure reducer for message building and stage transitions.

```typescript
export type Stage = 
  | { kind: 'choosing-cluster' }
  | { kind: 'choosing-sign'; cluster: Cluster };

export type MessageEntry = 
  | { kind: 'letter'; value: string }
  | { kind: 'space' }
  | { kind: 'word'; value: string; replaced: readonly MessageEntry[] }; // from whisper

export type Effect = 
  | { kind: 'say'; text: string }
  | { kind: 'ring-bell' };

export interface SpellerState {
  readonly stage: Stage;
  readonly message: readonly MessageEntry[];
}

export interface SpellerResult {
  readonly state: SpellerState;
  readonly effects: readonly Effect[];
}

// Initial state
export function initialState(): SpellerState;

// Handle a zone selection
export function selectZone(
  state: SpellerState,
  zone: ZoneId,
  whispers: readonly string[] // current whisper predictions
): SpellerResult;

// Go back one step: from choosing a sign to choosing a cluster. Never changes the message.
export function goBack(state: SpellerState): SpellerState;

// Choosing a whisper replaces the incomplete word. One delete must bring back exactly
// what was there before (Property 8), so a 'word' entry remembers what it replaced:
//   { kind: 'word'; value: string; replaced: readonly MessageEntry[] }
// Choosing an empty whisper slot changes nothing and stays on the cluster.
// Speaking an empty message says nothing.

// Get the current message as a string
export function messageToString(message: readonly MessageEntry[]): string;

// The last finished word, or null (for whisper prediction)
export function getPreviousWord(message: readonly MessageEntry[]): string | null;

// Get the incomplete word at the end of the message (for whisper prediction)
export function getIncompleteWord(message: readonly MessageEntry[]): string;
```

### dwell.ts

Tracks dwell progress and produces selections with flicker grace and rest periods.

```typescript
/** What the person is doing with their eyes at one instant. */
export type Look =
  | { readonly kind: 'zone'; readonly zone: ZoneId }
  | { readonly kind: 'middle' } // resting, or looking away
  | { readonly kind: 'closed' } // eyes shut: freeze
  | { readonly kind: 'lost' };  // no face: reset at once

export interface DwellConfig {
  readonly dwellDuration: number; // ms, default 1000
  readonly flickerGrace: number;  // ms, default 150
  readonly restPeriod: number;    // ms, default 400
}

export const DEFAULT_DWELL_CONFIG: DwellConfig;

export interface DwellState {
  readonly zone: ZoneId | null;        // zone gathering progress
  readonly heldFor: number;            // ms gathered on that zone
  readonly awayFor: number;            // ms off that zone, for the grace period
  readonly latchedZone: ZoneId | null; // just selected; must be left first (20.1)
  readonly latchAwayFor: number;       // ms off the latched zone
  readonly restUntil: number;          // ms timestamp
  readonly lastTime: number;           // ms timestamp
}

export interface DwellOutput {
  readonly state: DwellState;
  readonly selection: ZoneId | null;
}

export function initialDwellState(now: number): DwellState;
export function updateDwell(state: DwellState, look: Look, now: number, config: DwellConfig): DwellOutput;
/** 0..1, for the ring. */
export function getProgress(state: DwellState, config: DwellConfig): number;
```

### scan.ts

Implements blink-mode scanning where the planchette moves automatically.

```typescript
export interface ScanConfig {
  readonly scanStep: number;   // ms, default 1400
  readonly restPeriod: number; // ms, default 400
}

export const DEFAULT_SCAN_CONFIG: ScanConfig;

export interface ScanState {
  readonly zone: ZoneId;
  readonly elapsed: number;   // ms spent on this zone with eyes open
  readonly restUntil: number; // ms timestamp
  readonly lastTime: number;  // ms timestamp
}

export function initialScanState(now: number): ScanState;
/** Advances only while the eyes are open (20.4). */
export function updateScan(state: ScanState, eyesClosed: boolean, now: number, config: ScanConfig): ScanState;
/** Call after a selection or a step back: returns to zone 0 and rests. */
export function restartScan(now: number, config: ScanConfig): ScanState;
```

### blink.ts

Classifies eye closures into ordinary blinks, deliberate closures, and long closures.

```typescript
export interface BlinkConfig {
  readonly deliberateFrom: number; // ms, default 400
  readonly longFrom: number;       // ms, default 1000
  readonly asleepFrom: number;     // ms, default 5000
  readonly closeAbove: number;     // score, default 0.55
  readonly openBelow: number;      // score, default 0.35 (hysteresis)
}

export const DEFAULT_BLINK_CONFIG: BlinkConfig;

export interface BlinkState {
  readonly closedSince: number | null; // ms timestamp, null when open
}

/** Reported once, when the eyes open again. */
export type BlinkEvent = 'ordinary-blink' | 'deliberate-closure' | 'long-closure' | 'asleep';

export interface BlinkOutput {
  readonly state: BlinkState;
  readonly event: BlinkEvent | null;
}

export function initialBlinkState(): BlinkState;
export function updateBlink(state: BlinkState, closedScore: number, now: number, config: BlinkConfig): BlinkOutput;
```

### filter.ts

One Euro filter for smoothing gaze coordinates.

```typescript
export interface FilterConfig {
  readonly minCutoff: number;    // Hz
  readonly beta: number;         // cutoff slope
  readonly dcutoff: number;      // derivative cutoff
}

export interface FilterState {
  readonly x: number;
  readonly dx: number;
  readonly lastTime: number; // ms timestamp
}

// Initial state
export function initialFilterState(initialValue: number, now: number): FilterState;

// Apply filter to a new sample
export function filter(
  state: FilterState,
  value: number,
  now: number,
  config: FilterConfig
): FilterState;

// Get the current filtered value
export function getValue(state: FilterState): number;
```

### calibration.ts

Maps eye features to board coordinates using ridge regression.

```typescript
export type CalibrationTarget = ZoneId | 'middle';

/** Plain numbers, so the gaze engine can change its features without touching the maths. */
export interface CalibrationSample {
  readonly features: readonly number[];
  readonly target: CalibrationTarget;
}

/** Linear discriminant analysis: one score per target. */
export interface TargetScore {
  readonly target: CalibrationTarget;
  readonly weights: readonly number[]; // first entry is the intercept
}

export interface CalibrationModel {
  readonly means: readonly number[];
  readonly scales: readonly number[];
  readonly scores: readonly TargetScore[];
}

export interface CalibrationCheck {
  /** Share of held-out samples that land on the right target, 0..1. */
  readonly accuracy: number;
  readonly perTarget: ReadonlyMap<CalibrationTarget, number>;
}

/** The point a person looks at for each target: the zone centre, or the board centre. */
export function getTargetPoint(target: CalibrationTarget): Point;
// Changed after measuring real MediaPipe output. The first design was ridge regression. It squeezed the
// vertical range, so resting in the middle was read as looking up, and it trusted features that only
// looked informative because they happened to hold still.
/** Null when there are too few targets or the maths is singular. */
export function fitCalibration(samples: readonly CalibrationSample[], shrinkage?: number): CalibrationModel | null;
export function applyCalibration(model: CalibrationModel, features: readonly number[]): Point;
export function checkCalibration(model: CalibrationModel, heldOut: readonly CalibrationSample[]): CalibrationCheck;
```

### whispers.ts

Word prediction from ranked word list and learned vocabulary.

```typescript
export interface WhisperVocabulary {
  readonly rankedWords: readonly string[]; // upper case, most useful first
  readonly followers: ReadonlyMap<string, readonly string[]>; // previous word -> likely next words; '' starts a message
}

/** The person's own words and how often they have used them. */
export type LearnedWords = ReadonlyMap<string, number>;

export function predictWords(
  partialWord: string,
  previousWord: string | null,
  vocabulary: WhisperVocabulary,
  learned: LearnedWords,
): readonly string[]; // at most 4, unique, each starts with partialWord and is longer than it
export function learnWords(learned: LearnedWords, words: readonly string[]): LearnedWords;
```

## Error Handling

The application handles several error conditions gracefully:

### No Camera Available

**Detection:** Camera enumeration returns empty list or `getUserMedia` fails with `NotFoundError`.

**Response:** Display error message: "No camera detected. Please connect a camera to use gaze control." Disable gaze and blink modes. Pointer and keyboard modes remain available.

### Camera Permission Denied

**Detection:** `getUserMedia` fails with `NotAllowedError`.

**Response:** Display error message: "Camera permission denied. Please allow camera access in your browser settings." Provide instructions for enabling camera permissions. Disable gaze and blink modes.

### Face Lost

**Detection:** MediaPipe returns no face landmarks for a frame.

**Response:** 
- Immediately reset dwell progress to prevent false selections
- Display temporary warning after 1 second: "Face not detected. Please position yourself in front of the camera."
- If face lost persists for 5 seconds, pause all selection mechanisms
- Resume normal operation when face is redetected

### MediaPipe Initialization Failure

**Detection:** MediaPipe Face Landmarker fails to load or initialize.

**Response:** Display error message: "Face tracking failed to start. Please refresh the page." Log technical error details to console. Disable gaze and blink modes.

### Speech Synthesis Unavailable

**Detection:** `window.speechSynthesis` is undefined or returns no voices.

**Response:** Display warning: "Speech synthesis is not available in this browser. Text will be shown but not spoken." Continue allowing message composition. Show message text visually when speak is selected.

### Calibration Failure

**Detection:** Calibration validation accuracy falls below 60%.

**Response:** Display message: "Calibration accuracy is low. Please recalibrate for better accuracy." Allow user to continue with current calibration or restart calibration process. Suggest improving lighting or camera position.

## Correctness Properties

### Property 1: Middle Zone Safety

**Property:** For any sequence of gaze points in the middle area and any duration, no selection shall ever occur.

**Test Strategy:** Generate random sequences of points within the middle bounds, run through dwell logic, verify zero selections produced.

**Validates:** Requirements 1.5

### Property 2: Face Lost Safety

**Property:** For any dwell state with accumulated progress, when face is lost (zone becomes null), dwell progress shall reset to zero immediately.

**Test Strategy:** Generate dwell states with various progress levels (0.1 to 0.99), inject face-lost event (zone = null), verify progress resets to 0.

**Validates:** Requirements 3.8, 20.3

### Property 3: One Selection Per Look

**Property:** For any continuous gaze on a single zone, at most one selection shall complete, regardless of how long the gaze continues after the dwell duration.

**Test Strategy:** Generate a continuous zone target over time exceeding dwell duration, verify exactly one selection fires however long the look lasts, and that leaving and returning allows another.

**Validates:** Requirements 4.1, 4.2, 20.1

### Property 4: Flicker Grace Preservation

**Property:** For any dwell state with progress P > 0, if gaze leaves the zone and returns within the flicker grace period (150ms), progress shall not reset.

**Test Strategy:** Generate dwell states with various progress values, simulate gaze departure for durations < 150ms, verify progress preserved on return.

**Validates:** Requirements 3.6, 3.7

### Property 5: REST Period Blocking

**Property:** For any state in rest period, no dwell progress shall accumulate regardless of gaze position.

**Test Strategy:** Generate states in rest period, provide valid zone targets, verify progress remains at 0 until rest expires.

**Validates:** Requirements 4.3

### Property 6: Bell, YES, NO Preserve Message

**Property:** For any message M and any sequence of bell, YES, or NO selections, the message shall remain exactly M.

**Test Strategy:** Generate random messages, apply sequences of bell/YES/NO selections, verify message unchanged.

**Validates:** Requirements 7.8, 10.3, 11.2

### Property 7: Delete Idempotence on Empty

**Property:** For any sequence of delete operations on an empty message, the message shall remain empty.

**Test Strategy:** Start with empty message, apply N delete operations (N = 1..100), verify message remains empty.

**Validates:** Requirements 8.2

### Property 8: Delete Inverse

**Property:** For any message M and any single entry E, appending E then deleting shall restore M exactly.

**Test Strategy:** Generate random messages, append various entry types (letter, space, whisper), delete, verify original message restored.

**Validates:** Requirements 8.1, 8.3

### Property 9: Two-Look Reachability

**Property:** For any of the 36 signs, there exists exactly one sequence of two zone selections from the initial state that reaches that sign.

**Test Strategy:** Enumerate all 36 signs, verify each has exactly one two-selection path from initial state, verify all paths are distinct.

**Validates:** Requirements 2.11

### Property 10: Cluster Spreading Consistency

**Property:** For any cluster C selected in stage "choosing cluster", when transitioning to "choosing sign", each sign at position P in C shall be reachable by selecting zone P.

**Test Strategy:** For each of the 6 clusters, select it, verify each of its 6 signs spreads to the zone matching its position within the cluster.

**Validates:** Requirements 2.10

### Property 11: Scan Cycle Completeness

**Property:** For any scan start time T and scan step S, within time 6×S, the scan shall visit each of the six zones exactly once.

**Test Strategy:** Initialize scan state, advance time in steps, verify each zone visited exactly once per cycle, verify cycle repeats.

**Validates:** Requirements 5.7

### Property 12: Ordinary Blink Ignored

**Property:** For any blink mode state and any eye closure lasting less than 400ms, no selection shall occur.

**Test Strategy:** Generate blink events with durations 50ms to 399ms, verify no selection events produced.

**Validates:** Requirements 6.3

### Property 13: Deliberate Closure Selection

**Property:** For any blink mode state with planchette at zone Z and eye closure lasting 400ms or longer, a selection of zone Z shall occur.

**Test Strategy:** Generate scan states at each zone, inject deliberate closures (400-999ms), verify selection matches current zone.

**Validates:** Requirements 6.5

### Property 14: Long Closure Back Navigation

**Property:** For any gaze mode state in "choosing sign" stage and eye closure lasting 1000ms or longer, stage shall transition to "choosing cluster".

**Test Strategy:** Generate states in "choosing sign", inject long closures (≥1000ms), verify transition to "choosing cluster".

**Validates:** Requirements 6.7, 6.8

### Property 15: Message String Consistency

**Property:** For any message M, converting to string and reconstructing entries shall preserve the text content exactly.

**Test Strategy:** Generate random messages with letters, spaces, and whispers, convert to string, verify character sequence matches entry sequence.

**Validates:** Requirements 7.1, 7.2, 7.4

### Property 16: Whisper Completion

**Property:** For any incomplete word W and whisper selection completing it to W', the message shall contain W' followed by a space, and W shall not appear in the incomplete-word position.

**Test Strategy:** Generate partial words, select whispers, verify completed word replaces partial word and space is added.

**Validates:** Requirements 7.4

### Property 17: Dwell Duration Bounds

**Property:** For any configured dwell duration D in range [500, 2500]ms, a continuous gaze on a zone for duration D shall produce exactly one selection.

**Test Strategy:** Generate dwell configurations across the valid range, simulate continuous gaze for exactly D ms, verify one selection fires.

**Validates:** Requirements 3.11

### Property 18: Scan Step Bounds

**Property:** For any configured scan step S in range [800, 3000]ms, the planchette shall advance to the next zone after exactly S ms.

**Test Strategy:** Generate scan configurations across the valid range, advance time by S, verify zone transition occurs.

**Validates:** Requirements 5.4

### Property 19: Calibration Determinism

**Property:** For any set of calibration samples, running calibration twice shall produce the same model weights and bias.

**Test Strategy:** Generate calibration sample sets, run calibration twice, verify model parameters are identical.

**Validates:** Requirements 13.2

### Property 20: Filter Smoothness

**Property:** For any constant signal with bounded noise, the filtered output stays within the range of the input and varies less from sample to sample than the input does.

**Test Strategy:** Generate noisy input sequences with known variance, apply filter, measure output variance, verify reduction.

**Validates:** Requirements 14.1, 14.3

### Property 21: Closed Eyes Freeze Dwell

**Property:** For any dwell state and any closure length, progress after the closure equals progress before it.

**Validates:** Requirements 20.2

### Property 22: Closed Eyes Hold The Planchette

**Property:** For any scan state and any closure length, the zone after the closure is the zone where the closure began.

**Validates:** Requirements 20.4

### Property 23: Every Closure Has One Meaning

**Property:** For any closure length, exactly one event is reported, on opening, and it matches the thresholds in 20.5.

**Validates:** Requirements 20.5

### Property 24: Calibration Recovers A Linear Gaze

**Property:** For any well-conditioned linear mapping from board point to features, with small noise, every held-out target is classified correctly.

**Validates:** Requirements 13.2

## UI Component Structure

### Main Application

- **App**: Root component, manages global state and routing
  - Renders disclaimer on first visit
  - Loads settings from local storage
  - Initializes MediaPipe and camera

### Core Interface

- **Board**: Main board component
  - Renders six zones with current stage content
  - Shows planchette position and dwell progress
  - Handles pointer and keyboard input
  - Displays current message
  
- **Zone**: Individual zone component
  - Renders cluster icon or spread sign
  - Shows selection state and hover effects
  
- **Planchette**: Visual indicator component
  - Circular progress ring for dwell
  - Position animated during scan mode

### Control Panels

- **MessageDisplay**: Shows current message text
  - Scrolls for long messages
  - Shows cursor position

- **ControlBar**: Action buttons
  - Speak button (manual trigger)
  - Settings button
  - Calibration button
  - Input mode selector

### Settings

- **SettingsPanel**: Configuration interface
  - Dwell duration slider (500-2500ms)
  - Scan step slider (800-3000ms)
  - Input mode selection
  - Calibration trigger
  - Volume controls
  - View disclaimer link

### Calibration

- **CalibrationWizard**: Step-by-step calibration
  - Shows target zone
  - Collects samples
  - Validates accuracy
  - Reports results

### Error States

- **ErrorMessage**: User-facing error display
  - Camera errors
  - Permission errors
  - Face lost warnings
  - MediaPipe failures

## State Management

React Context provides:
- `SpellerState`: Current stage and message
- `DwellState` or `ScanState`: Input mode state
- `BlinkState`: Eye closure tracking
- `CalibrationModel`: Current calibration
- `WhisperState`: Learned vocabulary
- `Settings`: User preferences

Reducers in core modules handle state transitions. React components dispatch actions and render based on state.

## Performance Considerations

- MediaPipe runs at 30 FPS
- Filter state updates at frame rate
- Dwell progress updates at frame rate
- UI updates throttled to 60 FPS
- Calibration samples collected at 10 Hz during calibration phase
- Speech synthesis queued to prevent overlap

## Accessibility

- Keyboard navigation for all controls
- Screen reader labels on all interactive elements
- High contrast mode support
- Configurable timing accommodates different abilities
- Multiple input modes provide alternatives
