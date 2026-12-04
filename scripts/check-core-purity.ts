import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CORE_DIRECTORY = 'src/core';
const FORBIDDEN =
    /\b(document|window|navigator|localStorage|setTimeout|setInterval|requestAnimationFrame|Date\.now|performance\.now|Math\.random)\b|new Date\(|from ['"](react|react-dom|@mediapipe)/;

const violations = readdirSync(CORE_DIRECTORY)
    .filter((name) => name.endsWith('.ts'))
    .flatMap((name) =>
        readFileSync(join(CORE_DIRECTORY, name), 'utf8')
            .split('\n')
            .flatMap((line, index) =>
                FORBIDDEN.test(line)
                    ? [`${CORE_DIRECTORY}/${name}:${index + 1} ${line.trim()}`]
                    : [],
            ),
    );

if (violations.length > 0) {
    console.error(
        `src/core must stay pure: pass time and randomness in.\n${violations.join('\n')}`,
    );
    process.exitCode = 1;
}
