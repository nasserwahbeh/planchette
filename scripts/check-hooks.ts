import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Kiro skips a hooks file it cannot read without saying so. This makes a broken one fail loudly. */
const HOOKS_DIRECTORY = '.kiro/hooks';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
    typeof value === 'object' && value !== null;

function checkHook(hook: unknown): void {
    if (
        !isRecord(hook) ||
        typeof hook['name'] !== 'string' ||
        typeof hook['trigger'] !== 'string' ||
        !isRecord(hook['action'])
    ) {
        throw new Error('A hook needs a name, a trigger and an action.');
    }

    if (typeof hook['matcher'] === 'string') {
        new RegExp(hook['matcher']);
    }
}

for (const name of readdirSync(HOOKS_DIRECTORY)) {
    const path = join(HOOKS_DIRECTORY, name);

    try {
        const file: unknown = JSON.parse(readFileSync(path, 'utf8'));

        if (!isRecord(file) || file['version'] !== 'v1' || !Array.isArray(file['hooks'])) {
            throw new Error('Expected version "v1" and a list of hooks.');
        }

        file['hooks'].forEach(checkHook);
    } catch (error) {
        console.error(`${path}: ${error instanceof Error ? error.message : String(error)}`);
        process.exitCode = 1;
    }
}
