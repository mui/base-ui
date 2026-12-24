import { describe, it } from 'vitest';
import type { Locator, Page } from '@playwright/test';
import { expect as baseExpect } from '@playwright/test';

// Fails with the assertion's message instead of the test's timeout.
const expect = baseExpect.configure({ timeout: 1500 });

type RenderFixture = (path: string) => Promise<Page>;

/** Long enough for a delayed close or focus move to show up. */
const SETTLE_TIME = 150;

async function getCenter(locator: Locator) {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Moves the mouse like a hand does, unlike `locator.hover()`, which jumps to the element. */
async function glideTo(page: Page, target: Locator | { x: number; y: number }, steps = 12) {
  const { x, y } = 'x' in target ? target : await getCenter(target);
  await page.mouse.move(x, y, { steps });
}

export function describePopupCompositions(
  renderFixture: RenderFixture,
  renderTouchFixture: RenderFixture,
) {
  async function render(path: string) {
    const page = await renderFixture(`popups/${path}`);
    // The previous test can leave the pointer over a trigger.
    await page.mouse.move(790, 590);
    return page;
  }

  describe('popup compositions', { timeout: 10000 }, () => {
    describe('controls in a dialog', () => {
      it.each([
        { name: 'select', control: 'Priority', popup: 'listbox' as const },
        { name: 'menu', control: 'More', popup: 'menu' as const },
        { name: 'nested dialog', control: 'Delete', popup: 'alertdialog' as const },
      ])('closes one layer per Escape and returns focus from a $name', async (options) => {
        const page = await render('FormDialog');
        await page.getByText('Edit', { exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(page.getByLabel('Name')).toBeFocused();
        const control = page.getByLabel(options.control).or(page.getByText(options.control));
        await control.first().click();
        const popup = page.getByRole(options.popup);
        await expect(popup).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(popup).toBeHidden();
        await expect(control.first()).toBeFocused();
        await expect(dialog).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(page.getByText('Edit', { exact: true })).toBeFocused();
      });

      it('fills in the form without closing the dialog', async () => {
        const page = await render('FormDialog');
        await page.getByText('Edit', { exact: true }).click();
        const priority = page.getByLabel('Priority');
        await priority.click();
        await page.getByRole('option', { name: 'High' }).click();
        await expect(priority).toHaveText('High');

        const city = page.getByLabel('City');
        await city.click();
        await page.keyboard.type('Ro');
        await page.getByRole('option', { name: 'Rome' }).click();
        await expect(city).toHaveValue('Rome');

        await page.getByText('More', { exact: true }).click();
        await page.getByRole('menuitem', { name: 'Archive' }).click();
        await expect(page.getByRole('menu')).toBeHidden();
        await expect(page.getByRole('dialog')).toBeVisible();
      });

      it('traps focus again after a nested dialog closes', async () => {
        const page = await render('FormDialog');
        await page.getByText('Edit', { exact: true }).click();
        await page.getByText('Delete', { exact: true }).click();
        await expect(page.getByText('Keep')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByText('Keep')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByText('Delete', { exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Name')).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByText('Delete', { exact: true })).toBeFocused();
      });

      it('unlocks the page only after the last layer closes', async () => {
        const page = await render('FormDialog');
        const scrollBy = async (deltaY: number) => {
          await page.mouse.move(790, 590);
          await page.mouse.wheel(0, deltaY);
          // Playwright returns from wheel() before the compositor processes the scroll.
          await page.waitForTimeout(100);
          return page.evaluate(() => window.scrollY);
        };
        expect(await scrollBy(100)).toBe(100);
        expect(await scrollBy(-100)).toBe(0);

        await page.getByText('Edit', { exact: true }).click();
        const priority = page.getByLabel('Priority');
        await priority.click();
        const list = page.getByRole('listbox');
        await expect(list).toBeVisible();
        expect(await scrollBy(100)).toBe(0);
        await page.keyboard.press('Escape');
        await expect(list).toBeHidden();
        expect(await scrollBy(100)).toBe(0);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
        expect(await scrollBy(100)).toBe(100);
      });
    });

    describe('controls in a drawer', () => {
      it.each([
        { name: 'select', control: 'Priority', popup: 'listbox' as const },
        { name: 'menu', control: 'More', popup: 'menu' as const },
        { name: 'popover', control: 'Notes', popup: 'dialog' as const },
      ])('closes one layer per Escape and returns focus from a $name', async (options) => {
        const page = await render('DrawerSettings');
        await page.getByText('Settings', { exact: true }).click();
        const drawer = page.getByRole('dialog', { name: 'Trip settings' });
        await expect(page.locator('output')).toHaveText('opened');
        const control = page
          .getByLabel(options.control)
          .or(page.getByText(options.control))
          .first();
        await control.click();
        const popup = page.getByRole(options.popup).and(page.locator(':not(.drawer)'));
        await expect(popup).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(popup).toBeHidden();
        await expect(control).toBeFocused();
        await expect(drawer).toBeVisible();

        await page.keyboard.press('Escape');
        await expect(drawer).toBeHidden();
        await expect(page.getByText('Settings', { exact: true })).toBeFocused();
      });

      it.each([
        { name: 'select', control: 'Priority', popup: 'listbox' as const },
        { name: 'menu', control: 'More', popup: 'menu' as const },
      ])('closes only the $name on an outside press and keeps the page locked', async (options) => {
        const page = await render('DrawerSettings');
        const scroll = async () => {
          await page.mouse.move(100, 400);
          await page.mouse.wheel(0, 100);
          // Playwright returns from wheel() before the compositor processes the scroll.
          await page.waitForTimeout(100);
          return page.evaluate(() => window.scrollY);
        };
        await page.getByText('Settings', { exact: true }).click();
        const drawer = page.getByRole('dialog', { name: 'Trip settings' });
        await expect(page.locator('output')).toHaveText('opened');
        await page.getByLabel(options.control).or(page.getByText(options.control)).first().click();
        const popup = page.getByRole(options.popup);
        await expect(popup).toBeVisible();
        expect(await scroll()).toBe(0);

        await page.mouse.click(100, 400);
        await expect(popup).toBeHidden();
        await page.waitForTimeout(SETTLE_TIME);
        await expect(drawer).toBeVisible();
        expect(await scroll()).toBe(0);

        await page.mouse.click(100, 400);
        await expect(drawer).toBeHidden();
        expect(await scroll()).toBe(100);
      });

      it('reports each open and close once its animation has finished', async () => {
        const page = await render('DrawerSettings');
        const log = page.locator('output');
        await page.getByText('Settings', { exact: true }).click();
        await expect(log).toHaveText('opened');
        await page.keyboard.press('Escape');
        await expect(log).toHaveText('opened, closed');
        await page.getByText('Settings', { exact: true }).click();
        await expect(log).toHaveText('opened, closed, opened');
        await page.waitForTimeout(SETTLE_TIME);
        await expect(log).toHaveText('opened, closed, opened');
      });
    });

    describe('radio groups at the edges of a popup', () => {
      it('wraps between the checked radios of a dialog', async () => {
        const page = await render('RadioGroups');
        await page.getByText('Filter', { exact: true }).click();
        await expect(page.getByLabel('Medium')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Search')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Green')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Medium')).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByLabel('Green')).toBeFocused();
      });

      it('leaves a popover from its last checked radio and enters it there again', async () => {
        const page = await render('RadioGroups?popover');
        await page.getByText('Filter', { exact: true }).click();
        await expect(page.getByLabel('Medium')).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByText('Filter', { exact: true })).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Medium')).toBeFocused();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Green')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByText('Next')).toBeFocused();
      });
    });

    describe('a menu used faster than it opens', () => {
      it.each([{ key: 'ArrowDown' }, { key: 'Enter' }, { key: 'Space' }])(
        'closes on an Escape pressed right after $key',
        async ({ key }) => {
          const page = await render('ActionMenu');
          const trigger = page.getByText('Actions');
          await trigger.focus();
          await page.keyboard.press(key);
          await page.keyboard.press('Escape');
          await page.waitForTimeout(SETTLE_TIME);
          await expect(page.getByRole('menu')).toBeHidden();
          await expect(trigger).toBeFocused();
          await page.keyboard.press(key);
          await expect(page.getByRole('menu')).toBeVisible();
        },
      );

      it('finds an item typed right after the key that opens it', async () => {
        const page = await render('ActionMenu');
        await page.getByText('Actions').focus();
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('r');
        await expect(page.getByRole('menuitem', { name: 'Rename' })).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('status')).toHaveText('Chose Rename');
      });
    });

    describe('a dialog opened from a menu item', () => {
      it.each([{ name: 'mouse' }, { name: 'keyboard' }])(
        'moves focus into the dialog and back to the menu trigger with the $name',
        async ({ name }) => {
          const page = await render('MenuDialog');
          const trigger = page.getByText('Actions', { exact: true });
          const rename = page.getByRole('menuitem', { name: 'Rename' });
          if (name === 'mouse') {
            await trigger.click();
            await rename.click();
          } else {
            await trigger.press('Enter');
            await expect(rename).toBeFocused();
            await page.keyboard.press('Enter');
          }
          await expect(page.getByLabel('Title')).toBeFocused();
          await expect(page.getByRole('menu')).toBeHidden();
          // A late return of focus from the menu would take it out of the dialog.
          await page.waitForTimeout(SETTLE_TIME);
          await expect(page.getByLabel('Title')).toBeFocused();

          await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toBeHidden();
          await expect(trigger).toBeFocused();
        },
      );

      it('closes along with a menu that stayed open on an outside press', async () => {
        const page = await render('MenuDialog');
        await page.getByText('Actions', { exact: true }).click();
        await page.getByRole('menuitem', { name: 'Preview' }).click();
        await expect(page.getByLabel('Title')).toBeFocused();
        // The dialog hides the menu from the accessibility tree.
        const menuItem = page.getByText('Preview');
        await expect(menuItem).toBeVisible();

        await page.mouse.click(790, 590);
        await expect(page.getByRole('dialog')).toBeHidden();
        await expect(menuItem).toBeHidden();
      });
    });

    it.each([
      { name: 'popover', query: '' },
      { name: 'non-modal dialog', query: '?dialog' },
    ])('keeps a $name open when a press removes the pressed button', async ({ query }) => {
      const page = await render(`SelfRemoving${query}`);
      await page.getByText('Open', { exact: true }).click();
      const notes = page.getByLabel('Notes');
      for (let step = 1; step <= 3; step += 1) {
        // Focus starts on another control, so the press moves it to the button first.
        // eslint-disable-next-line no-await-in-loop
        await notes.click();
        // eslint-disable-next-line no-await-in-loop
        await page.getByText(`Step ${step}`).click();
        // eslint-disable-next-line no-await-in-loop
        await expect(page.getByText(`Step ${step + 1}`)).toBeVisible();
      }
      await page.waitForTimeout(SETTLE_TIME);
      await expect(notes).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(notes).toBeHidden();
    });

    it('stays open when a button outside the menu opens it again', async () => {
      const page = await render('OpenElsewhere');
      const button = page.getByText('Show actions', { exact: true });
      const item = page.getByRole('menuitem', { name: 'Archive' });
      await button.click();
      await expect(item).toBeVisible();
      await expect(page.getByRole('menu')).toBeFocused();
      await button.click();
      await page.waitForTimeout(SETTLE_TIME);
      await expect(item).toBeVisible();
      await page.mouse.click(790, 590);
      await expect(item).toBeHidden();
    });

    describe('menubar', () => {
      it.each([
        { direction: 'LTR', query: '', next: 'ArrowRight', previous: 'ArrowLeft' },
        { direction: 'RTL', query: '?rtl', next: 'ArrowLeft', previous: 'ArrowRight' },
      ])('moves through menus and submenus with arrow keys in $direction', async (options) => {
        const page = await render(`AppMenubar${options.query}`);
        const item = (name: string) => page.getByRole('menuitem', { name, exact: true });
        await page.getByText('File', { exact: true }).press('Enter');
        await expect(item('New')).toBeFocused();
        // Keys pressed within milliseconds of opening can move to the next menu instead.
        await page.waitForTimeout(SETTLE_TIME);
        await page.keyboard.press('ArrowDown');
        await expect(item('Export')).toBeFocused();
        await page.keyboard.press(options.next);
        await expect(item('PDF')).toBeFocused();
        await page.keyboard.press(options.previous);
        await expect(item('PDF')).toBeHidden();
        await expect(item('Export')).toBeFocused();
        await page.keyboard.press('ArrowUp');
        await expect(item('New')).toBeFocused();
        await page.keyboard.press(options.next);
        await expect(item('New')).toBeHidden();
        await expect(page.getByRole('menu')).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(item('Undo')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(item('Undo')).toBeHidden();
        await expect(page.getByText('Edit', { exact: true })).toBeFocused();
      });

      it('switches menus on hover once one is open, and not before', async () => {
        const page = await render('AppMenubar');
        await glideTo(page, page.getByText('Edit', { exact: true }));
        await page.waitForTimeout(SETTLE_TIME);
        await expect(page.getByRole('menu')).toHaveCount(0);

        await page.getByText('File', { exact: true }).click();
        await expect(page.getByRole('menuitem', { name: 'New' })).toBeVisible();
        await glideTo(page, page.getByText('Edit', { exact: true }));
        await expect(page.getByRole('menuitem', { name: 'Undo' })).toBeVisible();
        await expect(page.getByRole('menuitem', { name: 'New' })).toBeHidden();
        await page.mouse.click(790, 590);
        await expect(page.getByRole('menuitem', { name: 'Undo' })).toBeHidden();
      });

      it.each([
        { direction: 'LTR', query: '' },
        { direction: 'RTL', query: '?rtl' },
      ])(
        'keeps a submenu open on a diagonal move across its siblings in $direction',
        async ({ query }) => {
          const page = await render(`AppMenubar${query}`);
          await page.getByText('File', { exact: true }).click();
          const submenuTrigger = page.getByRole('menuitem', { name: 'Export' });
          await glideTo(page, submenuTrigger);
          const target = page.getByRole('menuitem', { name: 'HTML' });
          await expect(target).toBeVisible();

          await glideTo(page, target, 8);
          await page.waitForTimeout(SETTLE_TIME);
          await expect(target).toBeVisible();
          await expect(target).toHaveAttribute('data-highlighted', '');

          await glideTo(page, page.getByRole('menuitem', { name: 'Share' }));
          await expect(target).toBeHidden();
          await expect(submenuTrigger).toBeVisible();
        },
      );

      it('activates the item that a held press is released on', async () => {
        const page = await render('AppMenubar');
        await glideTo(page, page.getByText('File', { exact: true }));
        await page.mouse.down();
        const item = page.getByRole('menuitem', { name: 'Print' });
        await expect(item).toBeVisible();
        // A release within 200ms counts as the end of the opening click.
        await page.waitForTimeout(250);
        await glideTo(page, item);
        await expect(item).toHaveAttribute('data-highlighted', '');
        await expect(page.getByText('Printed 0')).toBeVisible();
        await page.mouse.up();
        await expect(item).toBeHidden();
        await expect(page.getByText('Printed 1')).toBeVisible();
      });
    });

    describe('tooltips on other triggers', () => {
      it('gives way to the popover of the same trigger, which returns focus to it', async () => {
        const page = await render('Toolbar');
        const trigger = page.getByText('Color', { exact: true });
        const tooltip = page.getByText('Pick a color');
        await glideTo(page, trigger);
        await expect(tooltip).toBeVisible();
        await trigger.click();
        await expect(page.getByLabel('Hex')).toBeFocused();
        await expect(tooltip).toBeHidden();

        await page.mouse.move(790, 590);
        await page.keyboard.press('Escape');
        await expect(page.getByLabel('Hex')).toBeHidden();
        await expect(trigger).toBeFocused();
      });

      it('moves between neighbors, showing one tooltip at a time', async () => {
        const page = await render('Toolbar');
        await glideTo(page, page.getByText('B', { exact: true }));
        await expect(page.getByText('Make bold')).toBeVisible();
        await glideTo(page, page.getByText('Color', { exact: true }));
        await expect(page.getByText('Pick a color')).toBeVisible();
        await expect(page.getByText('Make bold')).toBeHidden();
        await page.mouse.move(790, 590);
        await expect(page.getByText('Pick a color')).toBeHidden();
      });
    });

    describe('one popover shared by several rows', () => {
      it('keeps a keyboard-opened popover pinned when another row requests it on hover', async () => {
        const page = await render('SharedPopover?pinned');
        await page.mouse.move(5, 5);
        const paris = page.getByRole('button', { name: 'Paris' });
        const rome = page.getByRole('button', { name: 'Rome' });
        await paris.press('Enter');
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(paris).toHaveAttribute('aria-expanded', 'true');

        await rome.hover();
        await expect(page.getByRole('status')).toHaveText('Rome');
        await expect(paris).toHaveAttribute('aria-expanded', 'true');
        // A second trip across Paris must not turn the original press into a hover.
        await paris.hover();
        await rome.hover();
        await page.mouse.move(5, (await getCenter(rome)).y);
        await page.waitForTimeout(SETTLE_TIME);
        await expect(page.getByRole('dialog')).toBeVisible();
        await expect(paris).toHaveAttribute('aria-expanded', 'true');

        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeHidden();
      });

      it('follows the pressed row and returns focus to the latest one', async () => {
        const page = await render('SharedPopover');
        await page.getByText('Paris', { exact: true }).click();
        await expect(page.getByText('About Paris')).toBeVisible();
        const rome = page.getByText('Rome', { exact: true });
        await rome.click();
        const title = page.getByText('About Rome');
        await expect(title).toBeVisible();
        await expect
          .poll(async () => {
            const popup = (await page.getByRole('dialog').boundingBox())!;
            const row = (await rome.boundingBox())!;
            return Math.abs(popup.y + popup.height / 2 - (row.y + row.height / 2)) <= 1;
          })
          .toBe(true);
        await page.keyboard.press('Escape');
        await expect(title).toBeHidden();
        await expect(rome).toBeFocused();
      });

      it('closes without opening another row when a press on it is dragged off', async () => {
        const page = await render('SharedPopover');
        const popup = page.getByRole('dialog');
        await page.getByText('Paris', { exact: true }).click();
        await expect(popup).toHaveText(/About Paris/);

        const { x, y } = await getCenter(page.getByText('Rome', { exact: true }));
        await page.mouse.move(x, y);
        await page.mouse.down();
        await glideTo(page, { x: 600, y: 480 });
        await page.mouse.up();
        await expect(popup).toBeHidden();
        await page.waitForTimeout(SETTLE_TIME);
        await expect(popup).toBeHidden();

        await page.getByText('Rome', { exact: true }).click();
        await expect(popup).toHaveText(/About Rome/);
      });

      it('keeps working after the row it was opened from is removed', async () => {
        const page = await render('SharedPopover');
        await page.getByText('Rome', { exact: true }).click();
        await page.getByText('Remove').click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByText('Rome', { exact: true })).toHaveCount(0);

        await page.getByText('Oslo', { exact: true }).click();
        await expect(page.getByText('About Oslo')).toBeVisible();
        await page.mouse.click(790, 590);
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });
    });

    it.each([
      { name: 'modal dialog', open: 'Open dialog', leave: 'Go from dialog' },
      { name: 'hovered menu', open: 'Open menu', leave: 'Go from menu' },
    ])('leaves the next page usable when a $name unmounts with its page', async (options) => {
      const page = await render('RouteChange');
      const trigger = page.getByText(options.open);
      if (options.name === 'modal dialog') {
        await trigger.click();
      } else {
        await glideTo(page, trigger);
      }
      await page.getByText(options.leave).click();
      await expect(page.getByRole('heading', { name: 'Page 2' })).toBeVisible();
      await expect(page.getByText(options.leave)).toHaveCount(0);

      // `getByRole` doesn't find a page that is still hidden from assistive technology.
      await expect(page.getByRole('button', { name: 'Open dialog' })).toBeVisible();
      await expect(page.locator('body')).toHaveCSS('pointer-events', 'auto');
      await page.mouse.move(790, 590);
      await page.mouse.wheel(0, 200);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
      await page.mouse.wheel(0, -200);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await page.getByText('Open dialog').click();
      await expect(page.getByText('Go from dialog')).toBeFocused();
    });

    it('reopens during its exit animation and still closes afterwards', async () => {
      const page = await render('Interrupted');
      const trigger = page.getByText('Open', { exact: true });
      const popup = page.getByRole('dialog');
      await trigger.click();
      await expect(popup).toHaveCSS('opacity', '1');
      await page.keyboard.press('Escape');
      await expect(popup).toHaveAttribute('data-ending-style', '');
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(popup).toHaveAttribute('data-open', '');
      await expect(page.getByLabel('Name')).toBeFocused();

      // Outlast the interrupted exit, whose end would have unmounted the popup.
      await page.waitForTimeout(600);
      await expect(popup).toHaveCSS('opacity', '1');
      await expect(page.getByLabel('Name')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
      await page.mouse.wheel(0, 200);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(200);
    });

    it.each([
      { name: 'popover', query: '' },
      { name: 'modal popover', query: '?modal' },
    ])(
      'reports a canceled outside press on a $name once, then closes on Escape',
      async (options) => {
        const page = await render(`BlockedPress${options.query}`);
        await page.getByText('Edit', { exact: true }).click();
        const name = page.getByLabel('Name');
        await expect(name).toBeFocused();
        await page.mouse.click(790, 590);
        await expect(page.locator('output')).toHaveText('Blocked 1');
        await page.waitForTimeout(SETTLE_TIME);
        await expect(page.locator('output')).toHaveText('Blocked 1');
        await page.mouse.click(790, 590);
        await expect(page.locator('output')).toHaveText('Blocked 2');
        await expect(name).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(name).toBeHidden();
      },
    );

    it.each([
      { name: 'Popover', trigger: 'Popover', query: '' },
      { name: 'Popover with finalFocus', trigger: 'Popover', query: '?final' },
      { name: 'Menu', trigger: 'Menu', query: '' },
      { name: 'Select', trigger: 'Select', query: '' },
    ])('leaves focus in a field pressed outside a $name', async ({ trigger, query }) => {
      const page = await render(`OutsideField${query}`);
      await page.getByText(trigger, { exact: true }).click();
      const popup = page.getByTestId('popup').filter({ visible: true });
      await expect(popup).toBeVisible();

      const { x, y } = await getCenter(page.getByLabel('Outside'));
      await page.mouse.click(x, y);
      await expect(popup).toBeHidden();
      await page.waitForTimeout(SETTLE_TIME);
      await expect(page.getByLabel('Outside')).toBeFocused();
      await page.keyboard.type('Paris');
      await expect(page.getByLabel('Outside')).toHaveValue('Paris');
    });

    it('opens a context menu at the pointer, navigates it, and closes it outside', async () => {
      const page = await render('FileContextMenu');
      const area = page.getByText('Files', { exact: true });
      const box = (await area.boundingBox())!;
      await page.mouse.click(box.x + 60, box.y + 50, { button: 'right' });
      const menu = page.getByRole('menu').first();
      await expect(menu).toBeVisible();
      const menuBox = (await menu.boundingBox())!;
      expect(Math.abs(menuBox.x - (box.x + 60))).toBeLessThan(10);
      expect(Math.abs(menuBox.y - (box.y + 50))).toBeLessThan(10);

      await expect(menu).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('menuitem', { name: 'Open' })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('menuitem', { name: 'Move to' })).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByRole('menuitem', { name: 'Trash' })).toBeFocused();
      await page.mouse.click(790, 590);
      await expect(page.getByRole('menuitem')).toHaveCount(0);
    });

    it('keeps a hover popover open while its nested menu is in use', async () => {
      const page = await render('HoverCardMenu');
      await glideTo(page, page.getByText('Profile', { exact: true }));
      const title = page.getByText('Ada');
      await expect(title).toBeVisible();
      await glideTo(page, page.getByText('Options', { exact: true }));
      await page.getByText('Options', { exact: true }).click();
      const item = page.getByRole('menuitem', { name: 'Mute' });
      await glideTo(page, item);
      await page.waitForTimeout(250);
      await expect(item).toBeVisible();
      await expect(title).toBeVisible();
      await item.click();
      await expect(item).toBeHidden();
      await expect(title).toBeVisible();
    });

    it('closes only the popovers above the pressed one', async () => {
      const page = await render('ThreeLevels');
      const level = (value: number) => page.getByText(`Level ${value}`);
      await page.getByText('Open 1').click();
      await page.getByText('Open 2').click();
      await page.getByText('Open 3').click();
      await expect(level(3)).toBeVisible();
      await level(2).click();
      await expect(level(3)).toBeHidden();
      await expect(level(2)).toBeVisible();
      await level(1).click();
      await expect(level(2)).toBeHidden();
      await expect(level(1)).toBeVisible();
      await page.getByText('Open 2').click();
      await expect(level(2)).toBeVisible();
      await page.mouse.click(790, 590);
      await expect(level(2)).toBeHidden();
      await expect(level(1)).toBeHidden();
    });

    it('stays open while text is selected from the inside to the outside', async () => {
      const page = await render('ThreeLevels');
      await page.getByText('Open 1').click();
      const text = page.getByText('Level 1');
      await glideTo(page, text);
      await page.mouse.down();
      await page.mouse.move(700, 500, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(SETTLE_TIME);
      await expect(text).toBeVisible();
      await page.mouse.click(700, 500);
      await expect(text).toBeHidden();
    });

    it('works with nested popups inside a shadow root', async () => {
      const page = await render('ShadowRoot');
      await page.getByText('Details', { exact: true }).click();
      const note = page.getByLabel('Note');
      await expect(note).toBeFocused();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      const item = page.getByRole('menuitem', { name: 'Copy' });
      await expect(item).toBeFocused();
      await item.click();
      await expect(item).toBeHidden();
      await expect(note).toBeVisible();
      await expect(page.getByText('Actions', { exact: true })).toBeFocused();
      await page.getByText('Outside', { exact: true }).click();
      await expect(note).toBeHidden();
    });

    it('switches navigation menu panels on hover and closes after the pointer leaves', async () => {
      const page = await render('SiteNavigation');
      await glideTo(page, page.getByText('Products', { exact: true }));
      const products = page.getByText('All products');
      await expect(products).toBeVisible();
      await glideTo(page, products);
      await page.waitForTimeout(SETTLE_TIME);
      await expect(products).toBeVisible();

      await glideTo(page, page.getByText('Docs', { exact: true }));
      const docs = page.getByText('All docs');
      await expect(docs).toBeVisible();
      await expect(products).toBeHidden();
      await glideTo(page, docs);
      await glideTo(page, { x: 790, y: 590 });
      await expect(docs).toBeHidden();
    });

    describe('touch', () => {
      it('opens, switches and dismisses popovers with taps', async () => {
        const page = await renderTouchFixture('popups/SharedPopover');
        await page.getByText('Paris', { exact: true }).tap();
        await expect(page.getByText('About Paris')).toBeVisible();
        await page.getByText('Oslo', { exact: true }).tap();
        await expect(page.getByText('About Oslo')).toBeVisible();
        await page.getByText('About Oslo').tap();
        await page.waitForTimeout(SETTLE_TIME);
        await expect(page.getByText('About Oslo')).toBeVisible();
        await page.touchscreen.tap(790, 590);
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });

      it('closes a modal popover with its trigger after the page scrolled', async () => {
        // Touch doesn't lock scrolling.
        const page = await renderTouchFixture('popups/ScrollingTrigger');
        const trigger = page.getByText('Filter', { exact: true });
        const { x, y: originalY } = await getCenter(trigger);
        await trigger.tap();
        await expect(page.getByText('Filters')).toBeVisible();
        // The renders that finish opening would hide an outdated backdrop.
        await page.waitForTimeout(SETTLE_TIME);

        await page.evaluate(() => window.scrollTo(0, 180));
        const getTextAt = (pointX: number, pointY: number) =>
          page.evaluate((point) => document.elementFromPoint(point.x, point.y)?.textContent, {
            x: pointX,
            y: pointY,
          });
        const scrolledTrigger = await getCenter(trigger);
        expect(scrolledTrigger.y).toBeLessThan(originalY - 100);
        await expect.poll(() => getTextAt(scrolledTrigger.x, scrolledTrigger.y)).toBe('Filter');
        // The button that took the trigger's place is still behind the backdrop.
        const below = await getCenter(page.getByText('Below'));
        expect(Math.abs(below.y - originalY)).toBeLessThan(10);
        expect(await getTextAt(x, below.y)).toBe('');

        await trigger.tap();
        await expect(page.getByText('Filters')).toBeHidden();
      });

      it('uses the controls of a dialog without closing it', async () => {
        const page = await renderTouchFixture('popups/FormDialog');
        await page.getByText('Edit', { exact: true }).tap();
        const priority = page.getByLabel('Priority');
        await priority.tap();
        await page.getByRole('option', { name: 'High' }).tap();
        await expect(priority).toHaveText('High');
        await page.getByText('More', { exact: true }).tap();
        const item = page.getByRole('menuitem', { name: 'Archive' });
        await expect(item).toBeVisible();
        await page.touchscreen.tap(790, 590);
        await expect(item).toBeHidden();
        await expect(page.getByRole('dialog')).toBeVisible();
      });
    });
  });
}
