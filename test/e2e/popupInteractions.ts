import { describe, it } from 'vitest';
import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

function center(locator: Locator) {
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
}

export function describePopupInteractions(renderFixture: (path: string) => Promise<Page>) {
  describe('popup interactions', () => {
    it.each([
      { name: 'the inherited portal', query: '' },
      { name: 'a separate body portal', query: '?separate' },
    ])('keeps the combobox open as focus moves into a popover in $name', async ({ query }) => {
      const page = await renderFixture(`popups/NestedPopover${query}`);
      const city = page.getByLabel('City');
      const details = page.getByLabel('Details');
      await city.click();
      await expect(city).toBeFocused();
      await page.getByRole('button', { name: 'More' }).click();
      await expect(details).toBeFocused({ timeout: 1000 });
      // A deferred focus-out can dismiss both popups after the child receives focus.
      await page.keyboard.type('Paris');
      await expect(details).toHaveValue('Paris', { timeout: 1000 });
      await expect(city).toHaveAttribute('aria-expanded', 'true');
    });

    it.each([
      { name: 'the default portal', native: false },
      { name: 'a native dialog', native: true },
    ])('restores tab order after a nested menu closes in $name', async ({ native }) => {
      const page = await renderFixture(`popups/MenuInPopover${native ? '?native' : ''}`);
      if (native) {
        await page.getByText('Open host').click();
      }
      await page.getByText('Details').press('Enter');
      await page.keyboard.press('Tab');
      const actions = page.getByRole('button', { name: 'Actions' });
      await expect(actions).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('menuitem')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(actions).toBeFocused();
      await expect(actions).toHaveJSProperty('tabIndex', 0);
      await page.keyboard.press('Tab');
      await expect(page.getByText('Save')).toBeFocused();
    });

    it('returns focus on ordinary close but leaves it in a dialog opened by the same click', async () => {
      const page = await renderFixture('popups/FocusHandoff');
      const options = page.getByText('Options');
      await options.click();
      await page.getByText('Cancel').click();
      await expect(options).toBeFocused();

      await options.click();
      await page.getByText('Rename', { exact: true }).click();
      await expect(page.getByLabel('New name')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.getByText('Done')).toBeFocused();
    });

    it('keeps the page locked after the previous dialog finishes exiting', async () => {
      const page = await renderFixture('popups/ScrollLock');
      const scrollTop = () => page.evaluate(() => window.scrollY);
      await page.mouse.move(500, 400);
      await page.mouse.wheel(0, 200);
      await expect.poll(scrollTop).toBe(200);
      await page.getByText('Start').click();
      await page.getByText('Continue').click();
      const first = page.getByText('First');
      await expect(page.getByText('Finish')).toBeVisible();
      await expect(first).toBeAttached();
      await expect(first).not.toBeAttached();
      await page.mouse.move(500, 400);
      await page.mouse.wheel(0, 200);
      // Playwright returns from wheel() before the compositor processes the scroll.
      await page.waitForTimeout(100);
      expect(await scrollTop()).toBe(200);
      await page.getByText('Finish').click();
      await page.mouse.move(500, 400);
      await page.mouse.wheel(0, 200);
      await expect.poll(scrollTop).toBe(400);
    }, 10000);

    it('delivers the first click beside a hover-open menu', async () => {
      const page = await renderFixture('popups/AdjacentButton');
      const button = page.getByRole('button', { name: '0' });
      const point = await center(button);
      await page.getByText('File', { exact: true }).hover();
      const menu = page.getByRole('menu');
      await expect(menu).toBeVisible();
      // Locator.click retries a blocked hit, hiding the lost first click.
      await page.mouse.click(point.x, point.y);
      await expect(page.getByRole('button', { name: '1' })).toBeVisible({ timeout: 1000 });
      await expect(menu).toBeHidden();
    });

    it('limits pointer blocking to the menu iframe and releases it on landing', async () => {
      const page = await renderFixture('popups/FrameMenu');
      const frame = page.frameLocator('iframe');
      await frame.getByText('Actions').hover();
      const item = frame.getByText('Duplicate');
      await expect(item).toBeVisible();
      await expect(frame.locator('body')).toHaveCSS('pointer-events', 'none');
      await expect(page.locator('body')).toHaveCSS('pointer-events', 'auto');

      await item.hover();
      await expect(frame.locator('body')).toHaveCSS('pointer-events', 'auto');
      await item.click();
      await expect(item).toBeHidden();
    });

    it.each([
      { name: 'overlaps', offset: -40 },
      { name: 'touches', offset: 0 },
      { name: 'is separated from', offset: 12 },
    ])(
      'keeps a tooltip open when the pointer lands on content that $name the trigger',
      async ({ offset }) => {
        const page = await renderFixture(`popups/Hover?offset=${offset}`);
        const tooltip = page.getByText('More information');
        // A negative offset puts the popup under the pointer. A locator hover can
        // retry when its own action changes the hit target.
        const trigger = page.getByText('Help');
        const point = await center(trigger);
        await page.mouse.move(point.x, point.y);
        await expect(tooltip).toBeVisible();
        await tooltip.hover();
        // Stay beyond closeDelay, then leave the tooltip to exercise the same timer.
        await page.waitForTimeout(250);
        expect(await tooltip.isVisible()).toBe(true);
        await page.mouse.move(5, 5);
        await expect(tooltip).toBeHidden();
      },
      5000,
    );

    it('opens a tooltip on keyboard focus after a pointer press left it closed', async () => {
      const page = await renderFixture('popups/Hover?focus');
      const trigger = page.getByRole('button', { name: 'Help' });
      await trigger.click();
      await expect(trigger).toBeFocused();
      await expect(page.getByText('More information')).toBeHidden();

      await page.mouse.move(5, 5);
      await page.keyboard.press('Tab');
      await expect(page.getByText('Next')).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(trigger).toBeFocused();
      await expect(page.getByText('More information')).toBeVisible();
    });

    it('closes a tooltip when scrolling moves its trigger away from a stationary pointer', async () => {
      const page = await renderFixture('popups/Hover?offset=12');
      await page.getByText('Help').hover();
      const tooltip = page.getByText('More information');
      await expect(tooltip).toBeVisible();
      await page.mouse.wheel(0, 180);
      await expect(tooltip).toBeHidden();
    });

    it.each([
      { name: 'an input', query: '' },
      { name: 'a button before the input', query: '?extra' },
    ])(
      'scrolls the selected option into view with $name and follows arrow keys under the pointer',
      async ({ query }) => {
        const page = await renderFixture(`popups/LongList${query}`);
        await page.getByText('Pick').click();
        const selected = page.getByRole('option', { name: 'City 38' });
        await expect(selected).toBeInViewport({ ratio: 1 });
        await selected.hover();
        for (let index = 39; index <= 45; index += 1) {
          // Leave the mouse in place while scrolling moves other options underneath it.
          // eslint-disable-next-line no-await-in-loop
          await page.keyboard.press('ArrowDown');
        }
        const current = page.getByRole('option', { name: 'City 45' });
        await expect(current).toBeInViewport({ ratio: 1 });
        await expect(current).toHaveAttribute('data-highlighted', '');
        await expect(page.getByLabel('Filter')).toBeFocused();
      },
    );

    it.each([{ name: 'inline' }, { name: 'block' }])(
      'dismisses on the first outside press on $name content after an inside press',
      async ({ name }) => {
        const page = await renderFixture('popups/OutsidePress');
        await page.getByText('Options').click();
        const inside = page.getByText('Inside');
        await inside.click();
        await expect(inside).toBeVisible();
        await page.getByText(`Outside ${name}`).click();
        await expect(inside).toBeHidden();
      },
    );
  });
}
