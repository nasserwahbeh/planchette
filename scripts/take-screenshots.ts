import { chromium } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Pictures for the README and the project page. Run `pnpm preview --port 4173` first. */
const ADDRESS = 'http://localhost:4173';
const FOLDER = 'docs/images';
const SIZE = { width: 1500, height: 1000 };

const browser = await chromium.launch();

async function open(choice?: RegExp): Promise<Page> {
    const context = await browser.newContext({ viewport: SIZE });
    const page = await context.newPage();
    await page.goto(ADDRESS);
    await page.waitForTimeout(800);

    if (choice) {
        await page.getByRole('button', { name: choice }).click();
        await page.waitForTimeout(600);
    }

    return page;
}

async function hoverZone(page: Page, zone: number, milliseconds: number) {
    await page.locator(`.zone[data-zone="${zone - 1}"]`).hover();
    await page.waitForTimeout(milliseconds);
}

async function press(page: Page, zones: string) {
    for (const zone of zones) {
        await page.keyboard.press(zone);
    }
}

const save = (page: Page, name: string) => page.screenshot({ path: `${FOLDER}/${name}.png` });

const welcome = await open();
await save(welcome, '1-welcome');

const board = await open(/Use a pointer/);
await press(board, '616162');
await hoverZone(board, 3, 820);
await save(board, '2-first-look');

await press(board, '3');
await hoverZone(board, 4, 780);
await save(board, '3-second-look');

const whispers = await open(/Use a pointer/);
await press(whispers, '61616');
await hoverZone(whispers, 1, 720);
await save(whispers, '4-whispers');

const daylight = await open(/Use a pointer/);
await press(daylight, '6161');
await daylight.getByRole('button', { name: 'Settings' }).click();
await daylight.getByRole('switch', { name: 'Daylight board' }).click();
await daylight.waitForTimeout(500);
await save(daylight, '5-daylight-settings');

await browser.close();
