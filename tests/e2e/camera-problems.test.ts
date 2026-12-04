import { expect, test } from '@playwright/test';

import { BoardPage } from './board';

const refuseCamera = (name: string) => {
    navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException('The test refuses the camera.', name));
};

test('a blocked camera explains itself and offers another way', async ({ page }) => {
    await page.addInitScript(refuseCamera, 'NotAllowedError');
    await page.goto('/');
    await page.getByRole('button', { name: /Use my eyes/ }).click();

    await expect(page.getByRole('alert')).toContainText('The camera is blocked');
    await page.getByRole('button', { name: 'Choose another way' }).click();
    await expect(page.getByRole('button', { name: /Use a pointer/ })).toBeVisible();
});

test('without any camera a switch can still work the board', async ({ page }) => {
    await page.addInitScript(refuseCamera, 'NotFoundError');
    const board = new BoardPage(page);
    await board.open(/Use a blink/);

    await expect(page.getByText('No camera found')).toBeVisible();
    await expect(page.locator('.sign[data-lit="true"]').first()).toHaveText('G', { timeout: 5000 });
    await page.keyboard.press('Space');
    await expect(board.zone(1)).toHaveAccessibleName('G');
});
