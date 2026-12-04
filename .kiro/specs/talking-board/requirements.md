# Requirements Document

## Introduction

Planchette is a gaze-controlled communication application for people who cannot speak or type. Using a webcam and MediaPipe Face Landmarker, it enables users to spell messages by looking at six large zones arranged in a two-by-three grid. Each zone contains a cluster of six signs. The user selects a cluster with one look, then selects a sign from that cluster with a second look. The system supports gaze dwell, blink scanning, pointer input, and keyboard control.

## Glossary

- **Board**: The visual interface containing six zones arranged in a two-by-three grid (three top, three bottom).
- **Zone**: One of six large rectangular areas on the Board. Zones are numbered 0 (top-left), 1 (top-centre), 2 (top-right), 3 (bottom-left), 4 (bottom-centre), 5 (bottom-right).
- **Middle**: The central area between zones where looking causes no action.
- **Cluster**: A group of six signs assigned to a zone, arranged in the same two-by-three pattern as the Board.
- **Sign**: A letter (A-Z), space, control command (YES, NO, delete, bell, speak), or whisper.
- **Whisper**: A predicted word suggestion that completes the current word when selected.
- **Planchette**: The visual indicator showing the current selection target or progress.
- **Dwell**: The time duration a user must look at a zone to select it.
- **Dwell_Progress**: Visual feedback showing how much of the dwell duration has elapsed.
- **Flicker_Grace_Period**: A brief time window (150 ms) allowing momentary gaze departure without resetting Dwell_Progress.
- **Rest_Period**: A mandatory pause (400 ms) after each selection before the next selection can begin.
- **Selection**: The act of choosing a zone or sign through gaze, blink, pointer, or keyboard input.
- **Stage**: The current state of the two-look process: either "choosing cluster" or "choosing sign".
- **Message**: The sequence of signs the user has selected, excluding YES, NO, and bell.
- **Gaze_Mode**: Input method where the user looks at a zone for a dwell duration to select it.
- **Blink_Mode**: Input method where the Planchette automatically scans through zones and the user closes their eyes to select.
- **Scan_Step**: The time interval (1400 ms default) between automatic zone transitions in Blink_Mode.
- **Ordinary_Blink**: An eye closure lasting less than 400 ms, not treated as a command.
- **Deliberate_Closure**: An eye closure lasting 400 ms or longer, used as a selection command in Blink_Mode.
- **Long_Closure**: An eye closure lasting 1000 ms or longer, used to go back one step in Gaze_Mode.
- **Calibration**: The process of mapping eye features from MediaPipe to Board coordinates.
- **Face_Lost**: The condition when MediaPipe cannot detect a face in the camera frame.
- **Speech_Synthesis**: The browser's text-to-speech capability used to speak messages aloud.

## Requirements

### Requirement 1: Board Layout and Zone Geometry

**User Story:** As a user, I want six large zones arranged in a clear grid, so that I can reliably target zones with my gaze.

#### Acceptance Criteria

1. THE Board SHALL contain exactly six zones arranged in two rows of three.
2. THE Board SHALL number zones 0 through 5 in reading order: 0 (top-left), 1 (top-centre), 2 (top-right), 3 (bottom-left), 4 (bottom-centre), 5 (bottom-right).
3. THE Board SHALL define zone boundaries in normalized 0..1 coordinates.
4. THE Board SHALL maintain a Middle area between zones where gaze causes no Selection.
5. WHEN gaze position falls in the Middle, THE Board SHALL not register any zone target.

### Requirement 2: Cluster Assignment and Two-Look Structure

**User Story:** As a user, I want each zone to contain a cluster of six signs, so that I can reach any of 36 signs in exactly two looks.

#### Acceptance Criteria

1. THE Board SHALL assign exactly one Cluster to each of the six zones.
2. THE Board SHALL organize each Cluster with six signs in zone-order positions (0 through 5).
3. THE Board SHALL assign zone 0 the letters A, B, C, D, E, F.
4. THE Board SHALL assign zone 1 the letters G, H, I, J, K, L.
5. THE Board SHALL assign zone 2 the letters M, N, O, P, Q, R.
6. THE Board SHALL assign zone 3 the letters S, T, U, V, W, X.
7. THE Board SHALL assign zone 4 the signs Y, Z, space, YES, NO, delete.
8. THE Board SHALL assign zone 5 the signs whisper-1, whisper-2, whisper-3, whisper-4, bell, speak.
9. WHEN Stage is "choosing cluster", THE Board SHALL make all six clusters available for Selection.
10. WHEN Stage is "choosing sign", THE Board SHALL spread the selected Cluster's six signs to the six zones such that each sign's position within the Cluster maps to the same zone number.
11. THE Board SHALL guarantee that every one of 36 signs is reachable in exactly two Selections from the start.

### Requirement 3: Gaze Dwell Selection

**User Story:** As a user, I want to select a zone by holding my gaze on it for a set duration, so that I can make deliberate selections without accidental triggers.

#### Acceptance Criteria

1. WHEN Gaze_Mode is active, THE Board SHALL track which zone the user is looking at.
2. WHEN the user looks at a zone continuously, THE Board SHALL accumulate Dwell_Progress.
3. THE Board SHALL set the default dwell duration to 1000 ms.
4. WHEN Dwell_Progress reaches the dwell duration, THE Board SHALL register a Selection for that zone.
5. WHEN the user looks away from the zone to the Middle or another zone, THE Board SHALL reset Dwell_Progress to zero after the Flicker_Grace_Period.
6. THE Board SHALL set the Flicker_Grace_Period to 150 ms.
7. WHEN the user returns gaze to the same zone within the Flicker_Grace_Period, THE Board SHALL continue accumulating Dwell_Progress without reset.
8. WHEN Face_Lost occurs, THE Board SHALL reset Dwell_Progress to zero immediately.
9. WHEN a Selection completes, THE Board SHALL enter a Rest_Period before allowing the next Selection to begin.
10. THE Board SHALL set the Rest_Period to 400 ms.
11. WHERE the user configures dwell duration, THE Board SHALL accept values between 500 ms and 2500 ms.

### Requirement 4: One Selection Per Continuous Look

**User Story:** As a user, I want one continuous look to produce at most one selection, so that I maintain control and avoid unintended repeated selections.

#### Acceptance Criteria

1. WHEN a zone Selection completes through continuous gaze, THE Board SHALL not register another Selection from that same continuous gaze.
2. WHEN a Selection completes, THE Board SHALL require a Rest_Period before the next Selection can begin.
3. WHEN the user looks away and then back during the Rest_Period, THE Board SHALL not begin accumulating Dwell_Progress until the Rest_Period expires.
4. THE Board SHALL treat each Selection as an atomic event that resets the selection state.

### Requirement 5: Blink Scan Mode

**User Story:** As a user, I want the planchette to scan through zones automatically, so that I can select by closing my eyes instead of holding gaze.

#### Acceptance Criteria

1. WHERE Blink_Mode is active, THE Board SHALL automatically move the Planchette from zone to zone in a fixed sequence.
2. THE Board SHALL advance the Planchette to the next zone after each Scan_Step interval.
3. THE Board SHALL set the default Scan_Step to 1400 ms.
4. WHERE the user configures Scan_Step duration, THE Board SHALL accept values between 800 ms and 3000 ms.
5. WHEN the Planchette is over a zone, THE Board SHALL treat a Deliberate_Closure as a Selection of that zone.
6. WHEN a Selection completes in Blink_Mode, THE Board SHALL pause scanning during the Rest_Period.
7. THE Board SHALL cycle through zones in ascending order: 0, 1, 2, 3, 4, 5, then repeat.
8. WHEN Stage transitions from "choosing cluster" to "choosing sign", THE Board SHALL restart scanning from zone 0.

### Requirement 6: Blink Detection and Classification

**User Story:** As a user, I want ordinary blinks to be ignored, so that only deliberate eye closures trigger actions.

#### Acceptance Criteria

1. THE Board SHALL receive eye closure scores from MediaPipe Face Landmarker.
2. THE Board SHALL classify an eye closure lasting less than 400 ms as an Ordinary_Blink.
3. WHEN an Ordinary_Blink occurs, THE Board SHALL not register any Selection or command.
4. THE Board SHALL classify an eye closure lasting 400 ms or longer as a Deliberate_Closure.
5. WHEN Blink_Mode is active and a Deliberate_Closure occurs, THE Board SHALL register a Selection of the current zone.
6. THE Board SHALL classify an eye closure lasting 1000 ms or longer as a Long_Closure.
7. WHEN Gaze_Mode is active and a Long_Closure occurs, THE Board SHALL go back one step in the two-look process.
8. WHEN Stage is "choosing sign" and a Long_Closure occurs, THE Board SHALL return to "choosing cluster" Stage.
9. WHEN Stage is "choosing cluster" and a Long_Closure occurs, THE Board SHALL take no action.

### Requirement 7: Speller State and Message Building

**User Story:** As a user, I want to build a message by selecting letters and words, so that I can compose what I want to communicate.

#### Acceptance Criteria

1. THE Speller SHALL maintain a Message as an ordered sequence of Sign entries.
2. WHEN the user selects a letter Sign, THE Speller SHALL append that letter to the Message.
3. WHEN the user selects the space Sign, THE Speller SHALL append a space to the Message.
4. WHEN the user selects a Whisper, THE Speller SHALL complete the current word with the whisper text and append a space.
5. THE Speller SHALL maintain Stage state: either "choosing cluster" or "choosing sign".
6. WHEN Stage is "choosing cluster" and the user selects a zone, THE Speller SHALL transition to "choosing sign" and spread that Cluster's signs to the six zones.
7. WHEN Stage is "choosing sign" and the user selects a Sign, THE Speller SHALL return to "choosing cluster" Stage.
8. WHEN the user selects YES, NO, or bell, THE Speller SHALL not modify the Message.

### Requirement 8: Delete Operation

**User Story:** As a user, I want to undo my last selection, so that I can correct mistakes without starting over.

#### Acceptance Criteria

1. WHEN the user selects delete and the Message is not empty, THE Speller SHALL remove exactly the last entry from the Message.
2. WHEN the user selects delete and the Message is empty, THE Speller SHALL take no action.
3. THE Speller SHALL treat each Sign and each Whisper as one entry for the purpose of deletion.
4. WHEN delete removes a Whisper, THE Speller SHALL remove the entire completed word that the Whisper produced.

### Requirement 9: Speak Command

**User Story:** As a user, I want to speak my message aloud, so that others can hear what I want to communicate.

#### Acceptance Criteria

1. WHEN the user selects speak, THE Speller SHALL produce a "speak" effect containing the current Message text.
2. WHEN the "speak" effect is produced, THE Speller SHALL clear the Message and start a new one.
3. THE Board SHALL pass the "speak" effect to Speech_Synthesis.
4. WHEN Speech_Synthesis receives a "speak" effect, THE Board SHALL speak the Message text aloud using the browser's text-to-speech capability.
5. IF Speech_Synthesis is not available in the browser, THEN THE Board SHALL display an error message to the user.

### Requirement 10: YES and NO Commands

**User Story:** As a user, I want to say YES or NO immediately, so that I can respond to questions without building a message.

#### Acceptance Criteria

1. WHEN the user selects YES, THE Speller SHALL produce a "say YES" effect immediately.
2. WHEN the user selects NO, THE Speller SHALL produce a "say NO" effect immediately.
3. WHEN the user selects YES or NO, THE Speller SHALL not modify the Message.
4. THE Board SHALL pass "say YES" and "say NO" effects to Speech_Synthesis.
5. WHEN Speech_Synthesis receives a "say YES" or "say NO" effect, THE Board SHALL speak the word aloud immediately.

### Requirement 11: Bell Command

**User Story:** As a user, I want to ring a loud bell to call someone, so that I can get attention when I need help.

#### Acceptance Criteria

1. WHEN the user selects bell, THE Speller SHALL produce a "ring bell" effect immediately.
2. WHEN the user selects bell, THE Speller SHALL not modify the Message.
3. THE Board SHALL pass the "ring bell" effect to the audio system.
4. WHEN the audio system receives a "ring bell" effect, THE Board SHALL play a loud audible bell sound.

### Requirement 12: Whisper Word Prediction

**User Story:** As a user, I want to see word predictions based on what I've typed, so that I can complete words faster.

#### Acceptance Criteria

1. THE Whisper system SHALL maintain a ranked word list of common words.
2. WHEN the user has typed one or more letters of an incomplete word, THE Whisper system SHALL provide up to four word predictions.
3. THE Whisper system SHALL rank predictions by frequency and relevance to the partial word.
4. THE Whisper system SHALL use starter word pairs to improve predictions at the beginning of messages.
5. THE Whisper system SHALL learn from the user's own previously selected words.
6. WHEN the user selects a Whisper, THE Whisper system SHALL add the completed word to the user's learned vocabulary.
7. WHEN no partial word exists, THE Whisper system SHALL provide common starter words.

### Requirement 13: Calibration Process

**User Story:** As a user, I want the system to learn my gaze pattern, so that it accurately maps where I'm looking to zones on the board.

#### Acceptance Criteria

1. THE Calibration system SHALL map eye features from MediaPipe to Board coordinates.
2. THE Calibration system SHALL use standardized ridge regression for the mapping.
3. THE Calibration system SHALL collect gaze samples for each of the six zones during Calibration.
4. THE Calibration system SHALL validate the mapping accuracy with held-out samples per zone.
5. WHEN Calibration accuracy is below an acceptable threshold, THE Calibration system SHALL prompt the user to recalibrate.
6. THE Calibration system SHALL store Calibration parameters for reuse in future sessions.
7. WHEN the user's head pose changes significantly, THE Calibration system SHALL maintain accuracy through pose-invariant features.

### Requirement 14: Gaze Filtering and Stabilization

**User Story:** As a user, I want my gaze to be smoothed, so that small eye movements don't cause jitter or false zone transitions.

#### Acceptance Criteria

1. THE Board SHALL apply a One Euro filter to raw gaze coordinates.
2. WHEN raw gaze data arrives, THE Board SHALL filter the coordinates before determining which zone is targeted.
3. THE Board SHALL configure the One Euro filter to balance responsiveness and stability.
4. THE Board SHALL filter both horizontal and vertical gaze coordinates independently.

### Requirement 15: Camera and Face Tracking Errors

**User Story:** As a user, I want clear feedback when the camera or face tracking fails, so that I know why the system isn't working.

#### Acceptance Criteria

1. WHEN no camera is available, THE Board SHALL display an error message: "No camera detected. Please connect a camera to use gaze control."
2. WHEN camera permission is denied, THE Board SHALL display an error message: "Camera permission denied. Please allow camera access in your browser settings."
3. WHEN Face_Lost occurs, THE Board SHALL display a temporary warning: "Face not detected. Please position yourself in front of the camera."
4. WHEN MediaPipe fails to initialize, THE Board SHALL display an error message: "Face tracking failed to start. Please refresh the page."
5. IF Face_Lost persists for more than 5 seconds, THEN THE Board SHALL pause all Selection mechanisms until the face is redetected.

### Requirement 16: Privacy and Data Handling

**User Story:** As a user, I want assurance that my camera feed and face data remain private, so that I can trust the application with sensitive information.

#### Acceptance Criteria

1. THE Board SHALL process all camera frames locally on the device.
2. THE Board SHALL not transmit camera frames to any server or external service.
3. THE Board SHALL not store camera frames to disk or persistent storage.
4. THE Board SHALL not transmit face landmark data to any server or external service.
5. THE Board SHALL process all MediaPipe computation locally using WASM models hosted with the application.
6. THE Board SHALL display a privacy notice stating: "Your camera feed never leaves this device and is never stored."

### Requirement 17: Accessibility and Input Modes

**User Story:** As a user, I want multiple ways to control the board, so that I can choose the method that works best for me.

#### Acceptance Criteria

1. WHERE Gaze_Mode is selected, THE Board SHALL accept input from calibrated gaze tracking.
2. WHERE Blink_Mode is selected, THE Board SHALL accept input from eye closure detection.
3. WHERE pointer mode is selected, THE Board SHALL accept input from mouse hover, mouse click, or touch.
4. WHERE keyboard mode is selected, THE Board SHALL accept input from number keys 1-6 to select zones 0-5.
5. WHEN keyboard mode is active and the user presses Escape, THE Board SHALL go back one step.
6. WHERE pointer mode uses hover-to-select, THE Board SHALL apply the same dwell duration as Gaze_Mode.
7. WHERE pointer mode uses click-to-select, THE Board SHALL register Selection immediately without dwell.

### Requirement 18: Settings and Configuration

**User Story:** As a user, I want to adjust timing settings, so that I can tune the system to my capabilities and preferences.

#### Acceptance Criteria

1. THE Board SHALL provide a settings interface accessible from the main screen.
2. WHERE the settings interface is open, THE Board SHALL allow the user to adjust dwell duration between 500 ms and 2500 ms.
3. WHERE the settings interface is open, THE Board SHALL allow the user to adjust Scan_Step duration between 800 ms and 3000 ms.
4. WHERE the settings interface is open, THE Board SHALL allow the user to select input mode: Gaze_Mode, Blink_Mode, pointer, or keyboard.
5. WHERE the settings interface is open, THE Board SHALL allow the user to initiate Calibration.
6. WHEN the user changes a setting, THE Board SHALL persist the setting to local storage.
7. WHEN the application starts, THE Board SHALL load previously saved settings from local storage.

### Requirement 19: Medical Device Disclaimer

**User Story:** As a user and provider, I want a clear disclaimer that this is not a medical device, so that expectations and liability are properly set.

#### Acceptance Criteria

1. WHEN the application starts for the first time, THE Board SHALL display a disclaimer notice.
2. THE Board SHALL state in the disclaimer: "Planchette is not a medical device. It has not been evaluated or approved by any medical regulatory authority. Use at your own discretion."
3. THE Board SHALL require the user to acknowledge the disclaimer before using the application.
4. THE Board SHALL persist the acknowledgment so the disclaimer is not shown on subsequent visits.
5. THE Board SHALL provide a link to view the disclaimer again from the settings interface.

### Requirement 20: Safety Revisions After Design Review

**User Story:** As someone who can only move my eyes, I want the board to be calm when I stare, blink, rest or fall asleep, so that it never says things I did not mean.

These criteria take precedence over earlier ones where they differ.

#### Acceptance Criteria

1. WHEN a Selection completes, THE Board SHALL NOT select the same Zone again until the look has left that Zone for longer than the Flicker_Grace_Period, however long the look lasts.
2. WHILE the eyes are closed in Gaze_Mode, THE Board SHALL freeze Dwell_Progress: it neither grows nor resets.
3. WHEN the face is lost, THE Board SHALL reset Dwell_Progress to zero at once, with no grace.
4. WHILE the eyes are closed in Blink_Mode, THE Board SHALL hold the Planchette on the Zone where the closure began.
5. WHEN the eyes open after a closure of 400 ms or more and under 1000 ms, THE Board SHALL report a Deliberate_Closure; from 1000 ms up to 5000 ms, a Long_Closure; over 5000 ms, nothing, because the person may be asleep.
6. WHEN a Long_Closure occurs in either camera mode, THE Board SHALL go back one step and SHALL NOT select.
7. WHEN an estimated gaze point falls up to 0.35 outside the Board, THE Board SHALL treat it as the nearest Zone, and beyond that as looking away.
8. WHILE a Zone is being looked at, THE Board SHALL require the gaze to cross its edge by 0.04 before leaving it.
9. THE Board SHALL learn how closed a person's open eyes look, and SHALL set the blink thresholds above it, so that drooping lids are never read as a closure.
10. WHEN the clock stops for more than 500 ms, as in a hidden tab, THE Board SHALL NOT count the gap as a look.
11. WHEN calibration is checked, THE Board SHALL test the middle as well as the six zones, on looks it did not learn from, by the same rule the live board uses.
12. IF one part of the interface fails, THEN THE Board and its bell SHALL keep working.

### Requirement 21: What Changed While Building

These replace earlier criteria. They are kept apart so the first plan can still be read.

1. THE Board SHALL show the privacy and not-a-medical-device notice on the welcome screen at every visit, in place of a one-time dialog (19.1 to 19.5). A notice that is dismissed once by one carer is never seen by the next.
2. THE Board SHALL accept keys 1 to 6 and Escape in every mode, in place of a separate keyboard mode (17.4, 17.5, 18.4).
3. WHILE the face is lost, THE Board SHALL stop all camera selections at once, in place of after 5 seconds (15.5).
4. THE Board SHALL word camera problems as what happened and what to do next (15.1 to 15.4, 16.6).
5. THE Board SHALL use only voices that run on the device, because online voices send the message to a server (9, 16).
6. THE Board SHALL offer a Rest button that stops every selection until someone carries on.

### Requirement 22: Tracking In Real Rooms

Added after the first real person tried the board, with glasses, in a dim room. Gaze and blinking both failed.

1. THE Board SHALL learn gaze from what the eyes look like, not only from where the iris seems to be, so that a reflection on glasses does not hide it. This replaces 13.2.
2. THE Board SHALL learn in two rounds, test on a third, and let the person add rounds that build on what it knows.
3. THE Board SHALL learn a person's closed eyes by asking them to close them twice, and SHALL use that in place of fixed thresholds.
4. WHILE the face is missing for less than 450 ms, THE Board SHALL pause a look, in place of resetting it at once (20.3).
5. IF a person blinks three times within 4 seconds without choosing in Blink_Mode, THEN THE Board SHALL tell them to keep their eyes closed for longer.
6. THE Board SHALL say what would help before a lesson begins: distance, position or light.
