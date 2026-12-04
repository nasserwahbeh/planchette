/// <reference lib="webworker" />

import { isStoreFilesMessage } from './messages';

declare const self: ServiceWorkerGlobalScope;

// Other sites can share this origin, as on github.io, so only caches with this prefix are ours.
const CACHE_PREFIX = 'planchette-';

// Change this when a file without a hash in its name changes, such as the face model.
const CACHE_NAME = `${CACHE_PREFIX}1`;

async function fetchAndStore(request: Request): Promise<Response> {
    const response = await fetch(request);

    if (response.status === 200) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
    }

    return response;
}

/** A page is always the newest one when there is a network. */
async function answerWithPage(request: Request): Promise<Response> {
    try {
        return await fetchAndStore(request);
    } catch (error) {
        const stored = await caches.match(request, { ignoreSearch: true, ignoreVary: true });

        if (stored) {
            return stored;
        }

        throw error;
    }
}

/** Every other file is either named after its contents or tied to the cache version. */
async function answerWithFile(request: Request): Promise<Response> {
    // The page and this worker ask for the same file with different headers. The file is the same.
    const stored = await caches.match(request, { ignoreVary: true });

    return stored ?? fetchAndStore(request);
}

async function deleteOldCaches(): Promise<void> {
    const names = await caches.keys();
    const old = names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME);

    await Promise.all(old.map((name) => caches.delete(name)));
}

async function storeFiles(urls: readonly string[]): Promise<void> {
    const ours = urls.filter((url) => new URL(url).origin === self.location.origin);

    await Promise.allSettled(ours.map((url) => answerWithFile(new Request(url))));
}

self.addEventListener('install', (event) => {
    event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
    event.waitUntil(Promise.all([deleteOldCaches(), self.clients.claim()]));
});

self.addEventListener('message', (event) => {
    if (isStoreFilesMessage(event.data)) {
        event.waitUntil(storeFiles(event.data.urls));
    }
});

self.addEventListener('fetch', (event) => {
    const { request } = event;

    if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
        return;
    }

    event.respondWith(
        request.mode === 'navigate' ? answerWithPage(request) : answerWithFile(request),
    );
});
