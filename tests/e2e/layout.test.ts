import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { BoardPage } from './board';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const appearance of ['candlelight', 'daylight']) {
    test(`every screen passes the accessibility scan by ${appearance}`, async ({ page }) => {
        await page.addInitScript((saved) => {
            localStorage.setItem('planchette.settings', JSON.stringify({ appearance: saved }));
        }, appearance);

        const scan = async () => {
            const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
            expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
        };

        await page.goto('/');
        await scan();

        await new BoardPage(page).open(/Use a pointer/);
        await page.waitForTimeout(600);
        await scan();

        await page.getByRole('button', { name: 'Settings' }).click();
        await page.waitForTimeout(600);
        await scan();
    });
}

test('nothing on the board is cut off, even long words', async ({ page }) => {
    await page.addInitScript(() => {
        const words = { UNCOMFORTABLE: 9, CONGRATULATIONS: 8, UNDERSTAND: 7, DECISION: 6 };
        localStorage.setItem('planchette.words', JSON.stringify(words));
    });

    const board = new BoardPage(page);
    await board.open(/Use a pointer/);
    await board.press('43');
    await board.press('6');
    await page.waitForTimeout(900);

    const overflowing = await page.evaluate(() =>
        [...document.querySelectorAll('.sign[data-open="true"]')]
            .map((sign) => ({ text: sign.textContent, box: sign.getBoundingClientRect() }))
            .filter(({ box }) => box.left < 0 || box.right > window.innerWidth)
            .map(({ text }) => text),
    );
    expect(overflowing).toEqual([]);

    const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(pageOverflow).toBeLessThanOrEqual(0);
});

test('with reduced motion the planchette arrives at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const board = new BoardPage(page);
    await board.open(/Use a pointer/);
    await page.keyboard.press('1');

    const spread = await page.evaluate(
        () =>
            new Promise<boolean>((resolve) => {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        const sign = document.querySelector('.sign[data-open="true"]');
                        resolve(
                            sign instanceof HTMLElement &&
                                sign.style.transform.includes('scale(1)'),
                        );
                    });
                });
            }),
    );
    expect(spread).toBe(true);
});
