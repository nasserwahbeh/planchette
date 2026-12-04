import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    base: './',
    plugins: [react()],
    build: { target: 'es2022' },
    test: { setupFiles: ['tests/setup.ts'], include: ['tests/{core,session}/**/*.test.ts'] },
});
