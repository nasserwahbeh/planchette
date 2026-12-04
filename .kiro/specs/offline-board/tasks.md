# Tasks: Offline Board

## Specification
- [x] Write requirements.md with EARS criteria
- [x] Write design.md with architecture and strategy
- [x] Write tasks.md with checkboxes

## Implementation

### Service Worker
- [x] Create `src/offline/service-worker.ts`
- [x] Add web worker reference directive
- [x] Define `CACHE_NAME` and `PAGE_PATHS` constants
- [x] Implement `install` handler with `skipWaiting()`
- [x] Implement `activate` handler: delete old caches, claim clients
- [x] Implement `networkFirstPageFallback` strategy
- [x] Implement `cacheFirstNetworkFallback` strategy
- [x] Implement `fetch` handler with routing logic
- [x] Implement `message` handler for `CACHE_RESOURCES`

### Registration
- [x] Create `src/offline/register.ts`
- [x] Export `registerOffline()` function
- [x] Guard with production check and service worker support
- [x] Register service worker relative to `document.baseURI`
- [x] Post loaded resources after registration ready
- [x] Extract resources from `performance.getEntriesByType('resource')`

### Integration
- [x] Update `vite.config.ts` with service worker build config
- [x] Add service worker to rollup inputs
- [x] Configure `entryFileNames` to emit without hash
- [x] Call `registerOffline()` from `src/main.tsx`

### Testing
- [x] Create `tests/e2e/offline.test.ts`
- [x] Wait for service worker ready
- [x] Wait for cache to contain page
- [x] Set browser offline
- [x] Reload page
- [x] Choose pointer input
- [x] Spell "HI" with zones 2 2 2 3

## Verification
- [ ] Run `pnpm check`
- [ ] Run `pnpm exec playwright test offline`
- [ ] Confirm all checks pass
