/** Eye pictures are this size, levelled so the eye corners lie on one line. One byte per pixel. */
export const EYE_WIDTH = 64;
export const EYE_HEIGHT = 40;

const CELL = 8;
const DIRECTIONS = 8;
const COLUMNS = EYE_WIDTH / CELL;
const ROWS = EYE_HEIGHT / CELL;
const EDGE_FLOOR = 1.25;

const THUMBNAIL_COLUMNS = 16;
const THUMBNAIL_ROWS = 10;
const THUMBNAIL_LEFT = 4;
const THUMBNAIL_TOP = 4;
const THUMBNAIL_WIDTH = 56;
const THUMBNAIL_HEIGHT = 32;
const CONTRAST_FLOOR = 4;

const EDGE_LENGTH = COLUMNS * ROWS * DIRECTIONS;
const THUMBNAIL_LENGTH = THUMBNAIL_COLUMNS * THUMBNAIL_ROWS;
const BLUR = [0.25, 0.5, 0.25];

/** Numbers in one eye's description: edges first, then a small contrast-levelled picture. */
export const EYE_DESCRIPTION = { edges: EDGE_LENGTH, thumbnail: THUMBNAIL_LENGTH } as const;

/** One grey picture of an eye, row by row. */
export type EyePicture = ArrayLike<number>;

const clampIndex = (index: number, length: number) => Math.min(Math.max(index, 0), length - 1);

function getPixel(picture: EyePicture, x: number, y: number): number {
    const row = clampIndex(y, EYE_HEIGHT);

    return picture[row * EYE_WIDTH + clampIndex(x, EYE_WIDTH)] ?? 0;
}

/** A small blur, so sensor noise does not turn into edges. */
function soften(picture: EyePicture): Float32Array {
    const softened = new Float32Array(EYE_WIDTH * EYE_HEIGHT);

    for (let y = 0; y < EYE_HEIGHT; y += 1) {
        for (let x = 0; x < EYE_WIDTH; x += 1) {
            let total = 0;

            BLUR.forEach((weightY, row) => {
                BLUR.forEach((weightX, column) => {
                    total += weightY * weightX * getPixel(picture, x + column - 1, y + row - 1);
                });
            });

            softened[y * EYE_WIDTH + x] = total;
        }
    }

    return softened;
}

/** How strong the edges are in each direction, cell by cell. Light level drops out. */
function describeEdges(picture: EyePicture): Float32Array {
    const soft = soften(picture);
    const cells = new Float32Array(EDGE_LENGTH);

    for (let y = 0; y < EYE_HEIGHT; y += 1) {
        for (let x = 0; x < EYE_WIDTH; x += 1) {
            const across = getPixel(soft, x + 1, y) - getPixel(soft, x - 1, y);
            const down = getPixel(soft, x, y + 1) - getPixel(soft, x, y - 1);
            const strength = Math.hypot(across, down);
            const turn = (Math.atan2(down, across) / (2 * Math.PI) + 1) % 1;
            const position = turn * DIRECTIONS;
            const first = Math.floor(position) % DIRECTIONS;
            const share = position - Math.floor(position);
            const start = (Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL)) * DIRECTIONS;
            const second = start + ((first + 1) % DIRECTIONS);

            cells[start + first] = (cells[start + first] ?? 0) + strength * (1 - share);
            cells[second] = (cells[second] ?? 0) + strength * share;
        }
    }

    return levelCells(cells.map((strength) => strength / (CELL * CELL)));
}

/** Divides each cell by the strength around it, so a dim eye and a bright one look alike. */
function levelCells(cells: Float32Array): Float32Array {
    const power = new Float32Array(COLUMNS * ROWS);

    cells.forEach((strength, index) => {
        const cell = Math.floor(index / DIRECTIONS);
        power[cell] = (power[cell] ?? 0) + strength * strength;
    });

    return cells.map((strength, index) => {
        const cell = Math.floor(index / DIRECTIONS);
        const cellRow = Math.floor(cell / COLUMNS);
        const cellColumn = cell % COLUMNS;
        let around = 0;

        BLUR.forEach((weightY, row) => {
            BLUR.forEach((weightX, column) => {
                const nearRow = clampIndex(cellRow + row - 1, ROWS);
                const nearColumn = clampIndex(cellColumn + column - 1, COLUMNS);
                around += weightY * weightX * (power[nearRow * COLUMNS + nearColumn] ?? 0);
            });
        });

        return strength / (Math.sqrt(around) + EDGE_FLOOR);
    });
}

function describeThumbnail(picture: EyePicture): Float32Array {
    const thumbnail = new Float32Array(THUMBNAIL_LENGTH);
    const cellWidth = THUMBNAIL_WIDTH / THUMBNAIL_COLUMNS;
    const cellHeight = THUMBNAIL_HEIGHT / THUMBNAIL_ROWS;
    const getOverlap = (pixel: number, start: number, size: number) =>
        Math.max(0, Math.min(pixel + 1, start + size) - Math.max(pixel, start));
    let total = 0;
    let totalOfSquares = 0;

    for (let y = 0; y < THUMBNAIL_HEIGHT; y += 1) {
        for (let x = 0; x < THUMBNAIL_WIDTH; x += 1) {
            const value = getPixel(picture, x + THUMBNAIL_LEFT, y + THUMBNAIL_TOP);
            total += value;
            totalOfSquares += value * value;
        }
    }

    const count = THUMBNAIL_WIDTH * THUMBNAIL_HEIGHT;
    const average = total / count;
    const contrast = Math.sqrt(Math.max(totalOfSquares / count - average * average, 0));

    for (let row = 0; row < THUMBNAIL_ROWS; row += 1) {
        for (let column = 0; column < THUMBNAIL_COLUMNS; column += 1) {
            const left = column * cellWidth;
            const top = row * cellHeight;
            let sum = 0;

            for (let y = Math.floor(top); y < Math.ceil(top + cellHeight); y += 1) {
                for (let x = Math.floor(left); x < Math.ceil(left + cellWidth); x += 1) {
                    sum +=
                        getOverlap(x, left, cellWidth) *
                        getOverlap(y, top, cellHeight) *
                        getPixel(picture, x + THUMBNAIL_LEFT, y + THUMBNAIL_TOP);
                }
            }

            thumbnail[row * THUMBNAIL_COLUMNS + column] =
                (sum / (cellWidth * cellHeight) - average) / (contrast + CONTRAST_FLOOR);
        }
    }

    return thumbnail;
}

/** Describes what an eye looks like. It never has to find the iris, so a reflection cannot hide it. */
export function describeEye(picture: EyePicture): Float32Array {
    const description = new Float32Array(EDGE_LENGTH + THUMBNAIL_LENGTH);

    description.set(describeEdges(picture));
    description.set(describeThumbnail(picture), EDGE_LENGTH);

    return description;
}

/** Gives numbers from 0 to 1, one at a time. */
export type RandomSource = () => number;

const REFLECTION_CHANCE = 0.6;
const MAX_SHIFT = 1.5;

/**
 * A copy of an eye with a screen reflection that was not there, and slightly moved and relit.
 * Learning from these teaches the board to look past the glare on someone's glasses.
 */
export function imagineReflection(picture: EyePicture, random: RandomSource): Float32Array {
    const between = (low: number, high: number) => low + (high - low) * random();
    const shiftX = between(-MAX_SHIFT, MAX_SHIFT);
    const shiftY = between(-MAX_SHIFT, MAX_SHIFT);
    const brightness = between(0.8, 1.2);
    const hasReflection = random() < REFLECTION_CHANCE;
    const center = { x: between(12, 52), y: between(10, 28) };
    const radius = { x: between(3, 10), y: between(2, 5) };
    const glow = between(120, 255);
    const cover = hasReflection ? between(0.4, 0.9) : 0;
    const wholeX = Math.floor(shiftX);
    const wholeY = Math.floor(shiftY);
    const partX = shiftX - wholeX;
    const partY = shiftY - wholeY;

    return Float32Array.from({ length: EYE_WIDTH * EYE_HEIGHT }, (_, index) => {
        const x = index % EYE_WIDTH;
        const y = Math.floor(index / EYE_WIDTH);
        const left = x + wholeX;
        const top = y + wholeY;
        const value =
            (1 - partY) *
                ((1 - partX) * getPixel(picture, left, top) +
                    partX * getPixel(picture, left + 1, top)) +
            partY *
                ((1 - partX) * getPixel(picture, left, top + 1) +
                    partX * getPixel(picture, left + 1, top + 1));
        const distance = Math.hypot((x - center.x) / radius.x, (y - center.y) / radius.y);
        const shine = cover * Math.min(Math.max((1.25 - distance) / 0.5, 0), 1);

        return Math.min((value * (1 - shine) + glow * shine) * brightness, 255);
    });
}
