# Planchette

**A talking board for people who cannot speak. Spell with your eyes, using only a webcam.**

[Try it](https://nasserwahbeh.github.io/planchette/) · Kiroween 2026, Costume Contest

![The board in use. A bone planchette glows over the letters M to R while its ring burns down.](docs/images/2-first-look.png)

Some people understand everything and cannot say a word: some people with ALS, after a brainstem stroke, or with a breathing tube. Many of them spell with their eyes on a sheet of clear plastic printed with letters, while a helper holds it up and reads. When the helper leaves, so does their voice.

Planchette is that board without the helper. It borrows the look of a séance board, and gives every haunted part a job.

| On the board | What it does |
| --- | --- |
| The planchette glides to a letter | Shows where the board thinks you are looking |
| A ring burns around its lens | Shows how long you still need to hold the look |
| Whispers | Suggest words, so a sentence takes far fewer looks |
| The planchette moves by itself | Blink mode: close your eyes to stop it |
| The séance bell | Calls someone from the next room |

## How it works

**36 signs in two looks.** A webcam cannot tell which of 36 small keys you are looking at. It has a much better chance with six large areas. So you look at a group of six signs, the group spreads out across the board, and you look again. A sign's place inside its group is the place it spreads to, so you can plan both looks at once. The middle of the board is for resting: looking there does nothing.

**Four ways to choose.** Hold a look. Close your eyes. Use a mouse, touch or head mouse. Or press keys `1` to `6`, with `Esc` to go back. In blink mode the space bar works as a single switch.

**It checks itself.** The planchette visits seven places twice. The second visit tests what the first one taught, and the board tells you plainly if it is unsure of your eyes.

**It stays in the room.** The face model runs in the browser. There is no server and no account, and the page is not allowed to contact any other site. After one visit it also works without internet, and eye or blink mode does too once the camera has been used online.

## Rules that must never break

1. Looking at the middle, looking away, or losing the face never selects anything.
2. One long stare never chooses twice.
3. The bell, YES and NO never change the message.
4. One delete undoes one letter or one whisper.
5. Every sign is exactly two looks away.
6. Camera frames never leave the device and are never stored.
7. An ordinary blink is never a command.

Rules 1 to 5 and 7 are property-based tests, which attack the board with random eyes. Rule 6 is checked in a real browser.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer and [pnpm](https://pnpm.io) 10.

```sh
pnpm install
pnpm dev
```

| Command | What it does |
| --- | --- |
| `pnpm check` | Types, lint, formatting, the purity rule, unit and property tests |
| `pnpm test:deep` | Every property 5,000 times |
| `pnpm e2e` | The production build in a real browser, with WCAG 2.2 AA scans (run `pnpm exec playwright install chromium` once) |
| `pnpm build` | The static site, in `dist` |
| `pnpm exec tsx scripts/measure-looks.ts` | How many looks everyday messages take |

On ten everyday messages I wrote for the test, whispers cut the looks from 380 to 160. That assumes someone who never makes a mistake and takes every useful word, so treat it as a best case.

## How it was built

Planchette was built in December 2026 with the **Kiro CLI**, with **Claude Code** working alongside it.

| Kiro feature | Where | What it did |
| --- | --- | --- |
| Specs | [`.kiro/specs`](.kiro/specs) | Turned [one page of rules](docs/brief.md) into requirements, a design with 24 correctness properties, and tasks. A second, smaller spec covers working offline. |
| Steering | [`.kiro/steering`](.kiro/steering) | Product rules, the "core has no clock" rule, house style and how to write property tests. Two load always, two only for matching files. |
| Hooks | [`.kiro/hooks`](.kiro/hooks) | On every save in `src/core`: fail on clocks, randomness or DOM, then run the property tests. Formatting is a hook too, so it costs no model time. A typo kept this file from loading for most of the build, so the same checks were run by hand. `pnpm check` now fails if a hooks file is broken. |
| Custom agent | [`.kiro/agents/care-reviewer.md`](.kiro/agents/care-reviewer.md) | Reviews the app as someone who can only move their eyes, and as their tired carer. |

Kiro generated the steering, specs, review agent, first hooks, the eight core modules with their property tests, the settings sheet and offline support. Claude Code wrote the brief, the camera, session and board code and the end-to-end tests, and reviewed and reworked what Kiro made. [`review-core.md`](.kiro/specs/talking-board/review-core.md) is one of those reviews, kept as it was handed back to Kiro.

The layout of the code:

```
src/core       Pure rules: board, speller, dwell, blink, scan, calibration, whispers
src/tracking   Camera and face model to eye measurements
src/session    One conversation: every way of choosing follows the same rules
src/ui         The board, the planchette, the screens
src/offline    Service worker
```

## What it is not

- **Not a medical device.** Keep the usual call button within reach.
- **Not yet tested with the people it is for.** The gaze pipeline has been tested with simulated readings, and with the real face model watching a doctored portrait. That shows the pieces work together. It does not show how well it works for someone with ALS. That needs them, and a speech therapist.
- **Only as good as the light.** Glasses, dim rooms and a low camera make gaze harder to read. Blink mode asks much less of the camera.
- **English only**, and tested in Chromium browsers only.

## Licence

[MIT](LICENSE). Third-party work is listed in [THIRD_PARTY.md](THIRD_PARTY.md).
