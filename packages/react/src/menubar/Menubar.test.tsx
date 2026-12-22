import { afterEach, expect, vi, describe, beforeEach, it, onTestFinished } from 'vitest';
import * as React from 'react';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import {
  createRenderer,
  describeConformance,
  isJSDOM,
  isScrollLocked,
  pressWithTouch,
  resetBrowserPointer,
  wait,
} from '#test-utils';
import { platform } from '@base-ui/utils/platform';
import { Menubar } from '@base-ui/react/menubar';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Menu } from '@base-ui/react/menu';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';

describe('<Menubar />', () => {
  beforeEach(async () => {
    await resetBrowserPointer();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  describeConformance(<Menubar />, () => ({
    render: (node) => {
      return render(<Menubar>{node}</Menubar>);
    },
    refInstanceof: window.HTMLDivElement,
  }));

  it('ignores a delayed touch click immediately after focus opens another menu', async () => {
    const { user } = await render(<ContainedTriggerMenubar />);

    await user.click(screen.getByTestId('file-trigger'));
    await screen.findByTestId('file-menu');

    const editTrigger = screen.getByTestId('edit-trigger');

    // The focus-open below starts a 300ms wall-clock cooldown during which touch clicks
    // are ignored. Freeze timers so the cooldown cannot expire before the first click
    // on a loaded machine, and advance past its expiry explicitly.
    vi.useFakeTimers();
    try {
      await act(async () => {
        editTrigger.focus();
      });
      screen.getByTestId('edit-menu');

      fireEvent(
        editTrigger,
        new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }),
      );
      expect(screen.queryByTestId('edit-menu')).not.toBe(null);

      await act(async () => {
        vi.advanceTimersByTime(310);
      });
    } finally {
      vi.useRealTimers();
    }

    fireEvent(
      editTrigger,
      new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }),
    );

    await waitFor(() => {
      expect(screen.queryByTestId('edit-menu')).toBe(null);
    });
  });

  it('keeps a controlled menu open on a delayed touch click it ignores, until the cooldown ends', async () => {
    const onEditOpenChange = vi.fn();

    function ControlledEditMenubar() {
      const [editOpen, setEditOpen] = React.useState(false);
      return (
        <Menubar>
          <Menu.Root>
            <Menu.Trigger data-testid="file-trigger">File</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="file-menu">
                <Menu.Popup>
                  <Menu.Item>Open</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root
            open={editOpen}
            onOpenChange={(nextOpen, eventDetails) => {
              onEditOpenChange(nextOpen, eventDetails.reason);
              setEditOpen(nextOpen);
            }}
          >
            <Menu.Trigger data-testid="edit-trigger">Edit</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="edit-menu">
                <Menu.Popup>
                  <Menu.Item>Copy</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>
      );
    }

    const { user } = await render(<ControlledEditMenubar />);

    await user.click(screen.getByTestId('file-trigger'));
    await screen.findByTestId('file-menu');

    const editTrigger = screen.getByTestId('edit-trigger');

    // Freeze timers so the 300ms touch-click cooldown started by the focus-open is still
    // active when the trigger is clicked.
    vi.useFakeTimers();
    try {
      await act(async () => {
        editTrigger.focus();
      });
      screen.getByTestId('edit-menu');
      expect(onEditOpenChange).toHaveBeenLastCalledWith(true, 'trigger-focus');

      fireEvent(
        editTrigger,
        new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }),
      );
      expect(onEditOpenChange).toHaveBeenLastCalledWith(true, 'trigger-focus');
      expect(editTrigger).toHaveAttribute('data-popup-open');

      await act(async () => {
        vi.advanceTimersByTime(310);
      });
    } finally {
      vi.useRealTimers();
    }

    // Once the cooldown ends, a touch click closes the menu again.
    fireEvent(
      editTrigger,
      new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }),
    );

    expect(onEditOpenChange).toHaveBeenLastCalledWith(false, 'trigger-press');
    await waitFor(() => {
      expect(screen.queryByTestId('edit-menu')).toBe(null);
    });
  });

  it('closes on a touch item click immediately after focus opens another menu', async () => {
    const { user } = await render(<ContainedTriggerMenubar />);

    await user.click(screen.getByTestId('file-trigger'));
    await screen.findByTestId('file-menu');

    // Freeze timers so the 300ms touch-click cooldown started by the focus-open is still
    // active when the item is clicked.
    vi.useFakeTimers();
    try {
      await act(async () => {
        screen.getByTestId('edit-trigger').focus();
      });

      fireEvent(
        screen.getByTestId('edit-item-1'),
        new PointerEvent('click', { bubbles: true, cancelable: true, pointerType: 'touch' }),
      );
    } finally {
      vi.useRealTimers();
    }

    await waitFor(() => {
      expect(screen.queryByTestId('edit-menu')).toBe(null);
    });
  });

  it('keeps focus on an outside target when a triggerless menubar menu closes', async () => {
    function TestComponent() {
      const [open, setOpen] = React.useState(true);

      return (
        <React.Fragment>
          <button data-testid="outside" type="button">
            Outside
          </button>
          <Menubar>
            <Menu.Root open={open} onOpenChange={setOpen}>
              <Menu.Portal keepMounted>
                <Menu.Positioner>
                  <Menu.Popup data-testid="triggerless-menu">
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menubar>
        </React.Fragment>
      );
    }

    const { user } = await render(<TestComponent />);
    const outside = screen.getByTestId('outside');

    await user.click(outside);

    await waitFor(() => {
      expect(screen.getByTestId('triggerless-menu')).not.toHaveAttribute('data-open');
    });
    expect(outside).toHaveFocus();
  });

  it.skipIf(isJSDOM)(
    'does not reopen a menu opened with the keyboard when another one opens on hover',
    async () => {
      const onFileOpenChange = vi.fn();
      const { userEvent: user } = await import('vitest/browser');
      const { render: vbrRender, cleanup } = await import('vitest-browser-react');
      onTestFinished(() => cleanup());
      await vbrRender(
        <ContainedTriggerMenubar
          onFileOpenChange={(open, details) => onFileOpenChange(open, details.reason)}
        />,
      );

      screen.getByTestId('file-trigger').focus();
      await user.keyboard('{Enter}');
      await screen.findByTestId('file-menu');
      await waitFor(() => {
        expect(screen.getByRole('menubar')).toHaveAttribute('data-has-submenu-open');
      });

      await user.hover(screen.getByTestId('edit-trigger'));
      await screen.findByTestId('edit-menu');
      await waitFor(() => {
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });
      await wait(50);

      expect(screen.queryByTestId('edit-menu')).not.toBe(null);
      expect(onFileOpenChange.mock.calls).toEqual([
        [true, 'trigger-press'],
        [false, 'sibling-open'],
      ]);
    },
  );

  async function renderForNavigation(element: React.JSX.Element) {
    const { user } = await render(element);
    if (isJSDOM) {
      return { user };
    }
    const { userEvent: browserUser } = await import('vitest/browser');
    return {
      user: {
        click: (target: HTMLElement) => act(() => browserUser.click(target)),
        keyboard: (keys: string) => act(() => browserUser.keyboard(keys)),
      },
    };
  }

  it('closes open submenus when navigating to the next menubar item with ArrowRight', async () => {
    const rootOnOpenChange = vi.fn();
    const submenuOnOpenChange = vi.fn();
    const nextOnOpenChange = vi.fn();

    function SpyMenubar() {
      return (
        <Menubar>
          <Menu.Root onOpenChange={rootOnOpenChange}>
            <Menu.Trigger data-testid="menubar-file-trigger">File</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="menubar-file-menu">
                <Menu.Popup>
                  <Menu.Item data-testid="menubar-file-item">Item 1</Menu.Item>
                  <Menu.SubmenuRoot onOpenChange={submenuOnOpenChange}>
                    <Menu.SubmenuTrigger data-testid="menubar-submenu-trigger">
                      Share
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner data-testid="menubar-submenu-menu">
                        <Menu.Popup>
                          <Menu.Item data-testid="menubar-submenu-item">Email</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root onOpenChange={nextOnOpenChange}>
            <Menu.Trigger data-testid="menubar-next-trigger">Edit</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="menubar-next-menu">
                <Menu.Popup>
                  <Menu.Item>Edit Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>
      );
    }

    const { user } = await renderForNavigation(<SpyMenubar />);
    const fileTrigger = screen.getByTestId('menubar-file-trigger');

    await act(async () => {
      fileTrigger.focus();
    });
    await user.keyboard('{Enter}');
    await screen.findByTestId('menubar-file-menu');

    await waitFor(() => {
      expect(screen.getByTestId('menubar-file-item')).toHaveFocus();
    });

    await user.keyboard('{ArrowDown}');
    const submenuTrigger = screen.getByTestId('menubar-submenu-trigger');
    await waitFor(() => {
      expect(submenuTrigger).toHaveFocus();
    });

    await user.keyboard('{ArrowRight}');
    await screen.findByTestId('menubar-submenu-menu');

    await waitFor(() => {
      expect(screen.getByTestId('menubar-submenu-item')).toHaveFocus();
    });

    await user.keyboard('{ArrowRight}');

    expect(await screen.findByTestId('menubar-next-menu')).toBeVisible();
    expect(screen.getByTestId('menubar-next-trigger')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByTestId('menubar-submenu-menu')).toBe(null);
    expect(screen.queryByTestId('menubar-file-menu')).toBe(null);

    expect(submenuOnOpenChange.mock.lastCall?.[0]).toBe(false);
    expect(rootOnOpenChange.mock.lastCall?.[0]).toBe(false);
    expect(nextOnOpenChange.mock.lastCall?.[0]).toBe(true);
  });

  describe.skipIf(isJSDOM)('scroll locking', () => {
    it.each([
      { name: 'unmounted while closed', keepMounted: false },
      { name: 'kept mounted while closed', keepMounted: true },
    ])(
      'applies scroll lock when a touch-opened submenu $name covers the viewport width',
      async ({ keepMounted }) => {
        await render(
          <Menubar modal style={{ display: 'flex' }}>
            <Menu.Root>
              <Menu.Trigger data-testid="file-trigger">File</Menu.Trigger>
              <Menu.Portal keepMounted={keepMounted}>
                <Menu.Positioner data-testid="file-menu" style={{ width: 'calc(100vw - 10px)' }}>
                  <Menu.Popup>
                    <Menu.Item>Open</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menubar>,
        );

        const trigger = screen.getByTestId('file-trigger');

        pressWithTouch(trigger);

        const menu = await screen.findByRole('menu');
        const doc = menu.ownerDocument;

        await waitFor(() => {
          expect(isScrollLocked(doc)).toBe(true);
        });
      },
    );

    it('does not apply scroll lock when a touch-opened submenu is narrower than the viewport', async () => {
      await render(
        <Menubar modal style={{ display: 'flex' }}>
          <Menu.Root>
            <Menu.Trigger data-testid="file-trigger">File</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="file-menu" style={{ width: '240px' }}>
                <Menu.Popup>
                  <Menu.Item>Open</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>,
      );

      const trigger = screen.getByTestId('file-trigger');

      pressWithTouch(trigger);

      const menu = await screen.findByRole('menu');
      const doc = menu.ownerDocument;

      expect(isScrollLocked(doc)).toBe(false);
    });

    it('updates scroll lock when handing off between top-level touch-opened menus', async () => {
      await render(
        <Menubar modal style={{ display: 'flex' }}>
          <Menu.Root>
            <Menu.Trigger data-testid="file-trigger">File</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="file-menu" style={{ width: 'calc(100vw - 10px)' }}>
                <Menu.Popup>
                  <Menu.Item>Open</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger data-testid="edit-trigger">Edit</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="edit-menu" style={{ width: '240px' }}>
                <Menu.Popup>
                  <Menu.Item>Copy</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>,
      );

      const fileTrigger = screen.getByTestId('file-trigger');
      const editTrigger = screen.getByTestId('edit-trigger');
      const doc = fileTrigger.ownerDocument;

      pressWithTouch(fileTrigger);

      await screen.findByTestId('file-menu');

      await waitFor(() => {
        expect(isScrollLocked(doc)).toBe(true);
      });

      pressWithTouch(editTrigger);

      await screen.findByTestId('edit-menu');

      await waitFor(() => {
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });

      await waitFor(() => {
        expect(isScrollLocked(doc)).toBe(false);
      });
    });
  });

  // Detached menus currently interpret the keys as if the menubar were horizontal.
  describe.each([
    { name: 'contained triggers', Component: ContainedTriggerMenubar },
    { name: 'multiple contained triggers', Component: MultipleContainedTriggersMenubar },
  ])('vertical menubar with $name', ({ Component: TestMenubar }) => {
    it('moves between triggers with the main-axis arrow keys when vertical', async () => {
      const { user } = await render(<TestMenubar orientation="vertical" />);

      const firstTrigger = screen.getByTestId('file-trigger');
      await act(async () => {
        firstTrigger.focus();
      });

      await user.keyboard('[ArrowDown]');

      expect(screen.getByTestId('edit-trigger')).toHaveFocus();
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it.each([
      { direction: 'ltr', openKey: 'ArrowRight', oppositeKey: 'ArrowLeft' },
      { direction: 'rtl', openKey: 'ArrowLeft', oppositeKey: 'ArrowRight' },
    ] as const)(
      'opens a menu of a vertical $direction menubar with $openKey',
      async ({ direction, openKey, oppositeKey }) => {
        const { user } = await render(
          <DirectionProvider direction={direction}>
            <TestMenubar orientation="vertical" />
          </DirectionProvider>,
        );

        const firstTrigger = screen.getByTestId('file-trigger');
        await act(async () => {
          firstTrigger.focus();
        });

        await user.keyboard(`[${oppositeKey}]`);
        expect(screen.queryByRole('menu')).toBe(null);

        await user.keyboard(`[${openKey}]`);

        await screen.findByRole('menu');
      },
    );
  });

  // All these tests run for contained, detached and multiple contained triggers.
  // The rendered menubar has the same structure in most cases.
  describe.for([
    { name: 'contained triggers', Component: ContainedTriggerMenubar },
    { name: 'detached triggers', Component: DetachedTriggerMenubar },
    { name: 'multiple contained triggers', Component: MultipleContainedTriggersMenubar },
  ])('when using $name', ({ Component: TestMenubar }) => {
    describe.skipIf(isJSDOM)('click interactions', () => {
      afterEach(async () => {
        const { cleanup } = await import('vitest-browser-react');
        await cleanup();
      });

      it('should open the menu after clicking on its trigger and close it when clicking again', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        const fileTrigger = screen.getByTestId('file-trigger');

        await user.click(fileTrigger, { delay: 30 });
        await screen.findByTestId('file-menu');

        // Click again to close the menu
        await user.click(fileTrigger, { delay: 30 });
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).toBe(null);
        });
      });
    });

    describe.skipIf(isJSDOM)('hover behavior', async () => {
      afterEach(async () => {
        const { cleanup } = await import('vitest-browser-react');
        await cleanup();
      });

      it('should not open submenus on hover when no submenu is already open', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        const fileTrigger = screen.getByTestId('file-trigger');

        await user.hover(fileTrigger);

        // The file menu should not be open because no submenu is already open
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });

      it('should open submenus on hover when another submenu is already open', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        // First click to open the file menu
        const fileTrigger = screen.getByTestId('file-trigger');
        await user.click(fileTrigger);

        await screen.findByTestId('file-menu');
        await waitFor(() => {
          expect(screen.getByRole('menubar')).toHaveAttribute('data-has-submenu-open');
        });

        // Now hover over the edit trigger, it should open because a submenu is already open
        const editTrigger = screen.queryByTestId('edit-trigger');
        expect(editTrigger).not.toBe(null);

        await user.hover(editTrigger!);

        await waitFor(() => {
          expect(screen.queryByTestId('edit-menu')).not.toBe(null);
        });

        // The file menu should now be closed
        expect(screen.queryByTestId('file-menu')).toBe(null);

        // Continue hovering to the view trigger
        const viewTrigger = screen.getByTestId('view-trigger');
        await user.hover(viewTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('view-menu')).not.toBe(null);
        });

        // The edit menu should now be closed
        expect(screen.queryByTestId('edit-menu')).toBe(null);
      });

      it('should open nested submenus on hover when parent menu is open', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        // First click to open the file menu
        const fileTrigger = screen.getByTestId('file-trigger');
        await user.click(fileTrigger);

        await waitFor(() => {
          expect(screen.getByTestId('file-menu')).not.toBe(null);
        });
        await waitFor(() => {
          expect(screen.getByRole('menubar')).toHaveAttribute('data-has-submenu-open');
        });

        await wait(50);

        // Now hover over the share submenu trigger
        const shareTrigger = await screen.findByTestId('share-trigger');
        await user.hover(shareTrigger);

        // The share submenu should open
        await waitFor(() => {
          expect(screen.queryByTestId('share-menu')).not.toBe(null);
        });
      });

      it('should open another menu on hover when a nested submenu is open', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        // First click to open the file menu
        const fileTrigger = screen.getByTestId('file-trigger');
        await user.click(fileTrigger);

        await waitFor(() => {
          expect(screen.getByTestId('file-menu')).not.toBe(null);
        });
        await waitFor(() => {
          expect(screen.getByRole('menubar')).toHaveAttribute('data-has-submenu-open');
        });

        // Now hover over the share submenu trigger
        const shareTrigger = await screen.findByTestId('share-trigger');
        await user.hover(shareTrigger);

        // The share submenu should open
        await waitFor(() => {
          expect(screen.queryByTestId('share-menu')).not.toBe(null);
        });

        // Hover over the first item in the share submenu
        await user.hover(screen.getByTestId('share-item-1'));

        // Now hover over the edit menubar trigger
        const editTrigger = screen.getByTestId('edit-trigger');
        await user.hover(editTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('edit-menu')).not.toBe(null);
        });

        expect(screen.queryByTestId('file-menu')).toBe(null);
        expect(screen.queryByTestId('share-menu')).toBe(null);
      });

      it('should open another menu on hover when a nested submenu was opened with the keyboard', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        screen.getByTestId('file-trigger').focus();
        await user.keyboard('{Enter}');
        await waitFor(() => {
          expect(screen.getByTestId('file-item-1')).toHaveFocus();
        });

        const shareTrigger = screen.getByTestId('share-trigger');
        shareTrigger.focus();
        await user.keyboard('{ArrowRight}');
        await waitFor(() => {
          expect(screen.getByTestId('share-item-1')).toHaveFocus();
        });

        // The closing submenu must not send focus back to the previous menubar trigger.
        const onFileTriggerFocus = vi.fn();
        screen.getByTestId('file-trigger').addEventListener('focus', onFileTriggerFocus);

        await user.hover(screen.getByTestId('edit-trigger'));

        await waitFor(() => {
          expect(screen.queryByTestId('edit-menu')).not.toBe(null);
        });
        await waitFor(() => {
          expect(screen.queryByTestId('share-menu')).toBe(null);
        });
        await wait(50);

        expect(screen.queryByTestId('edit-menu')).not.toBe(null);
        expect(screen.queryByTestId('file-menu')).toBe(null);
        expect(onFileTriggerFocus).toHaveBeenCalledTimes(0);
      });
    });

    describe('focus behavior', () => {
      it('focuses a menubar item without immediately opening the menu', async () => {
        const { user } = await render(<TestMenubar />);

        await user.tab();

        const fileTrigger = screen.getByTestId('file-trigger');
        await waitFor(() => {
          expect(fileTrigger).toHaveFocus();
        });
        expect(screen.queryByTestId('file-menu')).toBe(null);

        await wait(50);

        await user.keyboard('{Enter}');
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).not.toBe(null);
        });
      });
    });

    describe.skipIf(isJSDOM)('closeOnClick on nested items behavior', () => {
      afterEach(async () => {
        const { cleanup } = await import('vitest-browser-react');
        await cleanup();
      });

      it('should respect closeOnClick on nested items when the menu was opened on click', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        const viewTrigger = screen.getByTestId('view-trigger');

        await user.click(viewTrigger, { delay: 30 });
        await screen.findByTestId('view-menu');

        const layoutTrigger = screen.getByTestId('layout-trigger');
        await user.hover(layoutTrigger);

        await screen.findByTestId('layout-menu');

        const layoutItem2 = screen.getByTestId('layout-item-2');
        await user.click(layoutItem2, { delay: 30 });

        // The layout menu should not close after clicking an item
        await waitFor(() => {
          expect(screen.queryByTestId('layout-menu')).not.toBe(null);
        });
      });

      // https://github.com/mui/base-ui/issues/2092
      it('should respect closeOnClick on nested items when the menu was opened on hover', async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        await vbrRender(<TestMenubar />);

        const fileTrigger = screen.getByTestId('file-trigger');
        const viewTrigger = screen.getByTestId('view-trigger');

        await user.click(fileTrigger, { delay: 30 });
        await screen.findByTestId('file-menu');

        await user.hover(viewTrigger);
        await screen.findByTestId('view-menu');

        const layoutTrigger = screen.getByTestId('layout-trigger');
        await user.hover(layoutTrigger);

        await screen.findByTestId('layout-menu');

        const layoutItem2 = screen.getByTestId('layout-item-2');
        await user.click(layoutItem2, { delay: 30 });

        // The layout menu should not close after clicking an item
        await waitFor(() => {
          expect(screen.queryByTestId('layout-menu')).not.toBe(null);
        });
      });
    });

    describe('keyboard interactions', () => {
      it('should navigate between menubar items with arrow keys', async () => {
        const { user } = await render(<TestMenubar />);

        const fileTrigger = screen.getByTestId('file-trigger');
        const editTrigger = screen.getByTestId('edit-trigger');

        // First focus the file trigger
        await act(async () => {
          fileTrigger.focus();
        });

        // Check that file trigger has focus
        await waitFor(() => {
          expect(fileTrigger).toHaveFocus();
        });

        // Use arrow right to navigate to edit trigger
        await user.keyboard('{ArrowRight}');

        // Wait for the edit trigger to get focus
        await waitFor(() => {
          expect(editTrigger).toHaveFocus();
        });
      });

      it('moves focus to the first and last triggers with Home and End', async () => {
        const { user } = await render(<TestMenubar />);

        const fileTrigger = screen.getByTestId('file-trigger');
        const viewTrigger = screen.getByTestId('view-trigger');

        await act(async () => {
          fileTrigger.focus();
        });

        await user.keyboard('{End}');
        await waitFor(() => {
          expect(viewTrigger).toHaveFocus();
        });

        await user.keyboard('{Home}');
        await waitFor(() => {
          expect(fileTrigger).toHaveFocus();
        });
      });

      it('should open the menu with Space key', async () => {
        const { user } = await render(<TestMenubar />);
        const fileTrigger = screen.getByTestId('file-trigger');

        // Focus the file trigger
        await act(async () => {
          fileTrigger.focus();
        });

        // Press Space key to open menu
        await user.keyboard(' ');

        // Menu should be open
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).not.toBe(null);
        });
      });

      it('should navigate within the menu using arrow keys', async () => {
        const { user } = await render(<TestMenubar />);
        const fileTrigger = screen.getByTestId('file-trigger');

        // Focus and open file menu
        await act(async () => {
          fileTrigger.focus();
        });
        await user.keyboard('{Enter}');

        // File menu should be open
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).not.toBe(null);
        });

        // First item should be focused automatically
        const firstItem = screen.getByTestId('file-item-1');
        await waitFor(() => {
          expect(firstItem).toHaveFocus();
        });

        // Navigate down to second item
        await user.keyboard('{ArrowDown}');
        const secondItem = screen.getByTestId('file-item-2');
        await waitFor(() => {
          expect(secondItem).toHaveFocus();
        });

        // Navigate down to submenu trigger
        await user.keyboard('{ArrowDown}');
        const shareTrigger = screen.getByTestId('share-trigger');
        await waitFor(() => {
          expect(shareTrigger).toHaveFocus();
        });
      });

      it('should open the submenu with right arrow key', async () => {
        const { user } = await render(<TestMenubar />);
        const fileTrigger = screen.getByTestId('file-trigger');

        // Focus and open file menu
        await act(async () => {
          fileTrigger.focus();
        });
        await user.keyboard('{Enter}');
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).not.toBe(null);
        });

        await waitFor(() => {
          expect(screen.getByTestId('file-item-1')).toHaveFocus();
        });

        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(screen.getByTestId('file-item-2')).toHaveFocus();
        });

        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(screen.getByTestId('share-trigger')).toHaveFocus();
        });

        // Arrow right should open submenu
        await user.keyboard('{ArrowRight}');

        // Share submenu should be open
        await waitFor(() => {
          expect(screen.queryByTestId('share-menu')).not.toBe(null);
        });

        // First submenu item should be focused
        const submenuItem = screen.getByTestId('share-item-1');
        await waitFor(() => {
          expect(submenuItem).toHaveFocus();
        });
      });

      it.skipIf(isJSDOM)('should close the menu with Escape key', async () => {
        const { user } = await render(<TestMenubar />);
        const fileTrigger = screen.getByTestId('file-trigger');

        // Focus and open file menu
        await act(async () => {
          fileTrigger.focus();
        });

        await user.keyboard('{Enter}');

        // Menu should be open
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).not.toBe(null);
        });

        // Press Escape to close
        await user.keyboard('{Escape}');

        // Menu should be closed
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).toBe(null);
        });
      });

      it('should close submenu with left arrow key and return focus to submenu trigger', async () => {
        const { user } = await render(<TestMenubar />);
        const fileTrigger = screen.getByTestId('file-trigger');

        // Focus and open file menu
        await act(async () => {
          fileTrigger.focus();
        });
        await user.keyboard('{Enter}');
        await waitFor(() => {
          expect(screen.getByTestId('file-item-1')).toHaveFocus();
        });

        // Navigate to submenu trigger
        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(screen.getByTestId('file-item-2')).toHaveFocus();
        });

        await user.keyboard('{ArrowDown}');

        const shareTrigger = screen.getByTestId('share-trigger');
        await waitFor(() => {
          expect(shareTrigger).toHaveFocus();
        });

        // Open submenu
        await user.keyboard('{ArrowRight}');
        await waitFor(() => {
          expect(screen.queryByTestId('share-menu')).not.toBe(null);
        });
        // The submenu focuses its first item a frame after opening.
        await waitFor(() => {
          expect(screen.getByTestId('share-item-1')).toHaveFocus();
        });

        // Close submenu with left arrow
        await user.keyboard('{ArrowLeft}');

        // Submenu should be closed
        await waitFor(() => {
          expect(screen.queryByTestId('share-menu')).toBe(null);
        });

        // Focus should return to submenu trigger
        expect(shareTrigger).toHaveFocus();
      });

      it('switches to the next menu with ArrowRight while a menu is open', async () => {
        const { user } = await renderForNavigation(<TestMenubar />);
        await user.keyboard('{Tab}{Enter}');
        await expectOpenMenu('file');
        await waitFor(() => expect(screen.getByTestId('file-item-1')).toHaveFocus());

        await user.keyboard('{ArrowRight}');
        await expectOpenMenu('edit');
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });
    });

    async function expectOpenMenu(name: string) {
      const popup = await screen.findByTestId(`${name}-menu`);
      const trigger = screen.getByTestId(`${name}-trigger`);
      await waitFor(() => {
        expect(trigger === document.activeElement || popup.contains(document.activeElement)).toBe(
          true,
        );
      });
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(popup).toBeVisible();
    }

    describe('mixed mouse and keyboard interactions', () => {
      it('allows keyboard navigation after opening a menu with a mouse click', async () => {
        const { user } = await renderForNavigation(<TestMenubar />);
        await user.click(screen.getByTestId('file-trigger'));
        const fileMenu = await screen.findByTestId('file-menu');
        expect(fileMenu).toBeVisible();
        await waitFor(() =>
          expect(fileMenu).toContainElement(document.activeElement as HTMLElement),
        );

        await user.keyboard('{ArrowDown}');
        await expectOpenMenu('file');
        await waitFor(() => expect(screen.getByTestId('file-item-1')).toHaveFocus());
        await user.keyboard('{ArrowDown}');
        await waitFor(() => expect(screen.getByTestId('file-item-2')).toHaveFocus());
      });

      // Firefox doesn't open the next menu when the pointer is still over the clicked trigger.
      it.skipIf(platform.engine.gecko)(
        'switches menus with the keyboard after opening with a mouse click',
        async () => {
          const { user } = await renderForNavigation(<TestMenubar />);
          await user.click(screen.getByTestId('file-trigger'));
          const fileMenu = await screen.findByTestId('file-menu');
          expect(fileMenu).toBeVisible();
          await waitFor(() =>
            expect(fileMenu).toContainElement(document.activeElement as HTMLElement),
          );

          await user.keyboard('{ArrowRight}');
          await expectOpenMenu('edit');
          expect(screen.queryByTestId('file-menu')).toBe(null);
        },
      );
    });

    describe.skipIf(!isJSDOM)('touch interactions', () => {
      it('closes the entire tree on a single outside press after opening a submenu', async () => {
        await render(
          <div>
            <TestMenubar />
            <button data-testid="outside">Outside</button>
          </div>,
        );

        const fileTrigger = screen.getByTestId('file-trigger');

        pressWithTouch(fileTrigger);

        await screen.findByTestId('file-menu');

        const shareTrigger = await screen.findByTestId('share-trigger');
        pressWithTouch(shareTrigger);

        await screen.findByTestId('share-menu');

        const outside = screen.getByTestId('outside');
        pressWithTouch(outside);

        // The submenu lives inside the file menu, so it is gone once the file menu closes.
        await waitFor(() => {
          expect(screen.queryByTestId('file-menu')).toBe(null);
        });
        expect(screen.queryByTestId('share-menu')).toBe(null);
      });
    });

    describe.skipIf(!isJSDOM)('prop: loopFocus', () => {
      describe('when loopFocus == true', () => {
        it('should loop around to the first item after the last one', async () => {
          const { user } = await render(<TestMenubar loopFocus />);

          const firstItem = screen.getByTestId('file-trigger');
          await act(async () => {
            firstItem.focus();
          });

          await user.keyboard('{ArrowRight}');
          await user.keyboard('{ArrowRight}');

          const lastItem = screen.getByTestId('view-trigger');
          expect(lastItem).toHaveFocus();

          await user.keyboard('{ArrowRight}');
          expect(firstItem).toHaveFocus();
        });

        it('should loop around to the last item after the first one', async () => {
          const { user } = await render(<TestMenubar loopFocus />);

          const fileTrigger = screen.getByTestId('file-trigger');
          await act(async () => {
            fileTrigger.focus();
          });

          await waitFor(() => {
            expect(fileTrigger).toHaveFocus();
          });

          await user.keyboard('{ArrowLeft}');
          const lastItem = screen.getByTestId('view-trigger');
          await waitFor(() => {
            expect(lastItem).toHaveFocus();
          });
        });
      });

      describe('when loopFocus == false', () => {
        it('should stay on the last item when navigating beyond it', async () => {
          const { user } = await render(<TestMenubar loopFocus={false} />);

          const fileTrigger = screen.getByTestId('file-trigger');
          await act(async () => {
            fileTrigger.focus();
          });

          await user.keyboard('{ArrowRight}');
          await waitFor(() => {
            expect(screen.queryByTestId('edit-trigger')).not.toBe(null);
          });

          await user.keyboard('{ArrowRight}');

          const lastItem = screen.getByTestId('view-trigger');
          await waitFor(() => {
            expect(lastItem).toHaveFocus();
          });

          await user.keyboard('{ArrowRight}');
          await waitFor(() => {
            expect(lastItem).toHaveFocus();
          });
        });

        it('should stay on the first item when navigating before it', async () => {
          const { user } = await render(<TestMenubar loopFocus={false} />);

          const firstItem = screen.getByTestId('file-trigger');
          await act(async () => {
            firstItem.focus();
          });

          await user.keyboard('{ArrowLeft}');
          expect(firstItem).toHaveFocus();
        });
      });
    });

    describe('prop: disabled', () => {
      it('disables child menus when menubar is disabled', async () => {
        const { user } = await render(<TestMenubar disabled />);

        const fileTrigger = screen.getByTestId('file-trigger');

        // Trigger should be disabled
        expect(fileTrigger).toHaveAttribute('disabled');

        // It should not be reachable via Tab
        await user.tab();
        expect(fileTrigger).not.toHaveFocus();
        expect(document.body).toHaveFocus();

        // Clicking should not open the menu
        await user.click(fileTrigger);
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });

      it.each([
        { name: 'Strict Mode', strict: true },
        { name: 'no Strict Mode', strict: false },
      ])(
        'opens a menu with ArrowDown once the menubar is enabled after mount ($name)',
        async ({ strict }) => {
          const { setProps, user } = await render(<TestMenubar disabled />, { strict });

          await setProps({ disabled: false });

          const fileTrigger = screen.getByTestId('file-trigger');
          await act(async () => {
            fileTrigger.focus();
          });
          expect(fileTrigger).toHaveFocus();
          expect(screen.queryByTestId('file-menu')).toBe(null);

          await user.keyboard('[ArrowDown]');

          await screen.findByTestId('file-menu');
        },
      );
    });

    it.skipIf(isJSDOM)(
      'correctly opens new menu on hover after clicking on its trigger and entering from hover (#2222)',
      async () => {
        const { userEvent: user } = await import('vitest/browser');
        const { render: vbrRender, cleanup } = await import('vitest-browser-react');

        try {
          await vbrRender(<TestMenubar />);

          const fileTrigger = screen.getByTestId('file-trigger');
          const editTrigger = screen.getByTestId('edit-trigger');
          await user.click(fileTrigger);

          await waitFor(() => {
            expect(screen.queryByTestId('file-menu')).not.toBe(null);
          });
          await waitFor(() => {
            expect(screen.getByRole('menubar')).toHaveAttribute('data-has-submenu-open');
          });

          await user.hover(editTrigger);

          await waitFor(() => {
            expect(screen.queryByTestId('edit-menu')).not.toBe(null);
          });

          await user.click(editTrigger);

          await waitFor(() => {
            expect(screen.queryByTestId('edit-menu')).toBe(null);
          });
          await waitFor(() => {
            expect(screen.getByRole('menubar')).not.toHaveAttribute('data-has-submenu-open');
          });

          await user.click(fileTrigger);

          await waitFor(() => {
            expect(screen.queryByTestId('file-menu')).not.toBe(null);
          });
          await waitFor(() => {
            expect(screen.getByRole('menubar')).toHaveAttribute('data-has-submenu-open');
          });

          await user.hover(editTrigger);

          await waitFor(() => {
            expect(screen.queryByTestId('edit-menu')).not.toBe(null);
          });
        } finally {
          await cleanup();
        }
      },
    );

    describe('role', () => {
      it('sets role="menubar" on the root element', async () => {
        await render(<TestMenubar />);
        expect(screen.queryByRole('menubar')).not.toBe(null);
      });

      it('sets aria-orientation on the root element', async () => {
        await render(<TestMenubar orientation="vertical" />);
        expect(screen.getByRole('menubar')).toHaveAttribute('aria-orientation', 'vertical');
      });

      it('sets role="menuitem" on menu triggers', async () => {
        await render(<TestMenubar />);
        const menuItems = screen.getAllByRole('menuitem');
        expect(menuItems).toHaveLength(3);
      });
    });
  });

  it('renders contained top-level portal ownership as an allowed menubar child', async () => {
    const { user } = await render(<ContainedTriggerMenubar />);

    await user.click(screen.getByTestId('file-trigger'));

    const fileMenu = await screen.findByTestId('file-menu');
    const fileMenuPortal = fileMenu.closest('[data-base-ui-portal]');
    const fileMenuPortalId = fileMenuPortal?.id ?? '';
    const owner = screen.getByRole('menubar').querySelector('span[aria-owns]');

    expect(fileMenuPortalId).not.toBe('');
    expect(owner).toHaveAttribute('role', 'group');
    expect(owner).not.toHaveAttribute('aria-hidden');
    expect(owner).toHaveAttribute('aria-owns', fileMenuPortalId);
  });

  it('renders detached top-level portal ownership without an accessibility role', async () => {
    const { user } = await render(<DetachedTriggerMenubar />);

    await user.click(screen.getByTestId('file-trigger'));

    const fileMenu = await screen.findByTestId('file-menu');
    const fileMenuPortal = fileMenu.closest('[data-base-ui-portal]');
    const fileMenuPortalId = fileMenuPortal?.id ?? '';
    const owner = fileMenu.ownerDocument.querySelector('span[aria-owns]');

    expect(fileMenuPortalId).not.toBe('');
    expect(owner).toHaveAttribute('aria-owns', fileMenuPortalId);
    // The portal renders outside the menubar, so the `group` workaround would only add a stray
    // accessible group.
    expect(screen.getByRole('menubar')).not.toContainElement(owner as HTMLElement | null);
    expect(owner).not.toHaveAttribute('role');
  });

  it('keeps the group instant type when a contained menu is opened with an arrow key', async () => {
    const { user } = await render(<ContainedTriggerMenubar />);

    const fileTrigger = screen.getByTestId('file-trigger');
    await act(async () => {
      fileTrigger.focus();
    });

    await user.keyboard('{ArrowDown}');

    const fileMenu = await screen.findByTestId('file-menu');
    expect(fileMenu).toHaveAttribute('data-instant', 'group');
  });

  describe('prop: orientation', () => {
    it('keeps routing arrow keys by a vertical menubar after a detached menu closes', async () => {
      const { user } = await render(<DetachedTriggerMenubar orientation="vertical" />);

      const fileTrigger = screen.getByTestId('file-trigger');
      await user.click(fileTrigger);
      await screen.findByTestId('file-menu');

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });
      expect(fileTrigger).toHaveFocus();

      await user.keyboard('[ArrowDown]');
      expect(screen.getByTestId('edit-trigger')).toHaveFocus();
      expect(screen.queryByRole('menu')).toBe(null);

      await user.keyboard('[ArrowUp]');
      expect(fileTrigger).toHaveFocus();

      await user.keyboard('[ArrowRight]');
      await screen.findByTestId('file-menu');
    });

    it('opens a closed detached menu with ArrowRight once the menubar becomes vertical', async () => {
      const { setProps, user } = await render(<DetachedTriggerMenubar />);

      const fileTrigger = screen.getByTestId('file-trigger');
      await user.click(fileTrigger);
      await screen.findByTestId('file-menu');

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByTestId('file-menu')).toBe(null);
      });
      expect(fileTrigger).toHaveFocus();

      await setProps({ orientation: 'vertical' });

      await user.keyboard('[ArrowRight]');
      await screen.findByTestId('file-menu');
    });

    it('opens a menu with ArrowRight once the menubar becomes vertical', async () => {
      const { setProps, user } = await render(<ContainedTriggerMenubar />);

      await setProps({ orientation: 'vertical' });

      const fileTrigger = screen.getByTestId('file-trigger');
      await act(async () => {
        fileTrigger.focus();
      });
      expect(screen.getByRole('menubar')).toHaveAttribute('aria-orientation', 'vertical');
      expect(screen.queryByTestId('file-menu')).toBe(null);

      await user.keyboard('[ArrowRight]');

      await screen.findByTestId('file-menu');
    });
  });

  it('keeps the state of a kept-mounted detached menu when it closes and reopens', async () => {
    const handle = Menu.createHandle();
    const { user } = await render(
      <React.Fragment>
        <Menubar>
          <Menu.Trigger handle={handle} data-testid="file-trigger">
            File
          </Menu.Trigger>
        </Menubar>
        <Menu.Root handle={handle}>
          <Menu.Portal keepMounted>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.CheckboxItem data-testid="checkbox-item">Word wrap</Menu.CheckboxItem>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </React.Fragment>,
    );

    const fileTrigger = screen.getByTestId('file-trigger');
    const checkboxItem = screen.getByTestId('checkbox-item');
    await user.click(fileTrigger);
    await waitFor(() => {
      expect(fileTrigger).toHaveAttribute('data-popup-open');
    });
    expect(screen.getByTestId('checkbox-item')).toBe(checkboxItem);

    await user.click(checkboxItem);
    expect(checkboxItem).toHaveAttribute('aria-checked', 'true');

    await user.keyboard('[Escape]');
    await waitFor(() => {
      expect(fileTrigger).not.toHaveAttribute('data-popup-open');
    });
    await flushMicrotasks();

    await user.click(fileTrigger);
    await waitFor(() => {
      expect(fileTrigger).toHaveAttribute('data-popup-open');
    });

    expect(screen.getByTestId('checkbox-item')).toBe(checkboxItem);
    expect(checkboxItem).toHaveAttribute('aria-checked', 'true');
  });

  describe('triggers sharing a handle across hosts', () => {
    function SharedHandleMenu(props: {
      standalone?: boolean;
      barDisabled?: boolean;
      otherDisabled?: boolean;
    }) {
      const handle = useRefWithInit(() => Menu.createHandle()).current;
      const otherTrigger = (
        <Menu.Trigger handle={handle} data-testid="other-trigger">
          Other
        </Menu.Trigger>
      );
      return (
        <React.Fragment>
          <Menubar disabled={props.barDisabled}>
            <Menu.Trigger handle={handle} data-testid="bar-trigger">
              Bar
            </Menu.Trigger>
          </Menubar>
          {props.standalone ? (
            otherTrigger
          ) : (
            <Menubar disabled={props.otherDisabled}>{otherTrigger}</Menubar>
          )}
          <Menu.Root handle={handle}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup data-testid="shared-menu">
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </React.Fragment>
      );
    }

    it('keeps the open menu enabled when another menubar sharing its handle is disabled', async () => {
      const { setProps, user } = await render(<SharedHandleMenu />);

      const barTrigger = screen.getByTestId('bar-trigger');
      await user.click(barTrigger);
      await screen.findByTestId('shared-menu');

      await setProps({ otherDisabled: true });
      expect(screen.getByTestId('other-trigger')).toHaveAttribute('disabled');
      expect(barTrigger).not.toHaveAttribute('disabled');

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByTestId('shared-menu')).toBe(null);
      });
    });

    it.each([
      { name: 'click on a standalone trigger', standalone: true, keyboard: false },
      { name: 'ArrowDown on a standalone trigger', standalone: true, keyboard: true },
      { name: 'ArrowDown in another menubar', standalone: false, keyboard: true },
    ])(
      'opens with $name after disabling the menubar that last opened the menu',
      async ({ standalone, keyboard }) => {
        const { setProps, user } = await render(<SharedHandleMenu standalone={standalone} />);

        await user.click(screen.getByTestId('bar-trigger'));
        await screen.findByTestId('shared-menu');
        await user.keyboard('[Escape]');
        await waitFor(() => {
          expect(screen.queryByTestId('shared-menu')).toBe(null);
        });

        await setProps({ barDisabled: true });
        expect(screen.getByTestId('bar-trigger')).toHaveAttribute('disabled');

        const otherTrigger = screen.getByTestId('other-trigger');
        expect(otherTrigger).not.toHaveAttribute('disabled');
        if (keyboard) {
          await act(async () => otherTrigger.focus());
          await user.keyboard('[ArrowDown]');
        } else {
          await user.click(otherTrigger);
        }

        await screen.findByTestId('shared-menu');
        expect(otherTrigger).toHaveAttribute('aria-expanded', 'true');
      },
    );
  });

  describe('disabled state', () => {
    it('keeps the menubar reachable when the first trigger is disabled', async () => {
      const { user } = await render(
        <Menubar style={{ display: 'flex' }}>
          <Menu.Root>
            <Menu.Trigger disabled data-testid="file-trigger">
              File
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Open</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger data-testid="edit-trigger">Edit</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Copy</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>,
      );

      const fileTrigger = screen.getByTestId('file-trigger');
      const editTrigger = screen.getByTestId('edit-trigger');

      expect(fileTrigger).toHaveAttribute('disabled');
      expect(fileTrigger).toHaveAttribute('tabindex', '-1');
      expect(editTrigger).toHaveAttribute('tabindex', '0');

      // The disabled first trigger must not swallow the only tab stop.
      await user.tab();
      expect(editTrigger).toHaveFocus();
    });

    it('disables menu items while the menubar is disabled', async () => {
      const handleClick = vi.fn();
      const { user } = await render(
        <Menubar disabled>
          <Menu.Root open>
            <Menu.Trigger data-testid="file-trigger">File</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item data-testid="file-item" onClick={handleClick}>
                    Open
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>,
      );

      const item = screen.getByTestId('file-item');
      expect(item).toHaveAttribute('aria-disabled', 'true');

      await user.click(item);
      expect(handleClick).not.toHaveBeenCalled();
    });
  });
});

function ContainedTriggerMenubar({
  onFileOpenChange,
  ...props
}: Menubar.Props & { onFileOpenChange?: Menu.Root.Props['onOpenChange'] }) {
  return (
    <Menubar {...props} style={{ width: 'max-content', display: 'flex' }}>
      <Menu.Root onOpenChange={onFileOpenChange}>
        <Menu.Trigger data-testid="file-trigger">File</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-testid="file-menu">
            <Menu.Popup>
              <Menu.Item data-testid="file-item-1">Open</Menu.Item>
              <Menu.Item data-testid="file-item-2">Save</Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger data-testid="share-trigger">Share</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner data-testid="share-menu">
                    <Menu.Popup>
                      <Menu.Item data-testid="share-item-1">Email</Menu.Item>
                      <Menu.Item data-testid="share-item-2">Print</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Menu.Root>
        <Menu.Trigger data-testid="edit-trigger">Edit</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-testid="edit-menu">
            <Menu.Popup>
              <Menu.Item data-testid="edit-item-1">Copy</Menu.Item>
              <Menu.Item data-testid="edit-item-2">Paste</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Menu.Root>
        <Menu.Trigger data-testid="view-trigger">View</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner data-testid="view-menu">
            <Menu.Popup>
              <Menu.Item data-testid="view-item-1">Zoom In</Menu.Item>
              <Menu.Item data-testid="view-item-2">Zoom Out</Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger data-testid="layout-trigger">Layout</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner data-testid="layout-menu">
                    <Menu.Popup>
                      <Menu.RadioGroup defaultValue="single">
                        <Menu.RadioItem value="single" data-testid="layout-item-1">
                          Single column
                        </Menu.RadioItem>
                        <Menu.RadioItem value="two" data-testid="layout-item-2">
                          Two columns
                        </Menu.RadioItem>
                      </Menu.RadioGroup>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menubar>
  );
}

function DynamicMenu(props: { handle?: Menu.Handle<MenuDefinition>; children?: React.ReactNode }) {
  const { handle, children } = props;

  return (
    <Menu.Root handle={handle}>
      {({ payload: menu }) => {
        return (
          <React.Fragment>
            {children}
            <Menu.Portal>
              <Menu.Positioner data-testid={menu?.menuTestId}>
                <Menu.Popup>
                  {(menu?.items ?? []).map((item, index) =>
                    renderMenuContentItem(item, `item-${index}`),
                  )}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </React.Fragment>
        );
      }}
    </Menu.Root>
  );
}

function renderMenuContentItem(item: ContentItem, key: string) {
  switch (item.type) {
    case 'item':
      return (
        <Menu.Item
          disabled={item.disabled}
          closeOnClick={item.closeOnClick}
          onClick={item.onClick}
          data-testid={item.testId}
          key={key}
        >
          {item.label}
        </Menu.Item>
      );

    case 'submenu':
      return (
        <Menu.SubmenuRoot key={key}>
          <Menu.SubmenuTrigger data-testid={item.testId}>{item.label}</Menu.SubmenuTrigger>
          <Menu.Portal>
            <Menu.Positioner data-testid={item.menuTestId}>
              <Menu.Popup>
                {item.items.map((subItem, subIndex) =>
                  renderMenuContentItem(subItem, `${key}.${subIndex}`),
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.SubmenuRoot>
      );
    case 'radioGroup':
      return (
        <Menu.RadioGroup defaultValue={item.defaultValue} key={key}>
          {item.items.map((radioItem, radioIndex) =>
            renderMenuContentItem(radioItem, `${key}.${radioIndex}`),
          )}
        </Menu.RadioGroup>
      );
    case 'radioItem':
      return (
        <Menu.RadioItem
          value={item.value}
          data-testid={item.testId}
          disabled={item.disabled}
          key={key}
        >
          {item.label}
        </Menu.RadioItem>
      );
    default:
      return null;
  }
}

type RadioItem = {
  type: 'radioItem';
  label: string;
  value: string;
  testId?: string;
  disabled?: boolean;
};

type ContentItem =
  | {
      type: 'item';
      label: string;
      testId?: string;
      disabled?: boolean;
      closeOnClick?: boolean;
      onClick?: () => void;
    }
  | {
      type: 'submenu';
      label: string;
      testId?: string;
      disabled?: boolean;
      menuTestId?: string;
      items: ContentItem[];
    }
  | {
      type: 'radioGroup';
      defaultValue?: string;
      items: RadioItem[];
    }
  | RadioItem;

type MenuDefinition = {
  label: string;
  triggerTestId?: string;
  menuTestId?: string;
  items: ContentItem[];
};

const menuContents: Record<string, MenuDefinition> = {
  file: {
    label: 'File',
    triggerTestId: 'file-trigger',
    menuTestId: 'file-menu',
    items: [
      { type: 'item', label: 'Open', testId: 'file-item-1' },
      { type: 'item', label: 'Save', testId: 'file-item-2' },
      {
        type: 'submenu',
        label: 'Share',
        testId: 'share-trigger',
        menuTestId: 'share-menu',
        items: [
          { type: 'item', label: 'Email', testId: 'share-item-1' },
          { type: 'item', label: 'Print', testId: 'share-item-2' },
        ],
      },
    ],
  },
  edit: {
    label: 'Edit',
    triggerTestId: 'edit-trigger',
    menuTestId: 'edit-menu',
    items: [
      { type: 'item', label: 'Copy', testId: 'edit-item-1' },
      { type: 'item', label: 'Paste', testId: 'edit-item-2' },
    ],
  },
  view: {
    label: 'View',
    triggerTestId: 'view-trigger',
    menuTestId: 'view-menu',
    items: [
      { type: 'item', label: 'Zoom In', testId: 'view-item-1' },
      { type: 'item', label: 'Zoom Out', testId: 'view-item-2' },
      {
        type: 'submenu',
        label: 'Layout',
        testId: 'layout-trigger',
        menuTestId: 'layout-menu',
        items: [
          {
            type: 'radioGroup',
            defaultValue: 'single',
            items: [
              {
                type: 'radioItem',
                value: 'single',
                label: 'Single column',
                testId: 'layout-item-1',
              },
              {
                type: 'radioItem',
                value: 'two',
                label: 'Two columns',
                testId: 'layout-item-2',
              },
            ],
          },
        ],
      },
    ],
  },
};

function DetachedTriggerMenubar(props: Menubar.Props) {
  const testMenuHandle = useRefWithInit(() => new Menu.Handle<MenuDefinition>()).current;

  return (
    <React.Fragment>
      <Menubar {...props} style={{ width: 'max-content', display: 'flex' }}>
        {Object.entries(menuContents).map(([key, menuDef]) => (
          <Menu.Trigger
            handle={testMenuHandle}
            payload={menuDef}
            key={key}
            data-testid={menuDef.triggerTestId}
          >
            {menuDef.label}
          </Menu.Trigger>
        ))}
      </Menubar>
      <DynamicMenu handle={testMenuHandle} />
    </React.Fragment>
  );
}

function MultipleContainedTriggersMenubar(props: Menubar.Props) {
  return (
    <Menubar {...props} style={{ width: 'max-content', display: 'flex' }}>
      <DynamicMenu>
        {Object.entries(menuContents).map(([key, menuDef]) => (
          <Menu.Trigger payload={menuDef} key={key} data-testid={menuDef.triggerTestId}>
            {menuDef.label}
          </Menu.Trigger>
        ))}
      </DynamicMenu>
    </Menubar>
  );
}

describe('filterable menubar menus', () => {
  const { render } = createRenderer();

  beforeEach(async () => {
    await resetBrowserPointer();
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  it.each(['horizontal', 'vertical'] as const)(
    'preserves %s trigger navigation',
    async (orientation) => {
      const { user } = await render(
        <Menubar orientation={orientation}>
          <Menu.FilterProvider>
            <Menu.Root>
              <Menu.Trigger>File</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Input aria-label="Filter file actions" />
                    <Menu.List>
                      <Menu.Item>New file</Menu.Item>
                      <Menu.Item>Open file</Menu.Item>
                    </Menu.List>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menu.FilterProvider>
          <Menu.Root>
            <Menu.Trigger>Edit</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Copy</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menubar>,
      );
      const file = screen.getByRole('menuitem', { name: 'File' });
      const edit = screen.getByRole('menuitem', { name: 'Edit' });
      const nextKey = orientation === 'vertical' ? '[ArrowDown]' : '[ArrowRight]';
      const openKey = orientation === 'vertical' ? '[ArrowRight]' : '[ArrowDown]';
      await act(async () => file.focus());
      await user.keyboard(nextKey);
      await waitFor(() => expect(edit).toHaveFocus());
      expect(screen.queryByRole('searchbox')).toBe(null);

      await act(async () => file.focus());
      await user.keyboard(openKey);
      const input = await screen.findByRole('searchbox');
      await waitFor(() => expect(input).toHaveFocus());
      expect(screen.getByRole('menuitem', { name: 'New file' })).toHaveAttribute(
        'data-highlighted',
      );
    },
  );
});
