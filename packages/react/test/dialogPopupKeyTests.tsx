import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, flushMicrotasks, screen } from '@mui/internal-test-utils';
import type { Dialog } from '@base-ui/react/dialog';
import type { Drawer } from '@base-ui/react/drawer';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import type { Popover } from '@base-ui/react/popover';
import { Toolbar } from '@base-ui/react/toolbar';
import type { createRenderer } from '#test-utils';
import { setApplePlatform } from './platformMock';

/** The test file has to mock `@base-ui/utils/platform` with `mockPlatform`. */
export function dialogPopupKeyTests(
  parts: typeof Dialog | typeof Drawer | typeof Popover,
  render: ReturnType<typeof createRenderer>['render'],
) {
  const { Root, Portal, Popup, Trigger } = parts;
  const PopupContainer = 'Positioner' in parts ? parts.Positioner : parts.Viewport;

  describe('composite key propagation', () => {
    let receivedKeys: string[];
    function recordKey(event: KeyboardEvent) {
      receivedKeys.push(event.key);
    }
    beforeEach(() => {
      receivedKeys = [];
      document.addEventListener('keydown', recordKey);
    });
    afterEach(() => {
      document.removeEventListener('keydown', recordKey);
      setApplePlatform(undefined);
    });

    function Editor({ container }: Pick<Dialog.Portal.Props, 'container'>) {
      return (
        <Portal container={container}>
          <PopupContainer>
            <Popup>
              <textarea aria-label="Editor" />
            </Popup>
          </PopupContainer>
        </Portal>
      );
    }

    it.each([
      { name: 'standalone', Wrapper: React.Fragment },
      { name: 'under a Menu.Root with no open menu', Wrapper: Menu.Root },
    ])('lets document listeners receive navigation keys when $name', async ({ Wrapper }) => {
      const { user } = await render(
        <Wrapper>
          <Root open>
            <Editor />
          </Root>
        </Wrapper>,
      );
      const editor = screen.getByRole('textbox', { name: 'Editor' });
      await user.click(editor);
      expect(editor).toHaveFocus();

      await user.keyboard('[ArrowUp][ArrowDown][ArrowLeft][ArrowRight][Home][End]');
      expect(receivedKeys).toEqual([
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'Home',
        'End',
      ]);
    });

    it.each([
      { name: 'outside', inside: false, expectedKeys: ['ArrowRight', 'a', 'Control', 'n', 'p'] },
      { name: 'inside', inside: true, expectedKeys: ['a', 'Control'] },
    ])('keeps focus in a popup portaled $name the toolbar', async ({ inside, expectedKeys }) => {
      setApplePlatform(true);
      const container = React.createRef<HTMLDivElement>();
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button>First</Toolbar.Button>
          <Root modal={false}>
            <Toolbar.Button render={<Trigger />}>Open</Toolbar.Button>
            <Editor container={inside ? container : undefined} />
          </Root>
          <Toolbar.Button>Last</Toolbar.Button>
          <div ref={container} />
        </Toolbar.Root>,
      );
      await user.click(screen.getByRole('button', { name: 'Open' }));
      const editor = screen.getByRole('textbox', { name: 'Editor' });
      await user.click(editor);
      expect(editor).toHaveFocus();
      expect(screen.getByRole('toolbar').contains(editor)).toBe(inside);

      await user.keyboard('[ArrowRight]a{Control>}np{/Control}');
      await flushMicrotasks();
      expect(editor).toHaveFocus();
      expect(receivedKeys).toEqual(expectedKeys);
    });

    it('keeps Ctrl+N inside a popup portaled into a vertical menubar', async () => {
      setApplePlatform(true);
      const container = React.createRef<HTMLDivElement>();
      const { user } = await render(
        <Menubar orientation="vertical">
          <Menu.Root>
            <Menu.Trigger>File</Menu.Trigger>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger>Edit</Menu.Trigger>
          </Menu.Root>
          <div ref={container} />
          <Root open modal={false}>
            <Editor container={container} />
          </Root>
        </Menubar>,
      );
      const editor = screen.getByRole('textbox', { name: 'Editor' });
      await user.click(editor);
      expect(editor).toHaveFocus();
      expect(screen.getByRole('menubar').contains(editor)).toBe(true);

      await user.keyboard('{Control>}n{/Control}');
      await flushMicrotasks();
      expect(editor).toHaveFocus();
    });

    it('keeps the parent submenu open when ArrowLeft is pressed in the popup', async () => {
      const { user } = await render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot defaultOpen>
                  <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item>Item</Menu.Item>
                        <Root open modal={false}>
                          <Editor />
                        </Root>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
      const submenuTrigger = screen.getByRole('menuitem', { name: 'More' });
      const editor = screen.getByRole('textbox', { name: 'Editor' });
      await act(async () => editor.focus());
      expect(editor).toHaveFocus();
      expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');

      await user.keyboard('[ArrowLeft]');
      await flushMicrotasks();
      expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');
      expect(editor).toHaveFocus();
    });

    it.each([
      { name: 'Ctrl+N in a modal popup', key: 'n', modal: true },
      { name: 'Ctrl+P in a modal popup', key: 'p', modal: true },
      { name: 'Ctrl+N in a non-modal popup', key: 'n', modal: false },
      { name: 'Ctrl+P in a non-modal popup', key: 'p', modal: false },
    ])('keeps $name away from the parent menu on Apple platforms', async ({ key, modal }) => {
      setApplePlatform(true);
      const { user } = await render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>First</Menu.Item>
                <Root open modal={modal}>
                  <Editor />
                </Root>
                <Menu.Item>Last</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
      const editor = screen.getByRole('textbox', { name: 'Editor' });
      await user.click(editor);
      expect(editor).toHaveFocus();
      const events: KeyboardEvent[] = [];
      editor.addEventListener('keydown', (event) => events.push(event));

      await user.keyboard(`{Control>}${key}{/Control}`);
      await flushMicrotasks();

      expect(editor).toHaveFocus();
      expect(events.map((event) => [event.key, event.defaultPrevented])).toEqual([
        ['Control', false],
        [key, false],
      ]);
    });
  });
}
