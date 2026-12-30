import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, flushMicrotasks, screen } from '@mui/internal-test-utils';
import type { Dialog } from '@base-ui/react/dialog';
import type { Drawer } from '@base-ui/react/drawer';
import { Menu } from '@base-ui/react/menu';
import { Toolbar } from '@base-ui/react/toolbar';
import type { createRenderer } from '#test-utils';

function OpenMenu({ children }: React.PropsWithChildren) {
  return (
    <Menu.Root open>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup>{children}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function OpenFilterableMenu({ children }: React.PropsWithChildren) {
  return (
    <Menu.FilterProvider>
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Input />
              <Menu.List>{children}</Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

function OpenMenuInToolbar({ children }: React.PropsWithChildren) {
  return (
    <Toolbar.Root>
      <OpenMenu>{children}</OpenMenu>
    </Toolbar.Root>
  );
}

export function dialogPopupKeyTests(
  { Root, Portal, Viewport, Popup, Trigger }: typeof Dialog | typeof Drawer,
  render: ReturnType<typeof createRenderer>['render'],
) {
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
    });

    function Editor({ container }: Pick<Dialog.Portal.Props, 'container'>) {
      return (
        <Portal container={container}>
          <Viewport>
            <Popup>
              <textarea aria-label="Editor" />
            </Popup>
          </Viewport>
        </Portal>
      );
    }

    it.each([
      { name: 'standalone', Wrapper: React.Fragment },
      { name: 'under a Menu.Root with no open menu', Wrapper: Menu.Root },
      { name: 'inside an open Menu', Wrapper: OpenMenu },
      { name: 'inside an open filterable Menu', Wrapper: OpenFilterableMenu },
      { name: 'inside an open Menu in a Toolbar', Wrapper: OpenMenuInToolbar },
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
      { name: 'outside', inside: false, expectedKeys: ['ArrowRight', 'a'] },
      { name: 'inside', inside: true, expectedKeys: ['a'] },
    ])('keeps focus in a popup portaled $name the toolbar', async ({ inside, expectedKeys }) => {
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

      await user.keyboard('[ArrowRight]a');
      await flushMicrotasks();
      expect(editor).toHaveFocus();
      expect(receivedKeys).toEqual(expectedKeys);
    });

    it('keeps focus in a popup nested in a Menu and portaled inside the toolbar', async () => {
      const container = React.createRef<HTMLDivElement>();
      const { user } = await render(
        <Toolbar.Root>
          <Toolbar.Button>First</Toolbar.Button>
          <OpenMenu>
            <Root open modal={false}>
              <Editor container={container} />
            </Root>
          </OpenMenu>
          <Toolbar.Button>Last</Toolbar.Button>
          <div ref={container} />
        </Toolbar.Root>,
      );
      const editor = screen.getByRole('textbox', { name: 'Editor' });
      await user.click(editor);
      expect(editor).toHaveFocus();
      expect(screen.getByRole('toolbar', { hidden: true }).contains(editor)).toBe(true);

      await user.keyboard('[ArrowRight]');
      await flushMicrotasks();
      expect(editor).toHaveFocus();
      expect(receivedKeys).toEqual([]);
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
  });
}
