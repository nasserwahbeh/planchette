import * as fc from 'fast-check';

/** `pnpm test:deep` runs every property many more times than a normal save does. */
const runs = Number(process.env['PROPERTY_RUNS'] ?? 100);

fc.configureGlobal({ numRuns: runs });
