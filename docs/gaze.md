# How well the gaze tracking works

The first version measured where the iris sits in the eye. It passed every simulated test. Then the first real person tried it, with glasses that reflected the screen, in a dim room. Most areas scored 0%.

So the next version was chosen on real footage: [MPIIFaceGaze](https://datasets.d2.mpi-inf.mpg.de/MPIIGaze/MPIIFaceGaze.zip), 15 people using their own laptops over weeks. It is for research only, so it is not in this repository, and nothing the app ships was trained on it. The app learns from one person, on their own device.

## One frame, seven places

For each person and day the code learned from 60 looks and was tested on the others. Looks close to a border between areas were left out.

| Method | Right |
| --- | --- |
| Iris position (first version's measurements) | 65% |
| A gaze network trained on other people (MobileGaze), with head pose | 46% |
| Intel `gaze-estimation-adas-0002`, best inner layer | 77% |
| **What the eyes look like, learned per person (shipped)** | **85%** |

The first three come from prototypes. The last is `scripts/benchmark-gaze.ts`, which runs the shipped code.

| Shipped code, same people | Right | Wrong area |
| --- | --- | --- |
| As recorded | 85% | 7% |
| Simulated dim, noisy, low-quality camera | 76% | 11% |
| Simulated harsh reflections, different in every frame | 61% | 19% |

## The whole app

The real app was also run with a fake webcam that showed these people looking where the light was. Five people made 14 choices each, on frames the app had not learned from. 54 of 70 were right, 2 were wrong, and 14 were not made within 6 seconds. A sixth run crashed in the test setup and has no result.

## What did not help

- Correcting drift from the person's own choices. Simulated over a day it changed nothing, or made things worse.
- Adding Intel's 7.5 MB network. It gained about one point.

## What is still weak

Learning from the first looks of a day and testing on the rest of it gave 68%. People move and the light changes. That is why the board can add a round at any time.
