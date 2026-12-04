# Requirements: Offline Board

## EARS Criteria

**WHEN** the user visits Planchette for the first time
**AND** all required resources have loaded
**THEN** the board **SHALL** store those resources for offline use.

**WHEN** the user has visited Planchette at least once
**AND** the network is unavailable
**THEN** the board **SHALL** continue to work using cached resources.

**WHEN** the service worker activates
**THEN** it **SHALL** delete caches from previous versions.

**WHEN** a resource is requested
**AND** it is from a different origin
**THEN** the service worker **SHALL NOT** cache it.

**WHEN** a page navigation is requested
**THEN** the service worker **SHALL** try the network first
**AND** fall back to the cached page if the network fails.

**WHEN** an asset is requested (hashed files, fonts, MediaPipe resources)
**THEN** the service worker **SHALL** serve it from cache if present
**AND** cache it after a successful network response otherwise.

## Constraints

- No new dependencies
- TypeScript only, no hand-written JavaScript
- Camera frames never leave the device (already satisfied by existing architecture)
- Service worker only handles same-origin GET requests
- Service worker built as `dist/service-worker.js` without hash
- Registration only in production when service workers are supported
- URL resolution relative to `document.baseURI` for subfolder hosting

## Success Criteria

- First visit stores all loaded resources
- Subsequent visits work without network
- E2E test passes: offline reload allows spelling "HI"
- `pnpm check` passes
- No new package dependencies added
