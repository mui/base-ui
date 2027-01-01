import { vi, expect, describe, beforeEach, it } from 'vitest';
import {
  act,
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  reactMajor,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { ContextMenu } from '@base-ui/react/context-menu';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import {
  createRenderer,
  isJSDOM,
  popupConformanceTests,
  popupDismissConformanceTests,
  popupFocusConformanceTests,
  resetBrowserPointer,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { REASONS } from '../../internals/reasons';
import { portalConformanceTests } from '../../../test/portalConformanceTests';

vi.mock('@base-ui/utils/platform', async () => {
  const actual =
    await vi.importActual<typeof import('@base-ui/utils/platform')>('@base-ui/utils/platform');

  return {
    ...actual,
    platform: {
      ...actual.platform,
      os: { ...actual.platform.os, mac: true, apple: true },
    },
  };
});

describe('<ContextMenu.Root />', () => {
  // A submenu can open early if its trigger mounts under the browser pointer.
  beforeEach(resetBrowserPointer);

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render, clock } = createRenderer({
    clockOptions: {
      shouldAdvanceTime: true,
    },
  });

  describe('interactions', () => {
    clock.withFakeTimers();

    it('closes nested submenus when releasing the context menu pointer over an item', async () => {
      const rootOnOpenChange = vi.fn();
      const submenuOnOpenChange = vi.fn();

      const { user } = await render(
        <ContextMenu.Root onOpenChange={rootOnOpenChange}>
          <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup data-testid="context-root-popup">
                <ContextMenu.SubmenuRoot onOpenChange={submenuOnOpenChange}>
                  <ContextMenu.SubmenuTrigger delay={0} data-testid="context-submenu-trigger">
                    More options
                  </ContextMenu.SubmenuTrigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Positioner>
                      <ContextMenu.Popup data-testid="context-submenu-popup">
                        <ContextMenu.Item data-testid="context-submenu-item">
                          Deep action
                        </ContextMenu.Item>
                      </ContextMenu.Popup>
                    </ContextMenu.Positioner>
                  </ContextMenu.Portal>
                </ContextMenu.SubmenuRoot>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('context-trigger');

      fireEvent.contextMenu(trigger, { clientX: 10, clientY: 10, button: 2 });
      await flushMicrotasks();

      await screen.findByTestId('context-root-popup');

      const submenuTrigger = screen.getByTestId('context-submenu-trigger');
      expect(screen.queryByTestId('context-submenu-popup')).toBe(null);
      await user.hover(submenuTrigger);

      await screen.findByTestId('context-submenu-popup');

      const submenuItem = screen.getByTestId('context-submenu-item');
      fireEvent.mouseUp(submenuItem, { button: 2 });
      await flushMicrotasks();

      await waitFor(() => {
        expect(screen.queryByTestId('context-submenu-popup')).toBe(null);
      });

      await waitFor(() => {
        expect(screen.queryByTestId('context-root-popup')).toBe(null);
      });

      expect(submenuOnOpenChange.mock.lastCall?.[0]).toBe(false);
      expect(submenuOnOpenChange.mock.lastCall?.[1].reason).toBe(REASONS.itemPress);
      expect(rootOnOpenChange.mock.lastCall?.[0]).toBe(false);
      expect(rootOnOpenChange.mock.lastCall?.[1].reason).toBe(REASONS.itemPress);
    });

    it('does not activate a submenu trigger when releasing the context menu pointer over it', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const submenuOnOpenChange = vi.fn();

      await render(
        <ContextMenu.Root>
          <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup data-testid="context-root-popup">
                <ContextMenu.SubmenuRoot onOpenChange={submenuOnOpenChange}>
                  <ContextMenu.SubmenuTrigger
                    data-testid="context-submenu-trigger"
                    openOnHover={false}
                  >
                    More options
                  </ContextMenu.SubmenuTrigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Positioner>
                      <ContextMenu.Popup data-testid="context-submenu-popup">
                        <ContextMenu.Item>Deep action</ContextMenu.Item>
                      </ContextMenu.Popup>
                    </ContextMenu.Positioner>
                  </ContextMenu.Portal>
                </ContextMenu.SubmenuRoot>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('context-trigger');
      fireEvent.contextMenu(trigger, { clientX: 20, clientY: 20, button: 2 });
      await screen.findByTestId('context-root-popup');

      fireEvent.pointerMove(document.body, { clientX: 24, clientY: 24 });
      fireEvent.mouseUp(screen.getByTestId('context-submenu-trigger'), {
        button: 2,
        clientX: 24,
        clientY: 24,
      });
      await flushMicrotasks();

      expect(screen.queryByTestId('context-submenu-popup')).toBe(null);
      expect(submenuOnOpenChange).not.toHaveBeenCalled();
    });

    it('ignores mouseup directly under the cursor when the context menu spawns there', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner alignOffset={0}>
              <ContextMenu.Popup data-testid="context-popup">
                <ContextMenu.Item data-testid="context-item">Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('context-trigger');

      fireEvent.contextMenu(trigger, { clientX: 12, clientY: 12, button: 2 });

      await screen.findByTestId('context-popup');
      const item = screen.getByTestId('context-item');

      fireEvent.mouseUp(item, { button: 2, clientX: 12, clientY: 12 });

      await waitFor(() => {
        expect(screen.queryByTestId('context-popup')).not.toBe(null);
      });

      expect(onOpenChange.mock.calls.length).toBe(1);
    });

    it('ignores mouseup directly under the cursor when alignOffset is negative', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner alignOffset={-5}>
              <ContextMenu.Popup data-testid="context-popup">
                <ContextMenu.Item data-testid="context-item">Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('context-trigger');

      fireEvent.contextMenu(trigger, { clientX: 18, clientY: 18, button: 2 });

      await screen.findByTestId('context-popup');
      const item = screen.getByTestId('context-item');

      fireEvent.mouseUp(item, { button: 2, clientX: 18, clientY: 18 });

      await waitFor(() => {
        expect(screen.queryByTestId('context-popup')).not.toBe(null);
      });

      expect(onOpenChange.mock.calls.length).toBe(1);
    });

    it('allows mouseup after leaving the initial cursor point', async () => {
      if (reactMajor <= 18) {
        ignoreActWarnings();
      }

      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner alignOffset={0}>
              <ContextMenu.Popup data-testid="context-popup">
                <ContextMenu.Item data-testid="context-item">Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('context-trigger');

      fireEvent.contextMenu(trigger, { clientX: 20, clientY: 20, button: 2 });

      await screen.findByTestId('context-popup');
      const item = screen.getByTestId('context-item');

      fireEvent.pointerMove(document.body, { clientX: 24, clientY: 24 });
      fireEvent.mouseUp(item, { button: 2, clientX: 24, clientY: 24 });

      await waitFor(() => {
        expect(screen.queryByTestId('context-popup')).toBe(null);
      });

      expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
    });

    it('does not open when disabled', async () => {
      const onOpenChange = vi.fn();

      await render(
        <ContextMenu.Root disabled onOpenChange={onOpenChange}>
          <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup data-testid="context-popup">
                <ContextMenu.Item>Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const trigger = screen.getByTestId('context-trigger');

      fireEvent.contextMenu(trigger, { clientX: 10, clientY: 10, button: 2 });
      await flushMicrotasks();

      expect(screen.queryByTestId('context-popup')).toBe(null);
      expect(onOpenChange.mock.calls.length).toBe(0);
    });
  });

  it.skipIf(isJSDOM)(
    'closes when the window loses focus without taking focus back',
    async ({ onTestFinished }) => {
      const onOpenChange = vi.fn();
      await render(
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger render={<button />}>Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup>
                <ContextMenu.Item>Item</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );

      const surface = screen.getByRole('button', { name: 'Surface' });
      surface.focus();
      fireEvent.contextMenu(surface, { clientX: 20, clientY: 20, button: 2 });
      await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());

      // Moving focus to the test runner's parent document blurs the window for real.
      const input = window.parent.document.createElement('input');
      window.parent.document.body.appendChild(input);
      onTestFinished(() => input.remove());
      await act(async () => input.focus());

      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: REASONS.focusOut,
          event: expect.objectContaining({ type: 'blur' }),
        }),
      );
      expect(screen.queryByRole('menu')).toBe(null);
      expect(window.parent.document.activeElement).toBe(input);
    },
  );

  it.skipIf(isJSDOM)('stays open when focus moves into an iframe inside the menu', async () => {
    await render(
      <ContextMenu.Root defaultOpen>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <iframe title="Preview" tabIndex={-1} />
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    await waitFor(() => expect(screen.getByRole('menu')).toHaveFocus());
    const frame = screen.getByTitle('Preview');
    await act(async () => frame.focus());

    expect(frame).toHaveFocus();
    expect(screen.getByRole('menu')).toBeVisible();
  });

  it('returns focus to the focused surface when closing with Shift+Tab', async () => {
    const { user } = await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger render={<button />}>Surface</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>Item</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const surface = screen.getByRole('button', { name: 'Surface' });
    await user.tab();
    expect(surface).toHaveFocus();
    fireEvent.contextMenu(surface, { clientX: 20, clientY: 20, button: 2 });
    await waitFor(() => {
      expect(screen.getByRole('menu')).toHaveFocus();
    });

    await user.tab({ shift: true });
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null);
    });
    expect(surface).toHaveFocus();
  });

  it('returns focus to the focused surface when closing with Tab', async () => {
    const { user } = await render(
      <ContextMenu.Root>
        <ContextMenu.Trigger render={<button />}>Surface</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup>
              <ContextMenu.Item>Item</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>,
    );

    const surface = screen.getByRole('button', { name: 'Surface' });
    await user.tab();
    expect(surface).toHaveFocus();
    fireEvent.contextMenu(surface, { clientX: 20, clientY: 20, button: 2 });
    await waitFor(() => {
      expect(screen.getByRole('menu')).toHaveFocus();
    });

    await user.tab();
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null);
    });
    expect(surface).toHaveFocus();
  });

  describe.each([
    { direction: 'ltr', openKey: 'ArrowRight', closeKey: 'ArrowLeft' },
    { direction: 'rtl', openKey: 'ArrowLeft', closeKey: 'ArrowRight' },
  ] as const)('horizontal arrow keys ($direction)', ({ direction, openKey, closeKey }) => {
    it(`stays open when pressing ${closeKey} on a top-level item`, async () => {
      const onOpenChange = vi.fn();
      const { user } = await render(
        <DirectionProvider direction={direction}>
          <ContextMenu.Root onOpenChange={onOpenChange}>
            <ContextMenu.Trigger>Surface</ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Positioner>
                <ContextMenu.Popup>
                  <ContextMenu.Item>Item 1</ContextMenu.Item>
                  <ContextMenu.Item>Item 2</ContextMenu.Item>
                </ContextMenu.Popup>
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </DirectionProvider>,
      );

      fireEvent.contextMenu(screen.getByText('Surface'), { clientX: 20, clientY: 20, button: 2 });
      await waitFor(() => {
        expect(screen.getByRole('menu')).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}');
      const item = screen.getByRole('menuitem', { name: 'Item 1' });
      await waitFor(() => {
        expect(item).toHaveFocus();
      });

      await user.keyboard(`{${closeKey}}`);
      await flushMicrotasks();

      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything());
      expect(screen.getByRole('menu')).not.toBe(null);
      expect(item).toHaveFocus();
    });

    it(`closes only the submenu when pressing ${closeKey} inside it`, async () => {
      const onOpenChange = vi.fn();
      const { user } = await render(
        <DirectionProvider direction={direction}>
          <ContextMenu.Root onOpenChange={onOpenChange}>
            <ContextMenu.Trigger>Surface</ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Positioner>
                <ContextMenu.Popup>
                  <ContextMenu.Item>Item 1</ContextMenu.Item>
                  <ContextMenu.SubmenuRoot>
                    <ContextMenu.SubmenuTrigger>More</ContextMenu.SubmenuTrigger>
                    <ContextMenu.Portal>
                      <ContextMenu.Positioner>
                        <ContextMenu.Popup>
                          <ContextMenu.Item>Nested item</ContextMenu.Item>
                        </ContextMenu.Popup>
                      </ContextMenu.Positioner>
                    </ContextMenu.Portal>
                  </ContextMenu.SubmenuRoot>
                </ContextMenu.Popup>
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </DirectionProvider>,
      );

      fireEvent.contextMenu(screen.getByText('Surface'), { clientX: 20, clientY: 20, button: 2 });
      await waitFor(() => {
        expect(screen.getByRole('menu')).toContainElement(document.activeElement as HTMLElement);
      });

      await user.keyboard('{End}');
      const submenuTrigger = screen.getByRole('menuitem', { name: 'More' });
      await waitFor(() => {
        expect(submenuTrigger).toHaveFocus();
      });

      await user.keyboard(`{${openKey}}`);
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'Nested item' })).toHaveFocus();
      });

      await user.keyboard(`{${closeKey}}`);
      await waitFor(() => {
        expect(screen.queryByRole('menuitem', { name: 'Nested item' })).toBe(null);
      });

      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything());
      expect(screen.getAllByRole('menu')).toHaveLength(1);
      expect(submenuTrigger).toHaveFocus();
    });
  });

  describe.skipIf(isJSDOM)('prop: collisionAvoidance', () => {
    const popupHeight = 100;
    const popupWidth = 150;
    const popupStyle = { width: popupWidth, height: popupHeight };

    it('flips to the opposite side when side: flip is set and there is no space', async () => {
      const viewportHeight = window.innerHeight;

      await render(
        <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: 50 }}>
          <ContextMenu.Root open>
            <ContextMenu.Trigger data-testid="context-trigger">Surface</ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Positioner
                data-testid="positioner"
                collisionAvoidance={{ side: 'flip' }}
                // Anchor near the bottom of the viewport so there's no space below
                anchor={{
                  getBoundingClientRect: () =>
                    DOMRect.fromRect({
                      width: 0,
                      height: 0,
                      x: 100,
                      y: viewportHeight - 20,
                    }),
                }}
              >
                <ContextMenu.Popup data-testid="context-popup" style={popupStyle}>
                  <ContextMenu.Item>Action 1</ContextMenu.Item>
                  <ContextMenu.Item>Action 2</ContextMenu.Item>
                  <ContextMenu.Item>Action 3</ContextMenu.Item>
                </ContextMenu.Popup>
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </div>,
      );

      const positioner = screen.getByTestId('positioner');

      await waitFor(() => {
        // When collisionAvoidance={{ side: 'flip' }} is set and there's no space below,
        // the menu should flip to the top
        expect(positioner.getAttribute('data-side')).toBe('top');
      });
    });
  });

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      // The suite never opens it with a press it cancels, the only reason without
      // `preventUnmountOnClose()`.
      <ContextMenu.Root {...(props.root as ContextMenu.Root.Props)}>
        <ContextMenu.Trigger {...props.trigger}>Right-click here</ContextMenu.Trigger>
        <ContextMenu.Portal {...props.portal}>
          <ContextMenu.Positioner>
            <ContextMenu.Popup {...props.popup}>
              <ContextMenu.Item>Item</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    ),
    render,
    triggerMouseAction: 'contextmenu',
    expectedPopupRole: 'menu',
    reportsTrigger: false,
  };

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
    ignoresElementsAddedWhileOpen: true,
    // Right-clicking elsewhere closes the open context menu before another one opens.
    opensAlongsideOtherInstances: false,
  });

  popupFocusConformanceTests({
    render,
    openWith: 'contextmenu',
    initialFocus: false,
    restoreFocus: 'tabbable',
    createComponent: ({
      children,
      finalFocus,
      open,
      onOpenChange,
      keepMounted,
      'data-testid': testId,
    }) => (
      <ContextMenu.Root open={open} onOpenChange={onOpenChange}>
        {/* Focus returns to the trigger, so it must be focusable. */}
        <ContextMenu.Trigger render={<button type="button" />}>Open</ContextMenu.Trigger>
        <ContextMenu.Portal keepMounted={keepMounted}>
          <ContextMenu.Positioner>
            <ContextMenu.Popup data-testid={testId} finalFocus={finalFocus}>
              {children}
              <ContextMenu.Item>Close</ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    ),
  });

  portalConformanceTests({
    render,
    createComponent: (props) => (
      <ContextMenu.Root open>
        <ContextMenu.Portal {...props.portal}>
          <ContextMenu.Positioner>
            <ContextMenu.Popup data-testid="popup">{props.children}</ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    ),
  });
});
