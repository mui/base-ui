import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as React from 'react';
import { act, screen, waitFor } from '@mui/internal-test-utils';
import { Menu } from '@base-ui/react/menu';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { createRenderer, describeConformance, resetBrowserPointer } from '#test-utils';

describe('<Menu.SubmenuPanel />', () => {
  beforeEach(async () => {
    await resetBrowserPointer();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  describeConformance(<Menu.SubmenuPanel />, () => ({
    refInstanceof: window.HTMLDivElement,
    render: (node) =>
      render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot open>
                  <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                  {node}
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
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuPanel />
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        ),
      ).rejects.toThrow('<Menu.SubmenuPanel> must be placed in <Menu.SubmenuRoot>.');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('opens on click, hides parent items, sets ARIA attributes, and moves focus into the panel', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Settings</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Account</Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>Playback speed</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel data-testid="panel">
                  <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                  <Menu.Item>Normal</Menu.Item>
                  <Menu.Item>2x</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const submenuTrigger = await screen.findByRole('menuitem', { name: 'Playback speed' });
    expect(submenuTrigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(submenuTrigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(submenuTrigger);

    const panel = await screen.findByTestId('panel');
    expect(panel).toBeVisible();
    expect(panel).toHaveAttribute('role', 'menu');
    expect(panel).toHaveAttribute('data-open');
    expect(panel).toHaveAttribute('data-nested');
    expect(panel).toHaveAttribute('aria-labelledby', submenuTrigger.id);
    expect(submenuTrigger).toHaveAttribute('aria-controls', panel.id);
    expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('menuitem', { name: 'Account' })).toBe(null);

    await waitFor(() => {
      expect(panel).toHaveFocus();
    });
  });

  it('does not open on hover by default, but honors explicit openOnHover={true}', async () => {
    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger delay={0}>Default inline</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.Item>Inline child</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger delay={0} openOnHover>
                  Hover inline
                </Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.Item>Hover child</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.hover(screen.getByRole('menuitem', { name: 'Default inline' }));
    expect(screen.queryByRole('menuitem', { name: 'Inline child' })).toBe(null);

    await user.hover(screen.getByRole('menuitem', { name: 'Hover inline' }));
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Hover child' })).toBeVisible();
    });
  });

  it.each([
    { name: 'LTR', direction: 'ltr' as const, openKey: '{ArrowRight}', closeKey: '{ArrowLeft}' },
    { name: 'RTL', direction: 'rtl' as const, openKey: '{ArrowLeft}', closeKey: '{ArrowRight}' },
  ])(
    'navigates into and back out of a drilldown submenu with arrow keys in $name',
    async ({ direction, openKey, closeKey }) => {
      const { user } = await render(
        <DirectionProvider direction={direction}>
          <Menu.Root open>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Account</Menu.Item>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger>Quality</Menu.SubmenuTrigger>
                    <Menu.SubmenuPanel>
                      <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                      <Menu.Item>1080p</Menu.Item>
                      <Menu.Item>720p</Menu.Item>
                    </Menu.SubmenuPanel>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </DirectionProvider>,
      );

      const submenuTrigger = screen.getByRole('menuitem', { name: 'Quality' });
      await act(() => submenuTrigger.focus());
      expect(submenuTrigger).toHaveFocus();

      await user.keyboard(openKey);

      const backItem = screen.getByRole('menuitem', { name: 'Back' });
      const hdItem = screen.getByRole('menuitem', { name: '1080p' });
      const sdItem = screen.getByRole('menuitem', { name: '720p' });

      await waitFor(() => {
        expect(backItem).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}');
      expect(hdItem).toHaveFocus();

      await user.keyboard('{End}');
      expect(sdItem).toHaveFocus();

      await user.keyboard(closeKey);

      expect(screen.queryByRole('menuitem', { name: '1080p' })).toBe(null);
      await waitFor(() => {
        expect(submenuTrigger).toHaveFocus();
      });
    },
  );

  it('closes only the active submenu on Escape by default and closes the whole menu when closeParentOnEsc={true}', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Settings</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>Audio</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.Item>Stereo</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
              <Menu.SubmenuRoot closeParentOnEsc>
                <Menu.SubmenuTrigger>Display</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.Item>Dark mode</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const rootTrigger = screen.getByRole('button', { name: 'Settings' });
    await user.click(rootTrigger);

    // Default closeParentOnEsc={false}: closes only the Audio submenu.
    await user.click(await screen.findByRole('menuitem', { name: 'Audio' }));
    expect(await screen.findByRole('menuitem', { name: 'Stereo' })).toBeVisible();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menuitem', { name: 'Stereo' })).toBe(null);
    expect(screen.getByRole('menuitem', { name: 'Audio' })).toBeVisible();

    // closeParentOnEsc={true}: closes both Display submenu and root menu.
    await user.click(screen.getByRole('menuitem', { name: 'Display' }));
    expect(await screen.findByRole('menuitem', { name: 'Dark mode' })).toBeVisible();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBe(null);
    await waitFor(() => {
      expect(rootTrigger).toHaveFocus();
    });
  });

  it('closes the entire menu when a leaf item with closeOnClick is pressed, and keeps it open otherwise', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Settings</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>Options</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel>
                  <Menu.Item closeOnClick={false}>Stay open</Menu.Item>
                  <Menu.Item>Apply and close</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const rootTrigger = screen.getByRole('button', { name: 'Settings' });
    await user.click(rootTrigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Options' }));

    await user.click(await screen.findByRole('menuitem', { name: 'Stay open' }));
    expect(screen.getByRole('menuitem', { name: 'Apply and close' })).toBeVisible();

    await user.click(screen.getByRole('menuitem', { name: 'Apply and close' }));
    expect(screen.queryByRole('menu')).toBe(null);
    await waitFor(() => {
      expect(rootTrigger).toHaveFocus();
    });
  });

  it('supports multi-level drilldown nesting and preserves intermediate submenu state', async () => {
    function MultiLevelMenu() {
      const [level1Note, setLevel1Note] = React.useState(false);

      return (
        <Menu.Root>
          <Menu.Trigger>Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Root item</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>Level 1</Menu.SubmenuTrigger>
                  <Menu.SubmenuPanel>
                    <Menu.SubmenuBack>Back to Root</Menu.SubmenuBack>
                    <Menu.CheckboxItem
                      checked={level1Note}
                      onCheckedChange={setLevel1Note}
                      closeOnClick={false}
                    >
                      Toggle flag ({level1Note ? 'on' : 'off'})
                    </Menu.CheckboxItem>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger>Level 2</Menu.SubmenuTrigger>
                      <Menu.SubmenuPanel>
                        <Menu.SubmenuBack>Back to Level 1</Menu.SubmenuBack>
                        <Menu.Item>Deep leaf</Menu.Item>
                      </Menu.SubmenuPanel>
                    </Menu.SubmenuRoot>
                  </Menu.SubmenuPanel>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { user } = await render(<MultiLevelMenu />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Level 1' }));

    await user.click(await screen.findByRole('menuitemcheckbox', { name: 'Toggle flag (off)' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Toggle flag (on)' })).toBeVisible();

    await user.click(screen.getByRole('menuitem', { name: 'Level 2' }));
    expect(await screen.findByRole('menuitem', { name: 'Deep leaf' })).toBeVisible();
    expect(screen.queryByRole('menuitemcheckbox', { name: 'Toggle flag (on)' })).toBe(null);

    await user.click(screen.getByRole('menuitem', { name: 'Back to Level 1' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Toggle flag (on)' })).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Level 2' })).toHaveFocus();
    });

    await user.click(screen.getByRole('menuitem', { name: 'Back to Root' }));
    expect(screen.getByRole('menuitem', { name: 'Root item' })).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Level 1' })).toHaveFocus();
    });
  });

  it('closes all open drilldown submenus on outside press and reopens at root', async () => {
    const { user } = await render(
      <div>
        <button type="button">Outside</button>
        <Menu.Root>
          <Menu.Trigger>Settings</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Root item</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>Nested</Menu.SubmenuTrigger>
                  <Menu.SubmenuPanel>
                    <Menu.Item>Nested item</Menu.Item>
                  </Menu.SubmenuPanel>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Settings' });
    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Nested' }));
    expect(await screen.findByRole('menuitem', { name: 'Nested item' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('menu')).toBe(null);

    await user.click(trigger);
    expect(await screen.findByRole('menuitem', { name: 'Root item' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Nested item' })).toBe(null);
  });

  it.each([
    { name: 'LTR', direction: 'ltr' as const, forward: 'right', backward: 'left' },
    { name: 'RTL', direction: 'rtl' as const, forward: 'left', backward: 'right' },
  ])(
    'integrates with Menu.Viewport and exposes $name activation directions',
    async ({ direction, forward, backward }) => {
      const { user } = await render(
        <DirectionProvider direction={direction}>
          <Menu.Root>
            <Menu.Trigger>Settings</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Viewport data-testid="viewport">
                    <Menu.Item>Account</Menu.Item>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger>Playback</Menu.SubmenuTrigger>
                      <Menu.SubmenuPanel>
                        <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                        <Menu.Item>Normal</Menu.Item>
                      </Menu.SubmenuPanel>
                    </Menu.SubmenuRoot>
                  </Menu.Viewport>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </DirectionProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Settings' }));
      const viewport = await screen.findByTestId('viewport');
      expect(viewport).not.toHaveAttribute('data-activation-direction');

      await user.click(screen.getByRole('menuitem', { name: 'Playback' }));
      expect(await screen.findByRole('menuitem', { name: 'Normal' })).toBeVisible();
      expect(viewport).toHaveAttribute('data-activation-direction', forward);

      await user.click(screen.getByRole('menuitem', { name: 'Back' }));
      expect(await screen.findByRole('menuitem', { name: 'Account' })).toBeVisible();
      expect(viewport).toHaveAttribute('data-activation-direction', backward);
    },
  );

  it.each([{ key: 'Enter' }, { key: ' ' }])(
    'opens on $key and focuses the first item in the panel',
    async ({ key }) => {
      const { user } = await render(
        <Menu.Root open>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>Quality</Menu.SubmenuTrigger>
                  <Menu.SubmenuPanel>
                    <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                    <Menu.Item>1080p</Menu.Item>
                  </Menu.SubmenuPanel>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const submenuTrigger = screen.getByRole('menuitem', { name: 'Quality' });
      await act(() => submenuTrigger.focus());
      expect(submenuTrigger).toHaveFocus();

      await user.keyboard(key === ' ' ? ' ' : `{${key}}`);

      const backItem = screen.getByRole('menuitem', { name: 'Back' });
      await waitFor(() => {
        expect(backItem).toHaveFocus();
      });
    },
  );

  it('supports controlled open/onOpenChange and defaultOpen on Menu.SubmenuRoot', async () => {
    function ControlledDrilldown() {
      const [open, setOpen] = React.useState(false);

      return (
        <div>
          <button type="button" onClick={() => setOpen(true)}>
            Open submenu externally
          </button>
          <Menu.Root open>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Root item</Menu.Item>
                  <Menu.SubmenuRoot open={open} onOpenChange={setOpen}>
                    <Menu.SubmenuTrigger>Controlled</Menu.SubmenuTrigger>
                    <Menu.SubmenuPanel>
                      <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                      <Menu.Item>Controlled item</Menu.Item>
                    </Menu.SubmenuPanel>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      );
    }

    const { user } = await render(<ControlledDrilldown />);

    expect(screen.getByRole('menuitem', { name: 'Root item' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Controlled item' })).toBe(null);

    await user.click(screen.getByRole('button', { name: 'Open submenu externally' }));
    expect(screen.getByRole('menuitem', { name: 'Controlled item' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Root item' })).toBe(null);

    await user.click(screen.getByRole('menuitem', { name: 'Back' }));
    expect(screen.getByRole('menuitem', { name: 'Root item' })).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Controlled item' })).toBe(null);
  });

  it('supports keepMounted on Menu.SubmenuPanel', async () => {
    const { user } = await render(
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                <Menu.SubmenuPanel keepMounted data-testid="panel">
                  <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                  <Menu.Item>Kept item</Menu.Item>
                </Menu.SubmenuPanel>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const panel = screen.getByTestId('panel');
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute('data-closed');
    expect(panel).not.toBeVisible();

    await user.click(screen.getByRole('menuitem', { name: 'More' }));
    await waitFor(() => {
      expect(panel).toHaveAttribute('data-open');
    });
    expect(panel).toBeVisible();
  });

  it('preserves Menu.Viewport current container and snapshots previous content during transitions', async () => {
    const { user } = await render(
      <Menu.Root>
        <Menu.Trigger>Settings</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Viewport data-testid="viewport">
                <Menu.Item>Account</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>Playback</Menu.SubmenuTrigger>
                  <Menu.SubmenuPanel>
                    <Menu.SubmenuBack>Back</Menu.SubmenuBack>
                    <Menu.Item>Normal</Menu.Item>
                  </Menu.SubmenuPanel>
                </Menu.SubmenuRoot>
              </Menu.Viewport>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const viewport = await screen.findByTestId('viewport');
    const currentContainer = viewport.querySelector('[data-current]');
    expect(currentContainer).not.toBe(null);

    await user.click(screen.getByRole('menuitem', { name: 'Playback' }));
    expect(await screen.findByRole('menuitem', { name: 'Normal' })).toBeVisible();
    expect(viewport.querySelector('[data-current]')).toBe(currentContainer);
  });
});
