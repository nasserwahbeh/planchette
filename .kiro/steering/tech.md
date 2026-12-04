---
inclusion: always
---

# Technical Stack

## Core technologies

- TypeScript, strict, built with Vite
- React for the interface
- MediaPipe Face Landmarker for iris positions, eye-look, blink scores, and head pose
- No backend, no server

## Commands

Use `pnpm` for all package operations:

- `pnpm dev` - development server
- `pnpm build` - type check and build
- `pnpm test` - run Vitest tests
- `pnpm typecheck` - run TypeScript compiler
- `pnpm lint` - run ESLint
- `pnpm format` - format with Prettier
- `pnpm e2e` - run Playwright tests
- `pnpm check` - run all checks (typecheck, lint, format:check, test)

## The src/core purity rule

`src/core/` is pure TypeScript with no DOM, no React, no timers and no clock. Time is always passed in as a parameter. This is what makes it testable with property-based tests.

Forbidden in src/core:
- DOM APIs
- React
- Timers (setTimeout, setInterval)
- Date.now, performance.now
- Math.random

## Privacy rule

Camera frames never leave the device and are never stored. There is no server.

## Language

No hand-written JavaScript. TypeScript only.
