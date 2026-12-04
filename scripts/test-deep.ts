import { spawnSync } from 'node:child_process';

const PROPERTY_RUNS = '5000';

const result = spawnSync('pnpm', ['exec', 'vitest', 'run', '--testTimeout=120000'], {
    env: { ...process.env, PROPERTY_RUNS },
    shell: true,
    stdio: 'inherit',
});

process.exitCode = result.status ?? 1;
