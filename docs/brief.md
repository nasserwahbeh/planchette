# Planchette: product brief

This is the input given to Kiro. The steering files, spec, hooks and review agent in `.kiro/` were generated from it.

## One sentence

A talking board for people who cannot speak: look at a group of letters, look again, and the planchette spells what you mean and says it aloud.

## Who it is for

People who understand everything but cannot speak or type: some people with ALS, brainstem stroke, or a breathing tube. Today many of them use an E-tran board, a sheet of clear plastic printed with letters. A helper holds it up and reads the person's eyes. It is cheap and it works, but it needs a trained helper. Dedicated eye trackers remove the helper and cost a lot. Planchette needs a laptop with a webcam.

## The core idea: 36 signs in two looks

A webcam cannot reliably tell which of 36 small keys someone is looking at. It has a much better chance of telling which of six large areas they are looking at. So:

- The board has six zones: three across the top, three across the bottom. The middle is a resting place where looking does nothing.
- Each zone holds a cluster of six signs, laid out three by two, in the same shape as the board.
- First look: choose a cluster. Its six signs spread out to the six zones.
- Second look: choose the sign. A sign's place inside its cluster is the place it spreads to, so people can plan the second look before making the first.

Zones, in order: 0 top left, 1 top centre, 2 top right, 3 bottom left, 4 bottom centre, 5 bottom right.

Clusters, each listed in zone order:

| Zone | Signs |
| --- | --- |
| 0 | A B C D E F |
| 1 | G H I J K L |
| 2 | M N O P Q R |
| 3 | S T U V W X |
| 4 | Y, Z, space, YES, NO, delete |
| 5 | whisper 1, whisper 2, whisper 3, whisper 4, bell, speak |

- "Whispers" are predicted words. Choosing one completes the current word and adds a space.
- "Bell" rings a loud bell to call someone. It never changes the message.
- "Speak" says the message aloud and starts a new one.
- YES and NO are spoken immediately. They never change the message.

## Four ways to use it

1. **Gaze**: hold a look on a zone until the ring around the planchette burns down.
2. **Blink**: the planchette moves by itself from zone to zone. Close your eyes to stop it.
3. **Pointer**: mouse, touch, or a head-tracking mouse. Hover to dwell, or click to choose at once.
4. **Keyboard**: keys 1 to 6 choose a zone. Escape goes back.

In gaze mode, closing the eyes for a long moment goes back one step.

## Rules that must never break

1. Looking at the middle, looking away, or losing the face never selects anything.
2. One continuous look makes at most one selection, then there is a short rest before the next can begin.
3. The bell, YES and NO never change the message.
4. Delete undoes exactly the last sign or whisper. Delete on an empty message does nothing.
5. Every one of the 36 signs is reachable in exactly two selections from the start.
6. Camera frames never leave the device and are never stored. There is no server.
7. An ordinary blink never counts as a command.
8. It is not a medical device, and the app says so.

## Technical shape

- TypeScript, strict, built with Vite. React for the interface. No backend.
- MediaPipe Face Landmarker, hosted with the app, gives iris positions, eye-look and blink scores, and head pose.
- `src/core/` is pure TypeScript with no DOM, no React, no timers and no clock: time is always passed in. That is what makes it testable with properties.
- Tests: Vitest and fast-check for the core, Playwright for the real app.

### Core modules

- `board.ts`: zones, clusters, sign types, and zone geometry in 0..1 coordinates.
- `speller.ts`: pure reducer. State is the stage (choosing a cluster or a sign), the message as a list of entries, and effects to perform (say, ring).
- `dwell.ts`: turns a timed stream of "zone or nothing" into progress and selections, with a short grace period for flicker and a rest after each selection.
- `scan.ts`: blink mode. Which zone the planchette is over at a given time, and what an eye closure selects.
- `blink.ts`: turns a timed stream of eye-closed scores into ordinary blinks, deliberate closures and long closures.
- `filter.ts`: One Euro filter for steadying gaze.
- `calibration.ts`: standardised ridge regression from eye features to board coordinates, plus a held-out check per zone.
- `whispers.ts`: word prediction from a built-in ranked word list, starter word pairs and the person's own words.
