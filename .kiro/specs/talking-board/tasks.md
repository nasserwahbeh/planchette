# Implementation Plan: Talking Board

## Overview

This implementation plan builds the Planchette talking board application following a pure functional core architecture. The core modules (board, speller, dwell, scan, blink, filter, calibration, whispers) are built first with property-based tests, followed by the React interface layer that integrates MediaPipe and handles all side effects.

## Task Dependency Graph

```json
{
  "waves": [
    {
      "id": 0,
      "name": "Core Board and Types",
      "tasks": ["1.2", "1.5", "2.1", "2.2"]
    },
    {
      "id": 1,
      "name": "Core Board Properties",
      "tasks": ["1.1.1", "1.3.1", "1.4.1"]
    },
    {
      "id": 2,
      "name": "Speller Logic",
      "tasks": ["2.3", "2.6", "2.9", "2.10"]
    },
    {
      "id": 3,
      "name": "Speller Properties",
      "tasks": ["2.4.1", "2.5.1", "2.5.2", "2.7.1", "2.8.1"]
    },
    {
      "id": 4,
      "name": "Dwell Implementation",
      "tasks": ["3.1", "3.2", "3.7", "3.8"]
    },
    {
      "id": 5,
      "name": "Dwell Properties",
      "tasks": ["3.3.1", "3.4.1", "3.5.1", "3.6.1", "3.6.2"]
    },
    {
      "id": 6,
      "name": "Scan Implementation",
      "tasks": ["4.1", "4.2", "4.4", "4.5", "4.6"]
    },
    {
      "id": 7,
      "name": "Scan Properties",
      "tasks": ["4.3.1", "4.3.2"]
    },
    {
      "id": 8,
      "name": "Blink Implementation",
      "tasks": ["5.1", "5.2", "5.3", "5.7"]
    },
    {
      "id": 9,
      "name": "Blink Properties",
      "tasks": ["5.4.1", "5.5.1", "5.6.1"]
    },
    {
      "id": 10,
      "name": "Filter Implementation",
      "tasks": ["6.1", "6.2", "6.4", "6.5"]
    },
    {
      "id": 11,
      "name": "Filter Properties",
      "tasks": ["6.3.1"]
    },
    {
      "id": 12,
      "name": "Calibration Implementation",
      "tasks": ["7.1", "7.3", "7.4", "7.5", "7.6"]
    },
    {
      "id": 13,
      "name": "Calibration Properties",
      "tasks": ["7.2.1"]
    },
    {
      "id": 14,
      "name": "Whispers Implementation",
      "tasks": ["8.1", "8.2", "8.3", "8.4", "8.5", "8.6", "8.7"]
    },
    {
      "id": 15,
      "name": "Gaze Engine Integration",
      "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5", "9.6", "9.7"]
    },
    {
      "id": 16,
      "name": "Board Interface",
      "tasks": ["10.1", "10.2", "10.3", "10.4", "10.5", "10.6", "10.7", "10.8", "10.9", "10.10"]
    },
    {
      "id": 17,
      "name": "Message and Controls",
      "tasks": ["11.1", "11.2", "11.3", "11.4", "12.1", "12.2", "12.3", "12.4", "12.5"]
    },
    {
      "id": 18,
      "name": "Settings and Calibration UI",
      "tasks": ["13.1", "13.2", "13.3", "13.4", "13.5", "13.6", "13.7", "13.8", "14.1", "14.2", "14.3", "14.4", "14.5", "14.6", "14.7", "14.8"]
    },
    {
      "id": 19,
      "name": "Audio and Speech",
      "tasks": ["15.1", "15.2", "15.3", "15.4", "15.5", "16.1", "16.2", "16.3"]
    },
    {
      "id": 20,
      "name": "Error Handling and Privacy",
      "tasks": ["17.1", "17.2", "17.3", "17.4", "17.5", "17.6", "17.7", "18.1", "18.2", "18.3", "18.4", "18.5", "18.6", "18.7", "18.8"]
    },
    {
      "id": 21,
      "name": "State Management",
      "tasks": ["19.1", "19.2", "19.3", "19.4", "19.5", "19.6", "19.7", "19.8"]
    },
    {
      "id": 22,
      "name": "End-to-End Testing",
      "tasks": ["20.1", "20.2", "20.3", "20.4", "20.5", "20.6", "20.7", "20.8", "20.9", "20.10", "20.11", "20.12"]
    },
    {
      "id": 23,
      "name": "Release",
      "tasks": ["21.1", "21.2", "21.3", "21.4", "21.5", "21.6", "21.7", "21.8", "21.9", "21.10", "21.11", "21.12"]
    }
  ]
}
```

## Tasks

## 1. Core Module: Board Geometry and Zones

- [x] 1.1 Implement board.ts types and zone geometry (Requirements 1.1-1.5, 2.1-2.11)
  - [x] 1.1.1 Write property test: Two-Look Reachability (Property 9)
- [x] 1.2 Implement cluster definitions and sign types (Requirements 2.1-2.8)
- [x] 1.3 Implement getZoneAt and isInMiddle functions (Requirements 1.4, 1.5)
  - [x] 1.3.1 Write property test: Middle Zone Safety (Property 1)
- [x] 1.4 Implement cluster spreading logic (Requirements 2.9, 2.10)
  - [x] 1.4.1 Write property test: Cluster Spreading Consistency (Property 10)
- [x] 1.5 Write unit tests for zone boundary calculations

## 2. Core Module: Speller State Machine

- [x] 2.1 Implement speller.ts types (Stage, MessageEntry, Effect, SpellerState) (Requirements 7.1, 7.5, 7.6)
- [x] 2.2 Implement initialState function (Requirement 7.5)
- [x] 2.3 Implement selectZone reducer for letter and space selection (Requirements 7.2, 7.3, 2.6, 2.7)
- [x] 2.4 Implement selectZone reducer for YES, NO, bell commands (Requirements 10.1, 10.2, 11.1)
  - [x] 2.4.1 Write property test: Bell, YES, NO Preserve Message (Property 6)
- [x] 2.5 Implement selectZone reducer for delete command (Requirements 8.1, 8.2, 8.3)
  - [x] 2.5.1 Write property test: Delete Idempotence on Empty (Property 7)
  - [x] 2.5.2 Write property test: Delete Inverse (Property 8)
- [x] 2.6 Implement selectZone reducer for speak command (Requirements 9.1, 9.2)
- [x] 2.7 Implement selectZone reducer for whisper selection (Requirements 7.4, 12.6)
  - [x] 2.7.1 Write property test: Whisper Completion (Property 16)
- [x] 2.8 Implement messageToString function (Requirements 7.1, 7.2)
  - [x] 2.8.1 Write property test: Message String Consistency (Property 15)
- [x] 2.9 Implement getIncompleteWord function (Requirement 12.2)
- [x] 2.10 Write unit tests for stage transitions

## 3. Core Module: Dwell Tracking

- [x] 3.1 Implement dwell.ts types (DwellConfig, DwellState, DwellOutput) (Requirement 3.1)
- [x] 3.2 Implement initialDwellState function
- [x] 3.3 Implement updateDwell with progress accumulation (Requirements 3.2, 3.3, 3.4)
  - [x] 3.3.1 Write property test: Dwell Duration Bounds (Property 17)
- [x] 3.4 Implement flicker grace period logic (Requirements 3.5, 3.6, 3.7)
  - [x] 3.4.1 Write property test: Flicker Grace Preservation (Property 4)
- [x] 3.5 Implement face-lost handling (Requirement 3.8)
  - [x] 3.5.1 Write property test: Face Lost Safety (Property 2)
- [x] 3.6 Implement rest period logic (Requirements 3.9, 3.10, 4.2, 4.3)
  - [x] 3.6.1 Write property test: REST Period Blocking (Property 5)
  - [x] 3.6.2 Write property test: One Selection Per Look (Property 3)
- [x] 3.7 Implement getProgress function
- [x] 3.8 Write unit tests for dwell edge cases

## 4. Core Module: Scan Mode

- [x] 4.1 Implement scan.ts types (ScanConfig, ScanState) (Requirement 5.1)
- [x] 4.2 Implement initialScanState function
- [x] 4.3 Implement updateScan with automatic zone advancement (Requirements 5.2, 5.3, 5.7)
  - [x] 4.3.1 Write property test: Scan Cycle Completeness (Property 11)
  - [x] 4.3.2 Write property test: Scan Step Bounds (Property 18)
- [x] 4.4 Implement getCurrentZone function
- [x] 4.5 Implement selectInScan with rest period (Requirements 5.6, 5.8)
- [x] 4.6 Write unit tests for scan cycling and stage transitions

## 5. Core Module: Blink Detection

- [x] 5.1 Implement blink.ts types (BlinkConfig, BlinkState, BlinkEvent, BlinkOutput) (Requirement 6.1)
- [x] 5.2 Implement initialBlinkState function
- [x] 5.3 Implement updateBlink with closure classification (Requirements 6.2, 6.4, 6.6)
- [x] 5.4 Implement ordinary blink detection (threshold < 400ms) (Requirements 6.2, 6.3)
  - [x] 5.4.1 Write property test: Ordinary Blink Ignored (Property 12)
- [x] 5.5 Implement deliberate closure detection (threshold >= 400ms) (Requirements 6.4, 6.5)
  - [x] 5.5.1 Write property test: Deliberate Closure Selection (Property 13)
- [x] 5.6 Implement long closure detection (threshold >= 1000ms) (Requirements 6.6, 6.7, 6.8, 6.9)
  - [x] 5.6.1 Write property test: Long Closure Back Navigation (Property 14)
- [x] 5.7 Write unit tests for edge cases at thresholds

## 6. Core Module: Gaze Filtering

- [x] 6.1 Implement filter.ts types (FilterConfig, FilterState) (Requirement 14.1)
- [x] 6.2 Implement initialFilterState function
- [x] 6.3 Implement One Euro filter algorithm (Requirements 14.2, 14.3, 14.4)
  - [x] 6.3.1 Write property test: Filter Smoothness (Property 20)
- [x] 6.4 Implement getValue function
- [x] 6.5 Write unit tests for filter with known input sequences

## 7. Core Module: Calibration

- [x] 7.1 Implement calibration.ts types (EyeFeatures, CalibrationSample, CalibrationModel, CalibrationResult) (Requirements 13.1, 13.3)
- [x] 7.2 Implement calibrate function with ridge regression (Requirements 13.2, 13.4)
  - [x] 7.2.1 Write property test: Calibration Determinism (Property 19)
- [x] 7.3 Implement applyCalibration function (Requirements 13.1, 13.7)
- [x] 7.4 Implement validateCalibration function (Requirements 13.4, 13.5)
- [x] 7.5 Implement calibration storage and retrieval (Requirement 13.6)
- [x] 7.6 Write unit tests for calibration with synthetic data

## 8. Core Module: Word Prediction

- [x] 8.1 Implement whispers.ts types (WhisperConfig, WhisperState) (Requirements 12.1, 12.5)
- [x] 8.2 Implement initialWhisperState function
- [x] 8.3 Obtain and integrate ranked word list (Requirement 12.1)
- [x] 8.4 Implement predict function with partial word matching (Requirements 12.2, 12.3)
- [x] 8.5 Implement starter word pair predictions (Requirement 12.4)
- [x] 8.6 Implement learnWord function (Requirements 12.5, 12.6, 12.7)
- [x] 8.7 Write unit tests for prediction ranking and learned words

## 9. Integration: Gaze Engine

- [x] 9.1 Create GazeEngine component integrating filter, calibration, and dwell (Requirements 3.1, 14.1)
- [x] 9.2 Implement camera stream acquisition (Requirement 16.1)
- [x] 9.3 Integrate MediaPipe Face Landmarker initialization (Requirement 16.5)
- [x] 9.4 Implement frame processing loop at 30 FPS (Requirement 14.1)
- [x] 9.5 Apply calibration and filtering to eye features (Requirements 13.1, 14.2)
- [x] 9.6 Pass filtered gaze to dwell or scan modules based on mode
- [x] 9.7 Handle face lost events (Requirements 15.3, 15.5)

## 10. Interface: Board Component

- [x] 10.1 Create Board React component (Requirement 17.1)
- [x] 10.2 Implement six Zone sub-components with layout (Requirements 1.1, 1.2)
- [x] 10.3 Render cluster icons in "choosing cluster" stage (Requirement 2.9)
- [x] 10.4 Render spread signs in "choosing sign" stage (Requirement 2.10)
- [x] 10.5 Implement Planchette visual indicator (Requirements 3.1, 5.1)
- [x] 10.6 Render dwell progress ring (Requirement 3.2)
- [x] 10.7 Animate Planchette position in scan mode (Requirement 5.2)
- [x] 10.8 Implement pointer input (hover and click) (Requirements 17.3, 17.6, 17.7)
- [x] 10.9 Implement keyboard input (keys 1-6, Escape) (Requirements 17.4, 17.5)
- [x] 10.10 Style board with high contrast and accessibility (Requirement 17.1)

## 11. Interface: Message Display

- [x] 11.1 Create MessageDisplay component (Requirement 7.1)
- [x] 11.2 Render current message text with scrolling (Requirement 7.1)
- [x] 11.3 Show cursor position for incomplete word
- [x] 11.4 Display whisper predictions (Requirements 12.2, 12.3)

## 12. Interface: Control Bar

- [x] 12.1 Create ControlBar component
- [x] 12.2 Add Speak button for manual message speaking (Requirement 9.1)
- [x] 12.3 Add Settings button to open settings panel (Requirement 18.1)
- [x] 12.4 Add Calibration button (Requirement 18.5)
- [x] 12.5 Add input mode selector (gaze, blink, pointer, keyboard) (Requirement 18.4)

## 13. Interface: Settings Panel

- [x] 13.1 Create SettingsPanel component (Requirement 18.1)
- [x] 13.2 Implement dwell duration slider (500-2500ms) (Requirements 18.2, 3.11)
- [x] 13.3 Implement scan step slider (800-3000ms) (Requirements 18.3, 5.4)
- [x] 13.4 Implement input mode selection (Requirements 18.4, 17.1-17.4)
- [x] 13.5 Implement calibration trigger button (Requirement 18.5)
- [x] 13.6 Implement volume controls for speech and bell
- [x] 13.7 Add link to view disclaimer (Requirement 19.5)
- [x] 13.8 Persist settings to local storage (Requirements 18.6, 18.7)

## 14. Interface: Calibration Wizard

- [x] 14.1 Create CalibrationWizard component (Requirement 13.3)
- [x] 14.2 Display target zone for sample collection (Requirement 13.3)
- [x] 14.3 Collect samples at 10 Hz per zone (Requirement 13.3)
- [x] 14.4 Show progress indicator during collection
- [x] 14.5 Run calibration and validation (Requirements 13.2, 13.4)
- [x] 14.6 Display accuracy results (Requirement 13.5)
- [x] 14.7 Prompt for recalibration if accuracy < 60% (Requirement 13.5)
- [x] 14.8 Save calibration model to local storage (Requirement 13.6)

## 15. Interface: Speech Synthesis

- [x] 15.1 Implement speech synthesis wrapper (Requirements 9.3, 9.4)
- [x] 15.2 Handle speak effect for message (Requirements 9.1, 9.2)
- [x] 15.3 Handle say YES and say NO effects (Requirements 10.3, 10.4, 10.5)
- [x] 15.4 Detect and handle unavailable speech synthesis (Requirement 15.6)
- [x] 15.5 Queue speech to prevent overlapping utterances

## 16. Interface: Audio System

- [x] 16.1 Implement bell audio playback (Requirements 11.3, 11.4)
- [x] 16.2 Load loud bell sound file (done as a synthesised bell, so there is no sound file)
- [x] 16.3 Handle ring bell effect (Requirement 11.1)

## 17. Interface: Error Handling

- [x] 17.1 Create ErrorMessage component (Requirement 15.1)
- [x] 17.2 Detect and display "No camera detected" error (Requirements 15.1)
- [x] 17.3 Detect and display "Camera permission denied" error (Requirements 15.2)
- [x] 17.4 Detect and display "Face not detected" warning (Requirements 15.3)
- [x] 17.5 Implement 5-second face lost timeout (Requirement 15.5)
- [x] 17.6 Detect and display MediaPipe initialization failure (Requirements 15.4) (replaced, see requirement 21.3)
- [x] 17.7 Disable gaze/blink modes when errors prevent camera use (Requirements 15.1, 15.2)

## 18. Interface: Privacy and Disclaimer

- [x] 18.1 Create disclaimer modal component (Requirements 19.1, 19.2) (done as a notice on the welcome screen, see requirement 21.1)
- [x] 18.2 Display disclaimer on first visit (Requirement 19.1) (see requirement 21.1)
- [x] 18.3 Implement acknowledgment button (Requirement 19.3) (not needed, see requirement 21.1)
- [x] 18.4 Persist acknowledgment to local storage (Requirement 19.4) (not needed, see requirement 21.1)
- [x] 18.5 Display privacy notice: "Your camera feed never leaves this device and is never stored." (Requirement 16.6)
- [x] 18.6 Verify no network transmission of camera frames (Requirements 16.2, 16.4)
- [x] 18.7 Verify no storage of camera frames (Requirements 16.3)
- [x] 18.8 Verify MediaPipe runs locally with WASM models (Requirement 16.5)

## 19. Interface: State Management

- [x] 19.1 Set up React Context for global state (done as one BoardSession class instead of React contexts)
- [x] 19.2 Create SpellerContext with reducer (done as one BoardSession class instead of React contexts)
- [x] 19.3 Create DwellContext for gaze mode (done as one BoardSession class instead of React contexts)
- [x] 19.4 Create ScanContext for blink mode (done as one BoardSession class instead of React contexts)
- [x] 19.5 Create BlinkContext for eye closure tracking (done as one BoardSession class instead of React contexts)
- [x] 19.6 Create CalibrationContext with persistence (done as one BoardSession class instead of React contexts)
- [x] 19.7 Create WhisperContext with learned words (done as one BoardSession class instead of React contexts)
- [x] 19.8 Create SettingsContext with persistence (done as one BoardSession class instead of React contexts)

## 20. End-to-End Tests

- [x] 20.1 Set up Playwright test environment
- [x] 20.2 Write E2E test: Complete two-look selection flow in pointer mode (Requirements 1.1-2.11)
- [x] 20.3 Write E2E test: Build a message and speak it (Requirements 7.1-7.3, 9.1-9.4)
- [x] 20.4 Write E2E test: Use delete to correct a mistake (Requirements 8.1-8.3)
- [x] 20.5 Write E2E test: Select YES and NO (Requirements 10.1-10.5)
- [x] 20.6 Write E2E test: Ring the bell (Requirements 11.1-11.4)
- [x] 20.7 Write E2E test: Select a whisper prediction (Requirements 12.2-12.6)
- [x] 20.8 Write E2E test: Adjust settings and persist them (Requirements 18.1-18.7)
- [ ] 20.9 Write E2E test: Complete calibration wizard (Requirements 13.1-13.6) (covered by a session test with simulated eyes, not end to end)
- [x] 20.10 Write E2E test: Keyboard input mode (Requirements 17.4, 17.5)
- [x] 20.11 Write E2E test: Disclaimer flow on first visit (Requirements 19.1-19.4) (replaced by the welcome screen scan)
- [x] 20.12 Write E2E test: Camera permission denied error (Requirement 15.2)

## 21. Release Preparation

- [x] 21.1 Run all type checks (pnpm typecheck)
- [x] 21.2 Run all linters (pnpm lint)
- [x] 21.3 Run all core property tests (pnpm test)
- [x] 21.4 Run all E2E tests (pnpm e2e)
- [x] 21.5 Verify src/core purity with check-core-purity script
- [x] 21.6 Build production bundle (pnpm build)
- [ ] 21.7 Test production build in multiple browsers (Chrome, Firefox, Safari, Edge) (Chromium only so far)
- [x] 21.8 Verify privacy guarantees (no network requests, no storage of frames)
- [ ] 21.9 Measure and document performance (frame rate, latency) (not measured on real hardware)
- [x] 21.10 Write user documentation (README, usage guide)
- [x] 21.11 Create demo video showing all features
- [x] 21.12 Deploy to static hosting (GitHub Pages, Netlify, or similar)

## Notes

- **Property-based tests** are marked as subtasks and should be implemented using fast-check with Vitest
- All core modules (tasks 1-8) must maintain purity: no DOM, React, timers, or clock access
- Time parameters are always passed as milliseconds-since-epoch timestamps
- The check-core-purity.ts script validates core module purity before release
- MediaPipe Face Landmarker WASM models must be bundled with the application (no CDN)
- Local storage is used for: settings, calibration models, learned words, and disclaimer acknowledgment
- E2E tests use Playwright and can mock camera/MediaPipe for deterministic testing
- Privacy verification (task 21.8) should include network traffic inspection to confirm zero external requests
