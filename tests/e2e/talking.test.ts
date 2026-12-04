import { expect, test } from '@playwright/test';

import { BoardPage } from './board';

test('spells a word in two looks a letter, then speaks and starts again', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);

    await board.press('22');
    await board.press('23');
    await expect(board.message).toHaveText('HI');

    await board.press('66');
    await expect(board.hint).toHaveText('HI');
    await expect(board.message).toHaveCount(0);
});

test('a held pointer chooses once, and only once', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);

    await board.zone(1).hover();
    await expect(board.zone(1)).toHaveAccessibleName('A', { timeout: 3000 });

    await page.waitForTimeout(2500);
    await expect(board.zone(1)).toHaveAccessibleName('A');
    await expect(board.message).toHaveCount(0);
});

test('a whisper finishes the word, and one delete brings the letters back', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);

    await board.press('35');
    await board.press('66');
    await board.press('52');
    await board.press('56');
    await board.press('45');
    await board.press('11');
    await expect(board.message).toHaveText('WA');

    const whisper = await page.locator('.whispers li').first().textContent();
    await board.press('61');
    await expect(board.message).toHaveText(`${whisper ?? ''} `.trim());

    await board.press('56');
    await expect(board.message).toHaveText('WA');
});

test('yes, no and the bell leave the message alone', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);

    await board.press('11');
    await board.press('54');
    await board.press('55');
    await board.press('65');

    await expect(board.message).toHaveText('A');
});

test('in blink mode a single switch stops the moving planchette', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a blink/);

    await expect(page.locator('.sign[data-lit="true"]').first()).toHaveText('G', { timeout: 5000 });
    await page.keyboard.press('Space');
    await expect(board.zone(1)).toHaveAccessibleName('G');

    await page.keyboard.press('Escape');
    await expect(board.zone(1)).toHaveAccessibleName('A, B, C, D, E, F');
});

test('resting stops the board from choosing', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);

    await page.getByRole('button', { name: 'Rest' }).click();
    await board.zone(1).hover();
    await page.waitForTimeout(1800);
    await expect(board.zone(1)).toHaveAccessibleName('A, B, C, D, E, F');

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Close settings' }).click();
    await expect(page.getByText('Resting. Nothing will be chosen.')).toBeVisible();

    await page.getByRole('button', { name: 'Carry on' }).click();
    await board.zone(1).hover();
    await expect(board.zone(1)).toHaveAccessibleName('A', { timeout: 3000 });
});
