import type { StoreFilesMessage } from './messages';

/** Keeps the board working when the network drops. One visit is enough. */
export async function registerOffline(): Promise<void> {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
        return;
    }

    try {
        await navigator.serviceWorker.register(new URL('service-worker.js', document.baseURI));

        const { active } = await navigator.serviceWorker.ready;
        const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
        const message: StoreFilesMessage = {
            kind: 'store-files',
            urls: [...new Set([document.baseURI, ...loaded])],
        };

        active?.postMessage(message);
    } catch {
        // Private windows may refuse a worker. The board works the same, only not offline.
    }
}
