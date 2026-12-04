import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const SERVICE_WORKER = 'service-worker';

export default defineConfig({
    // Relative, so the build works in any folder, such as a project page on GitHub.
    base: './',
    plugins: [react()],
    build: {
        target: 'es2022',
        rolldownOptions: {
            input: { index: 'index.html', [SERVICE_WORKER]: 'src/offline/service-worker.ts' },
            output: {
                // A worker can only look after pages beside or below it, so it sits at the root.
                entryFileNames: ({ name }) =>
                    name === SERVICE_WORKER ? '[name].js' : 'assets/[name]-[hash].js',
            },
        },
    },
    test: {
        setupFiles: ['tests/setup.ts'],
        testTimeout: 60_000,
        include: ['tests/{core,session}/**/*.test.ts'],
    },
});
