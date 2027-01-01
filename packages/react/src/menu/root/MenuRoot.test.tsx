import { expect, vi, describe, beforeEach, it } from 'vitest';
import type { CDPSession } from '@vitest/browser-playwright';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import {
  act,
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Menu } from '@base-ui/react/menu';
import { Menubar } from '@base-ui/react/menubar';
import { Dialog } from '@base-ui/react/dialog';
import { Popover } from '@base-ui/react/popover';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { platform } from '@base-ui/utils/platform';
import {
  hoverItem,
  createRenderer,
  enterWithMouse,
  isJSDOM,
  moveMouse,
  pressWithScreenReader,
  resetBrowserPointer,
  wait,
  waitSingleFrame,
} from '#test-utils';
import { TestMenuContents } from '../../../test/menuTestContents';
import { REASONS } from '../../internals/reasons';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { MenuStore } from '../store/MenuStore';
import { useMenuRootContext } from './MenuRootContext';

describe('<Menu.Root />', () => {
  beforeEach(resetBrowserPointer);

  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });

  const { render } = createRenderer();

  describe('closing before the popup attaches', () => {
    it('unmounts the popup when a layout effect closes it on mount', async () => {
      const onOpenChangeComplete = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(true);
        useIsoLayoutEffect(() => {
          setOpen(false);
        }, []);
        return (
          <Menu.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={onOpenChangeComplete}>
            <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Apple</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      await render(<App />);

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      expect(screen.queryByRole('menu', { hidden: true })).toBe(null);
    });

    it('unmounts the popup when a layout effect closes it right after a press opens it', async () => {
      const onOpenChangeComplete = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(false);
        useIsoLayoutEffect(() => {
          if (open) {
            setOpen(false);
          }
        }, [open]);
        return (
          <Menu.Root open={open} onOpenChange={setOpen} onOpenChangeComplete={onOpenChangeComplete}>
            <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Apple</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      expect(screen.queryByRole('menu', { hidden: true })).toBe(null);
    });
  });

  it('returns focus on Escape after a controlled root ignores a Shift+Tab close', async () => {
    function TestMenu() {
      const [open, setOpen] = React.useState(false);

      return (
        <Menu.Root
          modal={false}
          open={open}
          onOpenChange={(nextOpen, details) => {
            if (details.reason !== REASONS.focusOut) {
              setOpen(nextOpen);
            }
          }}
        >
          <Menu.Trigger>Toggle</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { user } = await render(<TestMenu />);
    const trigger = screen.getByRole('button', { name: 'Toggle' });
    await user.click(trigger);
    await waitFor(() => {
      expect(screen.getByRole('menu')).toHaveFocus();
    });

    await user.tab({ shift: true });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{ArrowDown}');
    await waitFor(() => {
      expect(screen.getByRole('menuitem')).toHaveFocus();
    });

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('menu')).toBe(null);
    });
    expect(trigger).toHaveFocus();
  });

  it('keeps focus in the menu when a Shift+Tab close is canceled', async () => {
    const { user } = await render(
      <Menu.Root
        defaultOpen
        onOpenChange={(open, details) => {
          if (!open) {
            details.cancel();
          }
        }}
      >
        <Menu.Trigger>Toggle</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>Item</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const menu = screen.getByRole('menu');
    await waitFor(() => {
      expect(menu).toHaveFocus();
    });

    await user.tab({ shift: true });

    expect(menu).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute('aria-expanded', 'true');
  });

  describe.skipIf(isJSDOM)('hover opening', () => {
    it('stays open while the pointer crosses the gap from the trigger to the popup', async () => {
      await render(
        <Menu.Root modal={false}>
          <Menu.Trigger data-testid="trigger" openOnHover delay={0}>
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner sideOffset={24}>
              <Menu.Popup data-testid="popup">
                <Menu.Item data-testid="item">One</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const trigger = screen.getByTestId('trigger');
      enterWithMouse(trigger);
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
      });
      await act(async () => {
        await waitSingleFrame();
        await waitSingleFrame();
      });

      const triggerRect = trigger.getBoundingClientRect();
      const item = screen.getByTestId('item');
      const itemRect = item.getBoundingClientRect();
      expect(itemRect.top - triggerRect.bottom).toBeGreaterThanOrEqual(20);
      const x = Math.min(triggerRect.right, itemRect.right) - 5;

      fireEvent.mouseLeave(trigger, {
        clientX: x,
        clientY: triggerRect.bottom + 1,
        relatedTarget: document.body,
      });
      for (let y = triggerRect.bottom + 4; y < itemRect.top; y += 4) {
        fireEvent.mouseMove(document.body, { clientX: x, clientY: y });
      }
      enterWithMouse(item, { clientX: x, clientY: itemRect.top + 2 });
      await act(async () => {
        await waitSingleFrame();
        await waitSingleFrame();
      });

      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('popup')).toBeVisible();
    });
  });

  describe('opening', () => {
    function TestMenu(props: { children?: React.ReactNode }) {
      return (
        <Menu.Root>
          <Menu.Trigger data-testid="trigger">Open</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                {props.children ?? (
                  <React.Fragment>
                    <Menu.Item>One</Menu.Item>
                    <Menu.Item>Two</Menu.Item>
                  </React.Fragment>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    it('highlights the first item when the items render a microtask after a keyboard opening', async () => {
      function RenderNextMicrotask(props: { children: React.ReactNode }) {
        const [ready, setReady] = React.useState(false);
        React.useLayoutEffect(() => {
          // React 18 would otherwise commit a default-priority update in a later task.
          queueMicrotask(() => ReactDOM.flushSync(() => setReady(true)));
        }, []);
        return ready ? props.children : null;
      }

      const { user } = await render(
        <TestMenu>
          <RenderNextMicrotask>
            <Menu.Item>One</Menu.Item>
            <Menu.Item>Two</Menu.Item>
          </RenderNextMicrotask>
        </TestMenu>,
      );

      await act(async () => {
        screen.getByTestId('trigger').focus();
      });
      await user.keyboard('{ArrowDown}');

      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
      });
    });

    it.skipIf(isJSDOM)(
      'focuses the first item when a virtual pointer enters without a pointerdown',
      async () => {
        await render(<TestMenu />);
        const trigger = screen.getByTestId('trigger');
        fireEvent.pointerEnter(trigger, { pointerType: 'touch', width: 0, height: 0 });
        fireEvent.mouseDown(trigger, { detail: 1 });
        fireEvent.mouseUp(trigger, { detail: 1 });
        fireEvent.click(trigger, { detail: 1 });

        await waitFor(() => expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus());
      },
    );

    it.skipIf(isJSDOM).each([
      { name: 'a zero-size press', init: { width: 0, height: 0 } },
      { name: "Chrome's 1x1 pressureless press", init: { width: 1, height: 1, pressure: 0 } },
    ])('moves focus to the first item after a screen reader $name', async ({ init }) => {
      await render(<TestMenu />);
      const trigger = screen.getByTestId('trigger');

      // Screen readers synthesize the press; the click itself can still report `detail: 1`.
      fireEvent.pointerDown(trigger, { pointerType: 'mouse', buttons: 0, ...init });
      fireEvent.mouseDown(trigger, { detail: 1 });
      fireEvent.pointerUp(trigger, { pointerType: 'mouse', ...init });
      fireEvent.mouseUp(trigger, { detail: 1 });
      fireEvent.click(trigger, { detail: 1 });

      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
      });
    });

    it.skipIf(isJSDOM)(
      'returns focus to the trigger from an alert dialog opened by an item after a screen reader press',
      async () => {
        function App() {
          const [dialogOpen, setDialogOpen] = React.useState(false);
          return (
            <React.Fragment>
              <button type="button">Before</button>
              <Menu.Root>
                <Menu.Trigger>Playlist</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item onClick={() => setDialogOpen(true)}>Delete</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
              <AlertDialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
                <AlertDialog.Portal>
                  <AlertDialog.Popup>
                    <AlertDialog.Close>Cancel</AlertDialog.Close>
                  </AlertDialog.Popup>
                </AlertDialog.Portal>
              </AlertDialog.Root>
            </React.Fragment>
          );
        }

        await render(<App />);
        const trigger = screen.getByRole('button', { name: 'Playlist' });

        // The virtual cursor moves to the trigger without moving DOM focus off the previous control.
        await act(async () => {
          screen.getByRole('button', { name: 'Before' }).focus();
        });
        pressWithScreenReader(trigger);

        const item = await screen.findByRole('menuitem', { name: 'Delete' });
        await waitFor(() => {
          expect(item).toHaveFocus();
        });
        pressWithScreenReader(item);

        const cancel = await screen.findByRole('button', { name: 'Cancel' });
        await waitFor(() => {
          expect(cancel).toHaveFocus();
        });
        pressWithScreenReader(cancel);

        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });
      },
    );

    it.skipIf(isJSDOM)(
      'keeps focus in the popup when a screen reader press moves it to another trigger',
      async () => {
        const handle = Menu.createHandle();
        await render(
          <React.Fragment>
            <Menu.Root handle={handle}>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>One</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <Menu.Trigger handle={handle}>Trigger A</Menu.Trigger>
            <Menu.Trigger handle={handle}>Trigger B</Menu.Trigger>
          </React.Fragment>,
        );

        pressWithScreenReader(screen.getByRole('button', { name: 'Trigger A' }));
        const item = await screen.findByRole('menuitem', { name: 'One' });
        await waitFor(() => {
          expect(item).toHaveFocus();
        });

        const triggerB = screen.getByRole('button', { name: 'Trigger B' });
        pressWithScreenReader(triggerB);
        expect(triggerB).toHaveAttribute('aria-expanded', 'true');

        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
        });
      },
    );
  });

  function NestedMenuWithModalProp() {
    const SubmenuRootWithModal = Menu.SubmenuRoot as React.ComponentType<
      React.ComponentProps<typeof Menu.SubmenuRoot> & { modal: boolean }
    >;

    return (
      <Menu.Root open>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <SubmenuRootWithModal defaultOpen modal={false}>
                <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup />
                  </Menu.Positioner>
                </Menu.Portal>
              </SubmenuRootWithModal>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    );
  }

  it('warns that nested menus ignore the modal prop', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await render(<NestedMenuWithModalProp />);

    expect(warnSpy).toHaveBeenCalledWith(
      'Base UI: The `modal` prop is not supported on nested menus. It will be ignored.',
    );
  });

  it.skipIf(!isJSDOM)('does not emit the nested modal warning in production', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      await render(<NestedMenuWithModalProp />);
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  // Both menus stay mounted so they can open in one update, where the submenu's effects run
  // before its root's. Blurring the focused submenu trigger lets Escape reach the document.
  describe('when a submenu opens in the same update as its root', () => {
    it('requests the submenu dismissal on Escape from the body', async () => {
      const onSubmenuOpenChange = vi.fn();

      function Test({ open }: { open: boolean }) {
        return (
          <Menu.Root open={open}>
            <Menu.Trigger>Menu</Menu.Trigger>
            <Menu.Portal keepMounted>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuRoot open={open} onOpenChange={onSubmenuOpenChange}>
                    <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
                    <Menu.Portal keepMounted>
                      <Menu.Positioner>
                        <Menu.Popup data-testid="submenu" />
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { setProps, user } = await render(<Test open={false} />);
      await setProps({ open: true });
      await waitFor(() => {
        expect(screen.getByTestId('submenu')).toHaveAttribute('data-open');
      });
      await waitFor(() => {
        expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
      });
      await act(async () => {
        screen.getByTestId('submenu-trigger').blur();
      });
      expect(document.activeElement).toBe(document.body);

      await user.keyboard('[Escape]');

      expect(onSubmenuOpenChange.mock.calls.length).toBe(1);
      expect(onSubmenuOpenChange.mock.calls[0][0]).toBe(false);
      expect(onSubmenuOpenChange.mock.calls[0][1].reason).toBe(REASONS.escapeKey);
    });

    it('closes the submenu on Escape from the body when the root cancels its dismissal', async () => {
      function Test({ open }: { open: boolean }) {
        const [submenuClosed, setSubmenuClosed] = React.useState(false);

        return (
          <Menu.Root
            open={open}
            onOpenChange={(nextOpen, eventDetails) => {
              if (eventDetails.reason === REASONS.escapeKey) {
                eventDetails.cancel();
              }
            }}
          >
            <Menu.Trigger>Menu</Menu.Trigger>
            <Menu.Portal keepMounted>
              <Menu.Positioner>
                <Menu.Popup data-testid="menu">
                  <Menu.SubmenuRoot
                    open={open && !submenuClosed}
                    onOpenChange={(nextOpen) => setSubmenuClosed(!nextOpen)}
                  >
                    <Menu.SubmenuTrigger data-testid="submenu-trigger">More</Menu.SubmenuTrigger>
                    <Menu.Portal keepMounted>
                      <Menu.Positioner>
                        <Menu.Popup data-testid="submenu" />
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { setProps, user } = await render(<Test open={false} />);
      await setProps({ open: true });
      await waitFor(() => {
        expect(screen.getByTestId('submenu')).toHaveAttribute('data-open');
      });
      await waitFor(() => {
        expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
      });
      await act(async () => {
        screen.getByTestId('submenu-trigger').blur();
      });
      expect(document.activeElement).toBe(document.body);

      await user.keyboard('[Escape]');
      await flushMicrotasks();

      expect(screen.getByTestId('submenu')).not.toHaveAttribute('data-open');
      expect(screen.getByTestId('menu')).toHaveAttribute('data-open');
    });
  });

  describe.skipIf(isJSDOM || !platform.engine.blink)('opening a dialog from an item', () => {
    it('keeps the dialog open after a press-drag-release activation', async () => {
      ignoreActWarnings();
      const { cdp } = await import('vitest/browser');
      const dialogOpenChangeSpy = vi.fn();
      const documentClicks: MouseEvent[] = [];

      function App() {
        const [dialogOpen, setDialogOpen] = React.useState(false);

        return (
          <React.Fragment>
            <Menu.Root>
              <Menu.Trigger>Open menu</Menu.Trigger>
              {/* `keepMounted` keeps the released item connected, like a real
                  closing transition does: the browser only synthesizes the
                  gesture's click on the common ancestor when the release
                  target is still in the DOM. */}
              <Menu.Portal keepMounted>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item onClick={() => setDialogOpen(true)}>Open dialog</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <Dialog.Root
              open={dialogOpen}
              onOpenChange={(nextOpen, eventDetails) => {
                dialogOpenChangeSpy(nextOpen, eventDetails.reason);
                setDialogOpen(nextOpen);
              }}
            >
              <Dialog.Portal>
                <Dialog.Backdrop style={{ position: 'fixed', inset: 0 }} />
                <Dialog.Popup data-testid="dialog-popup">Dialog</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </React.Fragment>
        );
      }

      await render(<App />);

      const trigger = screen.getByRole('button', { name: 'Open menu' });
      const frame = window.frameElement as HTMLIFrameElement | null;
      const frameRect = frame?.getBoundingClientRect();
      const frameOffset = {
        x: (frameRect?.left ?? 0) + (frame?.clientLeft ?? 0),
        y: (frameRect?.top ?? 0) + (frame?.clientTop ?? 0),
      };

      function centerOf(element: Element) {
        const rect = element.getBoundingClientRect();
        return {
          x: frameOffset.x + rect.left + rect.width / 2,
          y: frameOffset.y + rect.top + rect.height / 2,
        };
      }

      const session = cdp() as CDPSession;

      function recordClick(event: MouseEvent) {
        documentClicks.push(event);
      }

      document.addEventListener('click', recordClick, true);

      try {
        const triggerCenter = centerOf(trigger);
        await act(async () => {
          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            ...triggerCenter,
          });
          await session.send('Input.dispatchMouseEvent', {
            type: 'mousePressed',
            ...triggerCenter,
            button: 'left',
            buttons: 1,
            clickCount: 1,
          });
        });

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        // Exceed the impatient-click threshold so releasing over the item
        // activates it instead of being treated as part of a quick click.
        await wait(200);

        const item = screen.getByRole('menuitem', { name: 'Open dialog' });
        const itemCenter = centerOf(item);
        await act(async () => {
          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            ...itemCenter,
            buttons: 1,
          });
          await session.send('Input.dispatchMouseEvent', {
            type: 'mouseReleased',
            ...itemCenter,
            button: 'left',
            buttons: 0,
            clickCount: 1,
          });
        });

        // The item activates on release: the menu closes and the dialog opens.
        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });
        await waitFor(() => {
          expect(screen.queryByTestId('dialog-popup')).not.toBe(null);
        });

        // The browser fires the gesture's native click on the common ancestor
        // of the press and release targets after the dialog is open. It must
        // not be treated as an intentional outside press on the dialog.
        await waitFor(() => {
          expect(documentClicks.some((event) => event.isTrusted)).toBe(true);
        });

        expect(screen.queryByTestId('dialog-popup')).not.toBe(null);
        expect(dialogOpenChangeSpy).not.toHaveBeenCalledWith(false, REASONS.outsidePress);
      } finally {
        document.removeEventListener('click', recordClick, true);
      }
    });
  });

  describe('prop: highlightItemOnHover', () => {
    it('highlights an item on mouse move by default', async () => {
      const onItemHighlighted = vi.fn();
      await render(
        <Menu.Root open onItemHighlighted={onItemHighlighted}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item data-testid="item-1">Item 1</Menu.Item>
                <Menu.Item data-testid="item-2">Item 2</Menu.Item>
                <Menu.Item data-testid="item-3">Item 3</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const item2 = screen.getByTestId('item-2');
      fireEvent.mouseMove(item2, { movementX: 1 });

      await waitFor(() => {
        expect(item2).toHaveFocus();
      });
      expect(onItemHighlighted).toHaveBeenLastCalledWith(item2, {
        reason: REASONS.pointer,
        label: 'Item 2',
        event: expect.any(Event),
      });
    });

    it('does not highlight items from mouse movement when disabled', async () => {
      await render(
        <Menu.Root open highlightItemOnHover={false}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item data-testid="item-1">Item 1</Menu.Item>
                <Menu.Item data-testid="item-2">Item 2</Menu.Item>
                <Menu.Item data-testid="item-3">Item 3</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const item2 = screen.getByTestId('item-2');
      fireEvent.mouseMove(item2, { movementX: 1 });

      await flushMicrotasks();

      expect(item2).not.toHaveFocus();
    });

    it('does not highlight submenu triggers from mouse enter when disabled', async () => {
      await render(
        <TestMenuContents
          rootProps={{ open: true, highlightItemOnHover: false }}
          popupProps={{
            children: (
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger data-testid="submenu-trigger">Submenu</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Nested item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            ),
          }}
        />,
      );

      const submenuTrigger = screen.getByTestId('submenu-trigger');
      fireEvent.mouseEnter(submenuTrigger);

      await flushMicrotasks();

      expect(submenuTrigger).not.toHaveAttribute('data-highlighted');
      expect(submenuTrigger).not.toHaveFocus();
    });
  });

  describe('prop: onOpenChangeComplete', () => {
    it('completes initial opening once when a later update replaces the container ref', async () => {
      const completed = vi.fn();

      function TestMenu() {
        const container = React.useRef<HTMLDivElement>(null);
        const [step, setStep] = React.useState(0);

        useIsoLayoutEffect(() => {
          if (step < 2) {
            setStep(step + 1);
          }
        }, [step]);

        const containerId = step < 2 ? 'first' : 'second';
        return (
          <React.Fragment>
            <Menu.Root defaultOpen onOpenChangeComplete={completed}>
              <Menu.Trigger>Toggle</Menu.Trigger>
              <Menu.Portal container={container}>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <div key={containerId} ref={container} data-testid={containerId} />
          </React.Fragment>
        );
      }

      await render(<TestMenu />, { strict: false });

      expect(screen.getByTestId('second')).toContainElement(screen.getByRole('menu'));
      expect(completed).toHaveBeenCalledExactlyOnceWith(true);
    });
  });

  describe('prop: disabled', () => {
    it('marks items and radio groups as disabled when controlled open', async () => {
      await render(
        <TestMenuContents
          rootProps={{ open: true, disabled: true }}
          popupProps={{
            children: (
              <React.Fragment>
                <Menu.Item data-testid="item">Item</Menu.Item>
                <Menu.CheckboxItem data-testid="checkbox-item">Checkbox item</Menu.CheckboxItem>
                <Menu.RadioGroup data-testid="radio-group">
                  <Menu.RadioItem data-testid="radio-item" value="radio">
                    Radio item
                  </Menu.RadioItem>
                </Menu.RadioGroup>
              </React.Fragment>
            ),
          }}
        />,
      );

      expect(screen.getByTestId('item')).toHaveAttribute('data-disabled');
      expect(screen.getByTestId('checkbox-item')).toHaveAttribute('data-disabled');
      expect(screen.getByTestId('radio-group')).toHaveAttribute('data-disabled');
      expect(screen.getByTestId('radio-group')).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByTestId('radio-item')).toHaveAttribute('data-disabled');
    });

    it('does not highlight items with text navigation when controlled open', async () => {
      const { user } = await render(
        <TestMenuContents
          rootProps={{ open: true, disabled: true }}
          popupProps={{
            children: (
              <React.Fragment>
                <Menu.Item data-testid="alpha">Alpha</Menu.Item>
                <Menu.Item data-testid="beta">Beta</Menu.Item>
              </React.Fragment>
            ),
          }}
        />,
      );

      const alpha = screen.getByTestId('alpha');
      const beta = screen.getByTestId('beta');

      await act(async () => {
        alpha.focus();
      });

      await user.keyboard('b');
      await flushMicrotasks();

      expect(beta).not.toHaveAttribute('data-highlighted');
      expect(beta).not.toHaveFocus();
    });

    it('does not close or activate items when controlled open', async () => {
      const handleOpenChange = vi.fn();
      const handleClick = vi.fn();
      const { user } = await render(
        <TestMenuContents
          rootProps={{ open: true, disabled: true, onOpenChange: handleOpenChange }}
          popupProps={{
            children: (
              <Menu.Item data-testid="item" onClick={handleClick}>
                Item
              </Menu.Item>
            ),
          }}
        />,
      );

      await user.click(screen.getByTestId('item'));

      expect(handleClick).not.toHaveBeenCalled();
      expect(handleOpenChange).not.toHaveBeenCalled();
    });

    it('disables submenu triggers when controlled open', async () => {
      const { user } = await render(
        <TestMenuContents
          rootProps={{ open: true, disabled: true }}
          popupProps={{
            children: (
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger data-testid="submenu-trigger" openOnHover={false}>
                  Submenu
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="submenu-popup">
                      <Menu.Item>Nested item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            ),
          }}
        />,
      );

      const submenuTrigger = screen.getByTestId('submenu-trigger');

      expect(submenuTrigger).toHaveAttribute('data-disabled');

      await user.click(submenuTrigger);

      expect(screen.queryByTestId('submenu-popup')).toBe(null);
    });

    // jsdom focuses disabled buttons that have a `tabindex`, so only a browser shows the bug.
    it.skipIf(isJSDOM).each([
      { name: 'useEffect', useEffectHook: React.useEffect },
      { name: 'useIsoLayoutEffect', useEffectHook: useIsoLayoutEffect },
    ])('enables the trigger before a parent $name runs', async ({ useEffectHook }) => {
      const disabledInEffect: boolean[] = [];

      function App() {
        const [disabled, setDisabled] = React.useState(true);
        const triggerRef = React.useRef<HTMLButtonElement>(null);

        useEffectHook(() => {
          if (!disabled) {
            disabledInEffect.push(triggerRef.current!.disabled);
            triggerRef.current!.focus();
          }
        }, [disabled]);

        return (
          <React.Fragment>
            <button onClick={() => setDisabled(false)}>enable</button>
            <Menu.Root disabled={disabled}>
              <Menu.Trigger ref={triggerRef}>Actions</Menu.Trigger>
            </Menu.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Actions' });
      expect(trigger).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'enable' }));

      expect(disabledInEffect).toEqual([false]);
      expect(trigger).toHaveFocus();
    });
  });

  describe('dynamic items', () => {
    const { render: renderFakeTimers, clock } = createRenderer({
      clockOptions: {
        shouldAdvanceTime: true,
      },
    });

    clock.withFakeTimers();

    it('skips null items when navigating', async () => {
      function DynamicMenu() {
        const [itemsFiltered, setItemsFiltered] = React.useState(false);

        return (
          <Menu.Root
            onOpenChange={(newOpen) => {
              if (newOpen) {
                setTimeout(() => {
                  setItemsFiltered(true);
                }, 0);
              }
            }}
            onOpenChangeComplete={(newOpen) => {
              if (!newOpen) {
                setItemsFiltered(false);
              }
            }}
          >
            <Menu.Trigger>Toggle</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Add to Library</Menu.Item>
                  {!itemsFiltered && (
                    <React.Fragment>
                      <Menu.Item>Add to Playlist</Menu.Item>
                      <Menu.Item>Play Next</Menu.Item>
                      <Menu.Item>Play Last</Menu.Item>
                    </React.Fragment>
                  )}
                  <Menu.Item>Favorite</Menu.Item>
                  <Menu.Item>Share</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user } = await renderFakeTimers(<DynamicMenu />);

      const trigger = screen.getByText('Toggle');

      await act(async () => {
        trigger.focus();
      });

      await user.keyboard('{ArrowDown}');

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBe(null);
      });

      await user.keyboard('{ArrowDown}');
      await user.keyboard('{ArrowDown}'); // Share
      await user.keyboard('{ArrowDown}'); // loops back to Add to Library

      expect(screen.queryByRole('menuitem', { name: 'Add to Library' })).toHaveFocus();
    });

    it.each([
      { name: 'inserted before it', files: ['x', 'a', 'b', 'c'] },
      { name: 'removed before it', files: ['b', 'c'] },
      { name: 'reordered', files: ['c', 'a', 'b'] },
    ])('keeps the focused item highlighted when items are $name', async ({ files }) => {
      const onSelect = vi.fn();
      function Files(props: { files: string[] }) {
        return (
          <Menu.Root>
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  {props.files.map((file) => (
                    <Menu.Item key={file} onClick={() => onSelect(file)}>
                      {file}
                    </Menu.Item>
                  ))}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user, setProps } = await renderFakeTimers(<Files files={['a', 'b', 'c']} />);
      await act(async () => screen.getByText('Open').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('a')).toHaveFocus();
      });
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('b')).toHaveFocus();
      });

      await setProps({ files });

      expect(screen.getByText('b')).toHaveFocus();
      expect(
        screen.getAllByRole('menuitem').filter((item) => item.hasAttribute('data-highlighted')),
      ).toEqual([screen.getByText('b')]);

      await user.keyboard('[Enter]');
      expect(onSelect.mock.calls).toEqual([['b']]);
    });

    it.each([
      { name: 'as an arrow key is pressed', keys: '[ArrowDown]', expected: 'b' },
      { name: 'as the highlight wraps', keys: '[End][ArrowDown]', expected: 'a' },
    ])('moves the highlight when an item is added $name', async ({ keys, expected }) => {
      function LoadingMenu() {
        const [files, setFiles] = React.useState(['a', 'b', 'c']);
        const addFile = () => setFiles(['a', 'b', 'c', 'd']);
        const reachedEndRef = React.useRef(false);
        return (
          <Menu.Root
            onItemHighlighted={(item) => {
              if (item?.textContent === 'c') {
                reachedEndRef.current = true;
              } else if (reachedEndRef.current) {
                addFile();
              }
            }}
          >
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' && !reachedEndRef.current) {
                      addFile();
                    }
                  }}
                >
                  {files.map((file) => (
                    <Menu.Item key={file}>{file}</Menu.Item>
                  ))}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user } = await renderFakeTimers(<LoadingMenu />);
      await act(async () => screen.getByText('Open').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('a')).toHaveFocus();
      });

      await user.keyboard(keys);

      expect(screen.getByText('d')).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByText(expected)).toHaveFocus();
      });
      expect(screen.getByText(expected)).toHaveAttribute('data-highlighted');
    });

    it('keeps focus in an input inside the popup when an item is inserted before the others', async () => {
      function InputMenu() {
        const [files, setFiles] = React.useState(['a', 'b']);
        return (
          <Menu.Root>
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  {files.map((file) => (
                    <Menu.Item key={file}>{file}</Menu.Item>
                  ))}
                  <input
                    aria-label="Name"
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter') {
                        setFiles(['new', ...files]);
                      }
                    }}
                  />
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user } = await renderFakeTimers(<InputMenu />);
      await act(async () => screen.getByText('Open').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('a')).toHaveFocus();
      });
      const input = screen.getByRole('textbox', { name: 'Name' });
      await act(async () => input.focus());

      await user.keyboard('[Enter]');
      clock.tick(100);
      await flushMicrotasks();
      expect(screen.getByText('new')).toBeInTheDocument();
      expect(input).toHaveFocus();
    });

    it('keeps focus in a dialog opened from an item when an item is inserted before it', async () => {
      function DialogMenu(props: { files: string[] }) {
        return (
          <Menu.Root defaultOpen>
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  {props.files.map((file) => (
                    <Menu.Item key={file}>{file}</Menu.Item>
                  ))}
                  <Dialog.Root modal={false}>
                    <Dialog.Trigger
                      nativeButton={false}
                      render={<Menu.Item closeOnClick={false} />}
                    >
                      Rename
                    </Dialog.Trigger>
                    <Dialog.Portal>
                      <Dialog.Popup>
                        <input aria-label="Name" />
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user, setProps } = await renderFakeTimers(<DialogMenu files={['a']} />);
      await act(async () => screen.getByText('Rename').focus());
      await user.keyboard('[Enter]');
      const input = await screen.findByRole('textbox', { name: 'Name' });
      await act(async () => input.focus());
      expect(input).toHaveFocus();

      await setProps({ files: ['x', 'a'] });
      await flushMicrotasks();
      clock.tick(100);
      await flushMicrotasks();
      expect(screen.getByText('x')).toBeInTheDocument();
      expect(input).toHaveFocus();
    });

    it('focuses the item that takes the place of a focused one that is removed', async () => {
      function RecentFiles() {
        const [files, setFiles] = React.useState(['a', 'b', 'c']);
        return (
          <Menu.Root>
            <Menu.Trigger>Open</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  {files.map((file) => (
                    <Menu.Item
                      key={file}
                      closeOnClick={false}
                      onClick={() => setFiles(files.filter((other) => other !== file))}
                    >
                      {file}
                    </Menu.Item>
                  ))}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      const { user } = await renderFakeTimers(<RecentFiles />);
      await act(async () => screen.getByText('Open').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('a')).toHaveFocus();
      });

      await user.keyboard('[Enter]');

      expect(screen.queryByText('a')).toBe(null);
      await waitFor(() => {
        expect(screen.getByText('b')).toHaveFocus();
      });
      expect(screen.getByText('b')).toHaveAttribute('data-highlighted');

      await user.keyboard('[Enter]');
      expect(screen.queryByText('b')).toBe(null);
    });

    it('keeps the item that replaced a removed one highlighted when an item is inserted before it', async () => {
      function RecentFiles() {
        const [files, setFiles] = React.useState(['a', 'b', 'c', 'd']);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setFiles(['new', ...files])}>
              Insert
            </button>
            <Menu.Root modal={false}>
              <Menu.Trigger>Open</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    {files.map((file) => (
                      <Menu.Item
                        key={file}
                        closeOnClick={false}
                        onClick={() => setFiles(files.filter((other) => other !== file))}
                      >
                        {file}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </React.Fragment>
        );
      }

      const { user } = await renderFakeTimers(<RecentFiles />);
      await act(async () => screen.getByText('Open').focus());
      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('a')).toHaveFocus();
      });
      await user.keyboard('[ArrowDown][Enter]');
      const itemC = screen.getByText('c');
      await waitFor(() => {
        expect(itemC).toHaveFocus();
      });

      // Inserts without moving focus or pressing outside.
      fireEvent.click(screen.getByText('Insert'), { detail: 1 });
      await flushMicrotasks();
      expect(screen.getByText('new')).toBeInTheDocument();
      expect(itemC).toHaveFocus();
      expect(itemC).toHaveAttribute('data-highlighted');

      await user.keyboard('[ArrowDown]');
      await waitFor(() => {
        expect(screen.getByText('d')).toHaveFocus();
      });
    });
  });

  describe('when the trigger is removed together with its open popup', () => {
    it.each([
      { name: 'keeps focus where the app moved it', refocus: true },
      { name: 'does not move focus to an element focused earlier', refocus: false },
    ])('$name', async ({ refocus }) => {
      function Rows() {
        const [rows, setRows] = React.useState(['Row 1', 'Row 2']);
        const listRef = React.useRef<HTMLDivElement>(null);

        React.useEffect(() => {
          if (refocus && rows.length === 1) {
            listRef.current?.querySelector('button')?.focus();
          }
        }, [rows]);

        return (
          <div>
            <Menu.Root>
              <Menu.Trigger>Earlier</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <div ref={listRef}>
              {rows.map((row) => (
                <div key={row}>
                  <Menu.Root>
                    <Menu.Trigger>{row}</Menu.Trigger>
                    <Menu.Portal>
                      <Menu.Positioner>
                        <Menu.Popup>
                          <Menu.Item
                            onClick={() => setRows((prev) => prev.filter((item) => item !== row))}
                          >
                            Delete
                          </Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </div>
              ))}
            </div>
          </div>
        );
      }

      const { user } = await render(<Rows />);

      const earlier = screen.getByRole('button', { name: 'Earlier' });
      await user.click(earlier);
      await screen.findByRole('menuitem', { name: 'Item' });
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('menu')).toBe(null);
      });
      expect(earlier).toHaveFocus();

      await user.click(screen.getByRole('button', { name: 'Row 1' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
      await flushMicrotasks();

      expect(screen.queryByRole('button', { name: 'Row 1' })).toBe(null);
      expect(refocus ? screen.getByRole('button', { name: 'Row 2' }) : document.body).toHaveFocus();
    });
  });

  describe('trigger render cost', () => {
    it('does not re-render the trigger while navigating the list', async () => {
      let triggerRenders = 0;

      const { user } = await render(
        <Menu.Root>
          <Menu.Trigger
            render={(props) => {
              triggerRenders += 1;
              return <button type="button" {...props} />;
            }}
          >
            Toggle
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                {Array.from({ length: 10 }, (_, index) => (
                  <Menu.Item key={index}>{`Item ${index}`}</Menu.Item>
                ))}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Toggle' }));
      await screen.findByRole('menu');
      await flushMicrotasks();

      triggerRenders = 0;
      await user.keyboard('[ArrowDown][ArrowDown][ArrowDown]');
      await flushMicrotasks();

      // The trigger's props do not depend on which item is highlighted. Keeping this at zero is
      // what stops `useListNavigation` from rebuilding them on every key, which re-rendered every
      // trigger of every menu and select in the library.
      expect(triggerRenders).toBe(0);
    });
  });

  describe('prop: onItemHighlighted', () => {
    function HighlightMenu(props: { onItemHighlighted: Menu.Root.Props['onItemHighlighted'] }) {
      return (
        <Menu.Root onItemHighlighted={props.onItemHighlighted}>
          <Menu.Trigger>Toggle</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>One</Menu.Item>
                <Menu.Item>Two</Menu.Item>
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger>Three</Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item>Nested</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    it('ignores late mouse movement over an item after the menu has closed', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(
        <Menu.Root defaultOpen onItemHighlighted={onItemHighlighted}>
          <Menu.Trigger>Actions</Menu.Trigger>
          <Menu.Portal keepMounted>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>One</Menu.Item>
                <Menu.Item>Two</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const one = screen.getByText('One');
      const two = screen.getByText('Two');
      fireEvent.mouseMove(one, { movementX: 1 });
      await waitFor(() => expect(one).toHaveAttribute('data-highlighted'));
      expect(onItemHighlighted).toHaveBeenCalled();
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(screen.getByText('Actions')).toHaveAttribute('aria-expanded', 'false'),
      );
      expect(two).toBeInTheDocument();
      onItemHighlighted.mockClear();

      fireEvent.mouseMove(two, { movementX: 1 });
      await flushMicrotasks();
      expect(onItemHighlighted).not.toHaveBeenCalled();
      expect(two).not.toHaveAttribute('data-highlighted');
    });

    it('passes the keydown event for keyboard highlights', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(<HighlightMenu onItemHighlighted={onItemHighlighted} />);

      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('[Enter]');
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
      });

      await user.keyboard('{ArrowDown}');
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus();
      });

      const details = onItemHighlighted.mock.lastCall?.[1];
      expect(details.reason).toBe(REASONS.keyboard);
      expect(details.event).toBeInstanceOf(KeyboardEvent);
      expect(details.event.key).toBe('ArrowDown');
    });

    it('passes the keydown event for typeahead highlights', async () => {
      const onItemHighlighted = vi.fn();
      const { user } = await render(<HighlightMenu onItemHighlighted={onItemHighlighted} />);

      const trigger = screen.getByRole('button', { name: 'Toggle' });
      await act(async () => {
        trigger.focus();
      });
      await user.keyboard('[Enter]');
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
      });

      await user.keyboard('t');
      await waitFor(() => {
        expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus();
      });

      const details = onItemHighlighted.mock.lastCall?.[1];
      expect(details.reason).toBe(REASONS.keyboard);
      expect(details.event).toBeInstanceOf(KeyboardEvent);
      expect(details.event.key).toBe('t');
    });

    it('passes native mouse and pointer events for pointer highlights', async () => {
      const onItemHighlighted = vi.fn();
      await render(<HighlightMenu onItemHighlighted={onItemHighlighted} />);

      fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
      const item = await screen.findByRole('menuitem', { name: 'Two' });
      const hoverEvent = new MouseEvent('mousemove', { bubbles: true, movementX: 1 });
      fireEvent(item, hoverEvent);
      await waitFor(() => {
        expect(onItemHighlighted).toHaveBeenLastCalledWith(item, expect.anything());
      });

      const details = onItemHighlighted.mock.lastCall?.[1];
      expect(details.reason).toBe(REASONS.pointer);
      expect(details.event).toBeInstanceOf(MouseEvent);
      expect(details.event).toBe(hoverEvent);
      expect(details.event).not.toBeInstanceOf(PointerEvent);

      const leaveEvent = new PointerEvent('pointerout', {
        bubbles: true,
        pointerType: 'mouse',
      });
      fireEvent(item, leaveEvent);
      await waitFor(() => {
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          undefined,
          expect.objectContaining({ reason: 'pointer', event: leaveEvent }),
        );
      });
      expect(onItemHighlighted.mock.lastCall?.[1].event).toBe(leaveEvent);
    });

    it('passes the mouse event when a submenu trigger is hovered', async () => {
      const onItemHighlighted = vi.fn();
      await render(<HighlightMenu onItemHighlighted={onItemHighlighted} />);

      fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
      const submenuTrigger = await screen.findByRole('menuitem', { name: 'Three' });
      fireEvent.mouseEnter(submenuTrigger);
      await waitFor(() => {
        expect(onItemHighlighted).toHaveBeenLastCalledWith(submenuTrigger, expect.anything());
      });

      const details = onItemHighlighted.mock.lastCall?.[1];
      expect(details.reason).toBe(REASONS.pointer);
      expect(details.event).toBeInstanceOf(MouseEvent);
    });

    describe('reporting after the callback or the list changes', () => {
      function ReportingMenu(props: {
        onItemHighlighted?: Menu.Root.Props['onItemHighlighted'];
        inserted?: boolean;
      }) {
        return (
          <Menu.Root onItemHighlighted={props.onItemHighlighted}>
            <Menu.Trigger>Toggle</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  {props.inserted && <Menu.Item>Archive</Menu.Item>}
                  <Menu.Item>One</Menu.Item>
                  <Menu.Item>Two</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      async function openWithKeyboard(user: { keyboard: (text: string) => Promise<void> }) {
        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });
        await user.keyboard('[Enter]');
        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'One' })).toHaveFocus();
        });
      }

      it('does not report a stale highlight reason for a later list change', async () => {
        const onItemHighlighted = vi.fn();
        const { setProps, user } = await render(
          <ReportingMenu onItemHighlighted={onItemHighlighted} inserted />,
        );

        await act(async () => screen.getByRole('button', { name: 'Toggle' }).focus());
        await user.keyboard('[Enter]');
        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'Archive' })).toHaveFocus();
        });
        await user.keyboard('[ArrowDown][ArrowUp]');
        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'Archive' })).toHaveFocus();
        });
        expect(onItemHighlighted.mock.lastCall?.[1].reason).toBe(REASONS.keyboard);

        onItemHighlighted.mockClear();
        await setProps({ inserted: false });

        await waitFor(() => {
          expect(onItemHighlighted).toHaveBeenCalled();
        });
        expect(onItemHighlighted.mock.lastCall?.[1].reason).toBe(REASONS.none);
      });

      it('does not report the highlighted item again when an item is inserted before it', async () => {
        const onItemHighlighted = vi.fn();
        const { setProps, user } = await render(
          <ReportingMenu onItemHighlighted={onItemHighlighted} inserted={false} />,
        );

        await openWithKeyboard(user);
        await user.keyboard('[ArrowDown]');
        const two = screen.getByRole('menuitem', { name: 'Two' });
        await waitFor(() => {
          expect(two).toHaveFocus();
        });
        expect(onItemHighlighted.mock.lastCall?.[0]).toBe(two);

        onItemHighlighted.mockClear();
        await setProps({ inserted: true });

        expect(screen.getByRole('menuitem', { name: 'Archive' })).toBeVisible();
        expect(onItemHighlighted).not.toHaveBeenCalled();
      });

      it('reports highlights correctly after onItemHighlighted is removed and added back', async () => {
        const onItemHighlighted = vi.fn();
        const { setProps, user } = await render(
          <ReportingMenu onItemHighlighted={onItemHighlighted} />,
        );

        await openWithKeyboard(user);
        const one = screen.getByRole('menuitem', { name: 'One' });
        const two = screen.getByRole('menuitem', { name: 'Two' });

        // Moving while unobserved, then back once observed again, reports the keyboard move.
        await setProps({ onItemHighlighted: undefined });
        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(two).toHaveFocus();
        });
        await setProps({ onItemHighlighted });
        onItemHighlighted.mockClear();
        await user.keyboard('[ArrowUp]');
        await waitFor(() => {
          expect(onItemHighlighted).toHaveBeenLastCalledWith(
            one,
            expect.objectContaining({ reason: REASONS.keyboard }),
          );
        });
      });

      it('reports clearing a highlight made before onItemHighlighted was added', async () => {
        const onItemHighlighted = vi.fn();
        const { setProps, user } = await render(<ReportingMenu />);

        await user.click(screen.getByRole('button', { name: 'Toggle' }));
        const one = await screen.findByRole('menuitem', { name: 'One' });
        await hoverItem(user, one);
        await waitFor(() => {
          expect(one).toHaveAttribute('data-highlighted');
        });

        await setProps({ onItemHighlighted });
        await user.unhover(one);
        await waitFor(() => {
          expect(onItemHighlighted).toHaveBeenLastCalledWith(
            undefined,
            expect.objectContaining({ reason: REASONS.pointer }),
          );
        });
      });
    });
  });

  describe('submenu parent store subscription', () => {
    function trackSubscriptions(store: MenuStore<unknown>) {
      const subscribe = store.subscribe;
      let active = 0;
      store.subscribe = (listener) => {
        const unsubscribe = subscribe(listener);
        active += 1;
        let subscribed = true;
        return () => {
          if (subscribed) {
            subscribed = false;
            active -= 1;
          }
          unsubscribe();
        };
      };
      return () => active;
    }

    function StoreCapture(props: { onStore: (store: MenuStore<unknown>) => void }) {
      props.onStore(useMenuRootContext().store);
      return null;
    }

    function TestMenu(props: {
      showSubmenu: boolean;
      onParentStore: (store: MenuStore<unknown>) => void;
      onSubmenuStore?: (store: MenuStore<unknown>) => void;
    }) {
      return (
        <Menu.Root open>
          <StoreCapture onStore={props.onParentStore} />
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                {props.showSubmenu && (
                  <Menu.SubmenuRoot>
                    {props.onSubmenuStore && <StoreCapture onStore={props.onSubmenuStore} />}
                    <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                  </Menu.SubmenuRoot>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    async function leakedSubscriptionsAfterSubmenuUnmount(strict: boolean) {
      const Wrapper = strict ? React.StrictMode : React.Fragment;
      let parentStore: MenuStore<unknown> | undefined;
      const onParentStore = (store: MenuStore<unknown>) => {
        parentStore = store;
      };
      const { rerender } = await render(
        <Wrapper>
          <TestMenu showSubmenu={false} onParentStore={onParentStore} />
        </Wrapper>,
      );
      const activeSubscriptions = trackSubscriptions(parentStore!);
      // Replacing `subscribe` makes the parent's own store hooks resubscribe through the wrapper.
      await rerender(
        <Wrapper>
          <TestMenu showSubmenu={false} onParentStore={onParentStore} />
        </Wrapper>,
      );
      const baseline = activeSubscriptions();

      await rerender(
        <Wrapper>
          <TestMenu showSubmenu onParentStore={onParentStore} />
        </Wrapper>,
      );
      expect(activeSubscriptions()).toBeGreaterThan(baseline);

      await rerender(
        <Wrapper>
          <TestMenu showSubmenu={false} onParentStore={onParentStore} />
        </Wrapper>,
      );
      return activeSubscriptions() - baseline;
    }

    it('releases the subscriptions a submenu adds to its parent store when it unmounts', async () => {
      expect(await leakedSubscriptionsAfterSubmenuUnmount(false)).toBe(0);
    });

    it('releases them under StrictMode', async () => {
      expect(await leakedSubscriptionsAfterSubmenuUnmount(true)).toBe(0);
    });

    it('notifies submenu subscribers when shared parent state changes under StrictMode', async () => {
      let parentStore: MenuStore<unknown> | undefined;
      let submenuStore: MenuStore<unknown> | undefined;
      await render(
        <React.StrictMode>
          <TestMenu
            showSubmenu
            onParentStore={(store) => {
              parentStore = store;
            }}
            onSubmenuStore={(store) => {
              submenuStore = store;
            }}
          />
        </React.StrictMode>,
      );

      const submenuListener = vi.fn();
      const unsubscribe = submenuStore!.subscribe(submenuListener);
      await act(async () => {
        parentStore!.set('rootId', 'next-root-id');
      });
      unsubscribe();

      expect(submenuListener).toHaveBeenCalled();
    });
  });

  it('does not navigate the Menubar from a separate menu', async () => {
    const { user } = await render(
      <Menubar>
        <Menu.Root open>
          <Menu.Trigger>File</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Root open>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item>Nested</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        <Menu.Root>
          <Menu.Trigger>Edit</Menu.Trigger>
        </Menu.Root>
      </Menubar>,
    );
    const item = screen.getByText('Nested');
    // The initial focus of the nested popups is queued for the next frames.
    await act(async () => {
      for (let frame = 0; frame < 3; frame += 1) {
        // eslint-disable-next-line no-await-in-loop
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      }
    });
    await act(async () => item.focus());
    expect(item).toHaveFocus();
    await user.keyboard('[ArrowRight]');
    expect(item).toHaveFocus();
  });

  it.each(['ArrowRight', 'End'])(
    'does not navigate a Menubar containing the menu portal when %s is pressed in a nested popup',
    async (key) => {
      const container = React.createRef<HTMLDivElement>();
      const { user } = await render(
        <Menubar ref={container}>
          <Menu.Root open>
            <Menu.Trigger>File</Menu.Trigger>
            <Menu.Portal container={container}>
              <Menu.Positioner>
                <Menu.Popup>
                  <Popover.Root open>
                    <Popover.Portal>
                      <Popover.Positioner>
                        <Popover.Popup>
                          <button>Nested</button>
                        </Popover.Popup>
                      </Popover.Positioner>
                    </Popover.Portal>
                  </Popover.Root>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Root>
            <Menu.Trigger>Edit</Menu.Trigger>
          </Menu.Root>
        </Menubar>,
      );
      const button = screen.getByText('Nested');
      expect(container.current).toContainElement(button);
      await act(async () => button.focus());
      expect(button).toHaveFocus();

      await user.keyboard(`[${key}]`);
      await flushMicrotasks();
      expect(button).toHaveFocus();
    },
  );

  it('moves a horizontal parent menu when ArrowLeft closes its vertical submenu', async () => {
    const { user } = await render(
      <Menu.Root defaultOpen orientation="horizontal">
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.Item>First</Menu.Item>
              <Menu.SubmenuRoot>
                <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Nested</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
              <Menu.Item>Last</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );

    const first = screen.getByRole('menuitem', { name: 'First' });
    const submenuTrigger = screen.getByRole('menuitem', { name: 'More' });
    await act(async () => first.focus());
    await user.keyboard('[ArrowRight]');
    await waitFor(() => {
      expect(submenuTrigger).toHaveFocus();
    });
    await user.keyboard('[ArrowDown]');
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Nested' })).toHaveFocus();
    });

    await user.keyboard('[ArrowLeft]');
    await waitFor(() => {
      expect(first).toHaveFocus();
    });
    expect(submenuTrigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps a submenu open when ArrowLeft is pressed in a separate menu nested in it', async () => {
    const { user } = await render(
      <Menu.Root defaultOpen>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot defaultOpen>
                <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Root defaultOpen>
                        <Menu.Portal>
                          <Menu.Positioner>
                            <Menu.Popup>
                              <Menu.Item>One</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.Root>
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
    const item = screen.getByRole('menuitem', { name: 'One' });
    // The initial focus of the nested popups is queued for the next frames.
    await act(async () => {
      for (let frame = 0; frame < 3; frame += 1) {
        // eslint-disable-next-line no-await-in-loop
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      }
    });
    await act(async () => item.focus());
    expect(item).toHaveFocus();
    expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('[ArrowLeft]');
    await flushMicrotasks();
    expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(item).toHaveFocus();
  });

  describe('sibling submenus', () => {
    it('keeps a pending hover open on a closed, kept-mounted submenu when a sibling opens', async () => {
      const handleSecondOpenChange = vi.fn();
      const openFirstRef: { current: (() => void) | null } = { current: null };

      function App() {
        const [firstOpen, setFirstOpen] = React.useState(false);
        openFirstRef.current = () => setFirstOpen(true);
        return (
          <Menu.Root defaultOpen>
            <Menu.Trigger>Toggle</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.SubmenuRoot open={firstOpen} onOpenChange={setFirstOpen}>
                    <Menu.SubmenuTrigger>First</Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner>
                        <Menu.Popup data-testid="first-popup">
                          <Menu.Item>First item</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                  <Menu.SubmenuRoot onOpenChange={handleSecondOpenChange}>
                    <Menu.SubmenuTrigger delay={100}>Second</Menu.SubmenuTrigger>
                    <Menu.Portal keepMounted>
                      <Menu.Positioner>
                        <Menu.Popup data-testid="second-popup">
                          <Menu.Item>Second item</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }

      await render(<App />);
      expect(screen.getByTestId('second-popup')).not.toHaveAttribute('data-open');
      expect(screen.queryByTestId('first-popup')).toBe(null);

      // Fake timers keep the second submenu's open delay from ending before the first one opens.
      vi.useFakeTimers();
      try {
        enterWithMouse(screen.getByRole('menuitem', { name: 'Second' }));
        await act(async () => {
          openFirstRef.current!();
        });
        expect(screen.getByTestId('first-popup')).not.toBe(null);
        expect(handleSecondOpenChange).not.toHaveBeenCalled();

        await act(async () => {
          vi.advanceTimersByTime(200);
        });
      } finally {
        vi.useRealTimers();
      }

      expect(handleSecondOpenChange).toHaveBeenCalledWith(true, expect.anything());
      expect(screen.getByTestId('second-popup')).toHaveAttribute('data-open');
    });
  });

  describe('data-instant with a controlled `open` prop', () => {
    function ControlledMenu(props: { setOpenRef: React.Ref<(open: boolean) => void> }) {
      const [open, setOpen] = React.useState(false);
      React.useImperativeHandle(props.setOpenRef, () => setOpen, []);
      return (
        <Menu.Root open={open} onOpenChange={setOpen}>
          <Menu.Trigger>Trigger</Menu.Trigger>
          <Menu.Portal keepMounted>
            <Menu.Positioner>
              <Menu.Popup data-testid="popup">
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    async function renderControlled() {
      const setOpenRef = React.createRef<(open: boolean) => void>();
      const { user } = await render(<ControlledMenu setOpenRef={setOpenRef} />);
      const setOpen = async (open: boolean) => {
        await act(async () => {
          setOpenRef.current?.(open);
        });
      };

      await act(async () => {
        screen.getByRole('button', { name: 'Trigger' }).focus();
      });
      await user.keyboard('[Enter]');
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'click');

      return { user, setOpen };
    }

    it('keeps the instant type of a close request the parent accepts', async () => {
      const { user } = await renderControlled();

      await user.keyboard('[Escape]');

      await waitFor(() => {
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'dismiss');
    });

    it('drops the instant type of the open request when the prop closes the popup', async () => {
      const { setOpen } = await renderControlled();

      await setOpen(false);

      await waitFor(() => {
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');
    });

    it('drops the instant type of a dismissal when the prop reopens the popup', async () => {
      const { user, setOpen } = await renderControlled();
      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      });

      await setOpen(true);

      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-instant');
    });
  });

  describe('open change requests', () => {
    it('reports a close after the parent declined a hover open without canceling it', async () => {
      const handleOpenChange = vi.fn();
      function App() {
        const [open, setOpen] = React.useState(false);
        return (
          <Menu.Root
            open={open}
            onOpenChange={(nextOpen, eventDetails) => {
              handleOpenChange(nextOpen, eventDetails.reason);
              if (eventDetails.reason !== REASONS.triggerHover) {
                setOpen(nextOpen);
              }
            }}
          >
            <Menu.Trigger openOnHover delay={0}>
              Toggle
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }
      await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      enterWithMouse(trigger);
      await waitFor(() => {
        expect(handleOpenChange).toHaveBeenCalledWith(true, REASONS.triggerHover);
      });
      expect(screen.queryByRole('menu')).toBe(null);
      moveMouse(trigger, document.body);

      // The store can't tell a declined open from one the parent applies later, so the close is
      // reported.
      await waitFor(() => {
        expect(handleOpenChange).toHaveBeenLastCalledWith(false, REASONS.triggerHover);
      });
    });

    it('does not report a close after the parent canceled a hover open', async () => {
      const handleOpenChange = vi.fn();
      function App() {
        const [open, setOpen] = React.useState(false);
        return (
          <Menu.Root
            open={open}
            onOpenChange={(nextOpen, eventDetails) => {
              handleOpenChange(nextOpen, eventDetails.reason);
              if (eventDetails.reason === REASONS.triggerHover) {
                eventDetails.cancel();
              } else {
                setOpen(nextOpen);
              }
            }}
          >
            <Menu.Trigger openOnHover delay={0}>
              Toggle
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        );
      }
      await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      enterWithMouse(trigger);
      await waitFor(() => {
        expect(handleOpenChange).toHaveBeenCalledWith(true, REASONS.triggerHover);
      });
      moveMouse(trigger, document.body);
      await act(async () => {
        await wait(100);
      });

      expect(handleOpenChange.mock.calls).toEqual([[true, REASONS.triggerHover]]);
    });

    it('reports two identical requests made in one tick twice', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();
      const { user } = await render(
        <React.Fragment>
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Trigger handle={handle} id="trigger-a">
            Trigger A
          </Menu.Trigger>
          <Menu.Trigger handle={handle} id="trigger-b">
            Trigger B
          </Menu.Trigger>
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Trigger A' }));
      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBe(null);
      });
      onOpenChange.mockClear();

      await act(async () => {
        handle.open('trigger-b');
        handle.open('trigger-b');
      });

      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('button', { name: 'Trigger B' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    });

    it('ignores a request made before the root has mounted', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();

      function OpenOnMount() {
        React.useLayoutEffect(() => {
          handle.open('trigger');
        }, []);
        return null;
      }

      await render(
        <React.Fragment>
          <Menu.Trigger handle={handle} id="trigger">
            Trigger
          </Menu.Trigger>
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            <OpenOnMount />
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </React.Fragment>,
      );

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole('menu')).toBe(null);
    });

    it('accepts a request made after the root has mounted in the same commit', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();

      function OpenOnMount() {
        React.useLayoutEffect(() => {
          handle.open('trigger');
        }, []);
        return null;
      }

      await render(
        <React.Fragment>
          <Menu.Trigger handle={handle} id="trigger">
            Trigger
          </Menu.Trigger>
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <OpenOnMount />
        </React.Fragment>,
      );

      expect(onOpenChange.mock.calls[0][0]).toBe(true);
      expect(screen.queryByRole('menu')).not.toBe(null);
    });

    it('ignores a request identical to the open state the root committed', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();
      await render(
        <React.Fragment>
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Trigger handle={handle} id="trigger">
            Trigger
          </Menu.Trigger>
        </React.Fragment>,
      );

      await act(async () => {
        handle.open('trigger');
      });
      expect(screen.queryByRole('menu')).not.toBe(null);
      expect(onOpenChange).toHaveBeenCalledTimes(1);

      await act(async () => {
        handle.open('trigger');
      });

      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });

    it('ignores a close request while the menu is already closed', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();
      await render(
        <React.Fragment>
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Trigger handle={handle} id="trigger">
            Trigger
          </Menu.Trigger>
        </React.Fragment>,
      );
      expect(screen.queryByRole('menu')).toBe(null);

      await act(async () => {
        handle.close();
      });

      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it('drops a request made after the root unmounts', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();

      function Fixture({ showRoot }: { showRoot: boolean }) {
        return (
          <React.Fragment>
            {showRoot && (
              <Menu.Root handle={handle} onOpenChange={onOpenChange}>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            )}
            <Menu.Trigger handle={handle} id="trigger">
              Trigger
            </Menu.Trigger>
          </React.Fragment>
        );
      }

      const { setProps } = await render(<Fixture showRoot />);
      const store = handle.store;
      await setProps({ showRoot: false });

      await act(async () => {
        store.setOpen(true, createChangeEventDetails(REASONS.imperativeAction));
      });

      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it('reports the committed active trigger for a close that carries no trigger', async () => {
      const handle = Menu.createHandle();
      const onOpenChange = vi.fn();
      const { user } = await render(
        <React.Fragment>
          <Menu.Root handle={handle} onOpenChange={onOpenChange}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Trigger handle={handle} id="trigger-a">
            Trigger A
          </Menu.Trigger>
          <Menu.Trigger handle={handle} id="trigger-b">
            Trigger B
          </Menu.Trigger>
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Trigger B' }));
      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBe(null);
      });
      onOpenChange.mockClear();

      await act(async () => {
        handle.close();
      });

      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls[0][1].trigger).toBe(
        screen.getByRole('button', { name: 'Trigger B' }),
      );
    });

    it('resets allowMouseEnter once the menu unmounts after closing', async () => {
      const handle = Menu.createHandle();
      await render(
        <React.Fragment>
          <Menu.Root handle={handle}>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Trigger handle={handle} id="trigger">
            Trigger
          </Menu.Trigger>
        </React.Fragment>,
      );

      await act(async () => {
        handle.open('trigger');
      });
      await act(async () => {
        handle.store.set('allowMouseEnter', true);
      });
      expect(handle.store.state.allowMouseEnter).toBe(true);

      await act(async () => {
        handle.close();
      });
      await waitFor(() => {
        expect(screen.queryByRole('menu')).toBe(null);
      });

      expect(handle.store.state.allowMouseEnter).toBe(false);
    });

    it('marks a close without a reason as a dismissal', async () => {
      const handle = Menu.createHandle();
      await render(
        <React.Fragment>
          <Menu.Root handle={handle}>
            <Menu.Portal keepMounted>
              <Menu.Positioner>
                <Menu.Popup data-testid="popup">
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Menu.Trigger handle={handle} id="trigger">
            Trigger
          </Menu.Trigger>
        </React.Fragment>,
      );

      await act(async () => {
        handle.open('trigger');
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-open');

      await act(async () => {
        handle.store.setOpen(
          false,
          createChangeEventDetails(undefined as unknown as typeof REASONS.none),
        );
      });

      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'dismiss');
    });

    it('commits a hover open after the hover event has been dispatched', async () => {
      const menuPresentDuringEvent: boolean[] = [];
      await render(
        <Menu.Root>
          <Menu.Trigger openOnHover delay={0}>
            Trigger
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
      const trigger = screen.getByRole('button', { name: 'Trigger' });

      function recordMenu() {
        menuPresentDuringEvent.push(screen.queryByRole('menu') !== null);
      }

      // The trigger opens from a native `mouseenter` listener. One added after it runs once the
      // menu has handled the event. The event is dispatched outside `act()`, so React commits the
      // open on its own schedule.
      ignoreActWarnings();
      trigger.addEventListener('mouseenter', recordMenu);
      try {
        trigger.dispatchEvent(new MouseEvent('mouseenter'));
      } finally {
        trigger.removeEventListener('mouseenter', recordMenu);
      }

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBe(null);
      });
      expect(menuPresentDuringEvent).toEqual([false]);
    });

    it.skipIf(isJSDOM)(
      'reopens immediately when re-hovering the trigger during its close transition',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        // Long enough that a slow run can't finish the close before the re-enter.
        const closeTransitionMs = 10_000;
        const style = `
          @keyframes menu-reopen-during-close {
            from {
              opacity: 1;
            }
            to {
              opacity: 0.01;
            }
          }

          [data-testid="popup"][data-ending-style] {
            animation: menu-reopen-during-close ${closeTransitionMs}ms linear forwards;
          }
        `;

        const { user } = await render(
          <React.Fragment>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <Menu.Root>
              <Menu.Trigger openOnHover delay={500}>
                Trigger
              </Menu.Trigger>
              <Menu.Portal keepMounted>
                <Menu.Positioner>
                  <Menu.Popup data-testid="popup">
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </React.Fragment>,
        );

        const trigger = screen.getByRole('button', { name: 'Trigger' });

        await user.hover(trigger);
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
        });

        await user.unhover(trigger);
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toHaveAttribute('data-ending-style');
        });

        await user.hover(trigger);

        // Well under the open delay, so only the close-transition fast path can reopen it.
        await waitFor(
          () => {
            expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
          },
          { timeout: 200 },
        );
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-closed');
      },
    );

    it.skipIf(isJSDOM)(
      'leaves focus outside the menu when a keepMounted submenu reopens on hover',
      async () => {
        await render(
          <React.Fragment>
            <button type="button">Outside</button>
            <Menu.Root open modal={false} highlightItemOnHover={false}>
              <Menu.Trigger>Trigger</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Item</Menu.Item>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger delay={0}>More</Menu.SubmenuTrigger>
                      <Menu.Portal keepMounted>
                        <Menu.Positioner>
                          <Menu.Popup>
                            <Menu.Item>Submenu item</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </React.Fragment>,
        );

        const outside = screen.getByRole('button', { name: 'Outside' });
        const submenuTrigger = screen.getByRole('menuitem', { name: 'More' });

        // Open and close the submenu by pressing its trigger, then move focus out of the menu.
        fireEvent.mouseDown(submenuTrigger);
        await waitFor(() => {
          expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');
        });
        fireEvent.mouseDown(submenuTrigger);
        await waitFor(() => {
          expect(submenuTrigger).toHaveAttribute('aria-expanded', 'false');
        });
        await act(async () => {
          outside.focus();
        });

        enterWithMouse(submenuTrigger);
        await waitFor(() => {
          expect(submenuTrigger).toHaveAttribute('aria-expanded', 'true');
        });

        expect(outside).toHaveFocus();
      },
    );
  });
});
