# Design: Offline Board

## Architecture

```
src/main.tsx
    └─> registerOffline() (production only)
            └─> registers dist/service-worker.js

Service Worker
    ├─> install: wait for activation
    ├─> activate: delete old caches, claim clients
    ├─> fetch: network-first for pages, cache-first for assets
    └─> message: store resources on demand
```

## Files

### `src/offline/service-worker.ts`

- Standalone web worker context with `/// <reference lib="webworker" />`
- Exports nothing (service worker global scope)
- Constants:
  - `CACHE_NAME`: versioned cache identifier
  - `PAGE_PATHS`: navigations to handle with network-first
- Event handlers:
  - `install`: `skipWaiting()`
  - `activate`: delete old caches, `clients.claim()`
  - `fetch`: routing logic for GET same-origin requests
  - `message`: handle `CACHE_RESOURCES` command from page
- Strategy functions:
  - `networkFirstPageFallback`: try network, fall back to cached page
  - `cacheFirstNetworkFallback`: serve from cache or fetch and cache

### `src/offline/register.ts`

- Export: `registerOffline(): Promise<void>`
- Guards: production mode, service worker support
- Resolves service worker URL relative to `document.baseURI`
- After registration and ready, posts loaded resources to worker
- Uses `performance.getEntriesByType('resource')` to collect URLs

### Build configuration

- Vite `build.rollupOptions.input`: add `'service-worker': './src/offline/service-worker.ts'`
- Vite `build.rollupOptions.output.entryFileNames`: emit service worker without hash
- Keep all other files with their content hashes

## Caching Strategy

| Resource Type | Strategy | Rationale |
|--------------|----------|-----------|
| Page (/, /index.html) | Network first, cached fallback | Fresh content when online, resilience when offline |
| Hashed assets (JS, CSS) | Cache first | Immutable by hash, safe to serve stale |
| Fonts | Cache first | Static, rarely change |
| MediaPipe (wasm, models) | Cache first | Large, immutable for a given version |

## Flow

1. First visit: page loads, registers service worker
2. Service worker activates, claims clients
3. Page sends loaded resource list to worker
4. Worker caches all same-origin resources
5. Subsequent visits: service worker intercepts fetches
6. Offline: page navigation uses cached version, assets from cache

## Type Safety

- Use `instanceof FetchEvent` to narrow event types
- Use `caches`, `clients`, `self` from web worker global scope
- No type assertions; rely on control flow narrowing

## Changes after review

- A page is recognised by `request.mode === 'navigate'`, not by its path. The app lives in a folder on GitHub Pages, so its path is not `/`.
- The page itself is stored on the first visit. It is not in the list of loaded resources.
- Only caches whose name starts with `planchette-` are deleted. Other sites can share the origin on github.io.
- Stored files are matched without the `Vary` header, which made the page and the worker miss each other's copies.
