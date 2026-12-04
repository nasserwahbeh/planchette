---
inclusion: fileMatch
fileMatchPattern: 'src/**/*.{ts,tsx}'
---

# Code Style for src/

## Formatting

- Four spaces for indentation
- Semicolons required
- Single quotes for strings
- Braces on every `if`, `else`, `for`, `while`
- Blank line between logical blocks

## Naming

- Constants in SCREAMING_SNAKE_CASE at the top of the file
- Descriptive names for variables and functions

## Documentation

- JSDoc on all exports

## TypeScript

- No `any`
- No type assertions (`as`). Narrow types with guards instead.
- Prefer immutable data structures

## Comments

Few comments. The code explains itself. Use comments only when the reason behind a decision is not obvious from the code.
