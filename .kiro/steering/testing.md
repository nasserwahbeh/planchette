---
inclusion: fileMatch
fileMatchPattern: 'tests/**/*.ts'
---

# Testing Strategy

## Tools

- Vitest for test runner
- fast-check for property-based testing

## Property-based tests

One property test per numbered rule from the product brief. Each property test must name the requirement it validates in a comment:

```typescript
// Validates: Requirement 2.3
```

## Import structure

Tests import from `src/core`, not from React components or the UI layer.

## Coverage

Each rule that must never break gets at least one property test validating it holds across generated inputs.
