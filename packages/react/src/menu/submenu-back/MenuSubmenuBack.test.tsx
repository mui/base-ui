import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as React from 'react';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { createRenderer, describeConformance, resetBrowserPointer } from '#test-utils';

describe('<Menu.SubmenuBack />', () => {
  beforeEach(async () => {
    await resetBrowserPointer();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  describeConformance(<Menu.SubmenuBack />, () => ({
    refInstanceof: window.HTMLDivElement,
    button: true,
    render: (node) =>
      render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot open>
                  <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                  <Menu.SubmenuPanel>{node}</Menu.SubmenuPanel>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      ),
  }));

  it('throws when rendered outside Menu.SubmenuRoot', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(
        render(
          <Menu.Root open>
            <Menu.SubmenuBack>Back</Menu.SubmenuBack>
          </Menu.Root>,
        ),
      ).rejects.toThrow('<Menu.SubmenuBack> must be placed in <Menu.SubmenuRoot>.');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('closes only the current submenu and returns focus to its trigger', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Settings</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Account</Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>Playback</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.SubmenuBack>Back to Settings</Menu.SubmenuBack>
                  <Menu.Item>Normal</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Playback' }));

    const backItem = await screen.findByRole('menuitem', { name: 'Back to Settings' });
    expect(backItem).toBeVisible();

    await user.click(backItem);

    expect(screen.queryByRole('menuitem', { name: 'Back to Settings' })).toBe(null);
    const submenuTrigger = screen.getByRole('menuitem', { name: 'Playback' });
    expect(submenuTrigger).toBeVisible();
    await waitFor(() => {
      expect(submenuTrigger).toHaveFocus();
    });
  });

  it('does not close when disabled', async () => {
    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot defaultOpen>
                <Menu.SubmenuTrigger>Playback</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.SubmenuBack disabled>Back</Menu.SubmenuBack>
                  <Menu.Item>Normal</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const backItem = screen.getByRole('menuitem', { name: 'Back' });
    expect(backItem).toHaveAttribute('data-disabled');

    await user.click(backItem);
    expect(screen.getByRole('menuitem', { name: 'Normal' })).toBeVisible();
  });

  it('does not close when onClick prevents Base UI handler', async () => {
    const onClick = vi.fn((event: React.MouseEvent & { preventBaseUIHandler: () => void }) => {
      event.preventBaseUIHandler();
    });

    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot defaultOpen>
                <Menu.SubmenuTrigger>Playback</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.SubmenuBack onClick={onClick}>Back</Menu.SubmenuBack>
                  <Menu.Item>Normal</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.click(screen.getByRole('menuitem', { name: 'Back' }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('menuitem', { name: 'Normal' })).toBeVisible();
  });

  it.each([{ key: 'Enter' }, { key: ' ' }])(
    'closes the submenu when activated with $key',
    async ({ key }) => {
      const { user } = await render(
        <DirectionProvider direction="ltr">
          <Menu.Root open>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuRoot defaultOpen>
                    <Menu.SubmenuTrigger>Playback</Menu.SubmenuTrigger>
                    <Menu.SubmenuPanel>
                      <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                      <Menu.Item>Normal</Menu.Item>
                    </Menu.SubmenuPanel>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </DirectionProvider>,
      );

      const backItem = screen.getByRole('menuitem', { name: 'Back' });
      await act(() => backItem.focus());
      expect(backItem).toHaveFocus();

      await user.keyboard(key === ' ' ? ' ' : `{${key}}`);

      expect(screen.queryByRole('menuitem', { name: 'Normal' })).toBe(null);
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'Playback' })).toHaveFocus();
      });
    },
  );
});
