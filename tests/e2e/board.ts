import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** A person using the board through the keyboard or a pointer. Zones are numbered as on the keys, 1 to 6. */
export class BoardPage {
    readonly page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    get message() {
        return this.page.locator('.message-text');
    }

    get hint() {
        return this.page.locator('.message-hint');
    }

    async open(choice: RegExp): Promise<void> {
        await this.page.goto('/');
        await this.page.getByRole('button', { name: choice }).click();

        const skip = this.page.getByRole('button', { name: 'Skip this' });
        await expect(skip.or(this.page.locator('.board'))).toBeVisible();

        if (await skip.isVisible()) {
            await skip.click();
        }

        await expect(this.page.locator('.board')).toBeVisible();
    }

    /** Chooses zones one after another, such as '22' for H. */
    async press(zones: string): Promise<void> {
        for (const zone of zones) {
            await this.page.keyboard.press(zone);
        }
    }

    zone(number: number) {
        return this.page.locator(`.zone[data-zone="${number - 1}"]`);
    }
}
