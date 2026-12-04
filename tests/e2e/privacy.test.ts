import { expect, test } from '@playwright/test';

import { BoardPage } from './board';

test.use({
    launchOptions: {
        args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
});

test('the camera and the face model run without one request to anyone else', async ({ page }) => {
    const strangers: string[] = [];
    const errors: string[] = [];

    page.on('request', (request) => {
        const { protocol, hostname } = new URL(request.url());

        if (protocol.startsWith('http') && hostname !== 'localhost') {
            strangers.push(request.url());
        }
    });
    page.on('pageerror', (error) => {
        errors.push(error.message);
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Use my eyes/ }).click();

    // The fake camera has no face in it. Reaching this screen means the model loaded.
    await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: 'Begin' }).click();
    await expect(page.getByText('Waiting for your face')).toBeVisible({ timeout: 15_000 });

    expect(strangers).toEqual([]);
    expect(errors).toEqual([]);
});

test('blink mode without a face waits, says so, and still takes a switch', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a blink/);

    await expect(page.getByText('I have lost your face')).toBeVisible({ timeout: 45_000 });
    await page.keyboard.press('Space');
    await expect(board.zone(1)).toHaveAccessibleName('A');
});

test('nothing but settings, words and numbers is kept', async ({ page }) => {
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);
    await board.press('22');
    await board.press('23');
    await board.press('66');

    const saved = await page.evaluate(
        () => new Map(Object.entries(localStorage).map(([key, value]) => [key, String(value)])),
    );
    expect([...saved.keys()].sort()).toEqual(['planchette.settings', 'planchette.words']);
    expect(saved.get('planchette.words')).toBe('{"HI":1}');

    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Forget my words' }).click();
    expect(await page.evaluate(() => localStorage.getItem('planchette.words'))).toBe('{}');
});
