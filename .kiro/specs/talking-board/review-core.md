# Review of the first core pass

Found by reading the code against requirements.md and docs/brief.md. Each fix needs a test that fails on the old code.

## board.ts

1. Clusters 3, 4 and 5 are wrong. The table in docs/brief.md is the contract: zone 3 is S T U V W X; zone 4 is Y, Z, space, YES, NO, delete; zone 5 is whisper 0 to 3, bell, speak.
2. The middle is the whole band from y 0.36 to 0.64, full width. `isInMiddle` must agree with `getZoneAt` and `getZoneBounds`. Remove MIDDLE_BORDER.
3. A point more than 0.35 outside the board on either axis is looking away: null (20.7). Today it is clamped to a zone.
4. Stickiness does nothing: it compares the distance to the zone centre with 0.04. Keep `current` while the clamped point is inside its bounds grown by 0.04 on every side (20.8).

## speller.ts

5. YES, NO, bell, and delete on an empty message must return to choosing a cluster. Today the person is stuck in the second look.
6. Speak says the message and starts a new one: the message becomes empty. Speaking an empty or all-space message says nothing. Trim what is said.
7. A whisper adds one entry, not a word plus a space. Put the trailing space inside `messageToString`: a word entry reads as its value followed by a space. Then one delete undoes one whisper (rule 4). A space chosen right after a word entry adds nothing.
8. `getPreviousWord`: the last finished word, whether finished by a space or by being a whisper. Null at the start.

## dwell.ts

9. Looking at the middle, or at another zone, must count as a flicker until `flickerGrace` has passed. Progress is kept, not grown, during the flicker, and lost after it. Today the middle wipes progress at once.
10. The latch must go on counting time away during the rest period, and it must never delay a different zone: looking at B after choosing A starts B as soon as the rest ends.
11. Losing the face resets progress but keeps the latch, so a stare that flickers to lost and back cannot choose twice.

## blink.ts

12. Exactly 5000 ms is still a long closure. Asleep is over 5000 ms.

## whispers.ts

13. With no previous word and no partial word, use the followers of `''`.
14. Followers of the previous word keep their listed order. Do not call `indexOf` inside the loop over the ranked words.

## All files

15. Property tests must feed time in small steps of 16 to 50 ms, as a camera does, not one jump.
16. No type assertions, no non-null assertions, `import type` for types, constants above their first use, imports without `.js`. `pnpm check` must pass.
