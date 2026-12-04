import { expect, test } from '@playwright/test';

import { BoardPage } from './board';

test('after one visit the board still talks without a network', async ({ page, context }) => {
    const board = new BoardPage(page);
    await page.goto('/');

    await page.waitForFunction(async () => {
        const stylesheet = document.querySelector('link[rel="stylesheet"]');
        const hasPage = await caches.match(document.baseURI);
        const hasStyle =
            stylesheet instanceof HTMLLinkElement && (await caches.match(stylesheet.href));

        return Boolean(hasPage && hasStyle);
    });

    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: /Use a pointer/ }).click();
    await board.press('2223');

    await expect(board.message).toHaveText('HI');
});
