/** Sent by the page once the worker is ready: everything it loaded before there was a worker. */
export interface StoreFilesMessage {
    readonly kind: 'store-files';
    readonly urls: readonly string[];
}

export function isStoreFilesMessage(value: unknown): value is StoreFilesMessage {
    return (
        typeof value === 'object' &&
        value !== null &&
        'kind' in value &&
        value.kind === 'store-files' &&
        'urls' in value &&
        Array.isArray(value.urls) &&
        value.urls.every((url) => typeof url === 'string')
    );
}
