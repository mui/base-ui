import { expect, vi, describe, beforeEach, it, afterEach } from 'vitest';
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
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Menu } from '@base-ui/react/menu';
import { Dialog } from '@base-ui/react/dialog';
import { AlertDialog } from '@base-ui/react/alert-dialog';
import { platform } from '@base-ui/utils/platform';
import userEvent from '@testing-library/user-event';
import {
  hoverItem,
  createRenderer,
  enterWithMouse,
  isJSDOM,
  isScrollLocked,
  moveMouse,
  popupConformanceTests,
  pressWithScreenReader,
  resetBrowserPointer,
  wait,
  waitSingleFrame,
  popupDismissConformanceTests,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { REASONS } from '../../internals/reasons';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { PATIENT_CLICK_THRESHOLD } from '../../internals/constants';
import type { MenuStore } from '../store/MenuStore';
import { useMenuRootContext } from './MenuRootContext';
import { popupListConformanceTests } from '../../../test/popupListConformanceTests';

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

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Menu.Root {...props.root}>
        <Menu.Trigger {...props.trigger}>Open menu</Menu.Trigger>
        <Menu.Portal {...props.portal}>
          <Menu.Positioner>
            <Menu.Popup {...props.popup}>
              <Menu.Item>Item</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'menu',
    modal: true,
  };

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
    ignoresElementsAddedWhileOpen: true,
  });

  describe('prop: openOnHover', () => {
    const hoverConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Menu.Root {...props.root}>
          <Menu.Trigger openOnHover {...props.trigger}>
            Open menu
          </Menu.Trigger>
          <Menu.Portal {...props.portal}>
            <Menu.Positioner>
              <Menu.Popup {...props.popup}>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      ),
      triggerMouseAction: 'hover',
      modal: false,
    };

    popupConformanceTests(hoverConfig);

    popupDismissConformanceTests({
      ...hoverConfig,
      outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });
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

  popupListConformanceTests({
    createComponent: ({ root, items, disabledItems, scrollerStyle, itemStyle, onItemClick }) => (
      <Menu.Root {...root}>
        <Menu.Trigger data-testid="trigger">Open menu</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-testid="popup">
              <Menu.List data-testid="scroller" style={scrollerStyle}>
                {items.map((item) => (
                  <Menu.Item
                    key={item}
                    disabled={disabledItems.includes(item)}
                    style={itemStyle}
                    onClick={onItemClick}
                  >
                    <span>{item}</span>
                  </Menu.Item>
                ))}
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ),
    render,
    itemRole: 'menuitem',
    listEnd: 'wrap',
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

  // All these tests run for contained and detached triggers.
  // The rendered menu has the same structure in most cases.
  describe.for([
    { name: 'contained triggers', Component: ContainedTriggerMenu },
    { name: 'detached triggers', Component: DetachedTriggerMenu },
  ])('when using $name', ({ Component: TestMenu }) => {
    it('sets aria-orientation on a horizontal popup', async () => {
      await render(<TestMenu rootProps={{ defaultOpen: true, orientation: 'horizontal' }} />);

      expect(screen.getByRole('menu')).toHaveAttribute('aria-orientation', 'horizontal');
    });

    it('does not render aria-orientation on a vertical popup', async () => {
      await render(<TestMenu rootProps={{ defaultOpen: true }} />);

      // `menu` is implicitly vertical.
      expect(screen.getByRole('menu')).not.toHaveAttribute('aria-orientation');
    });

    describe('keyboard navigation', () => {
      it('changes the highlighted item using the arrow keys', async () => {
        await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await userEvent.keyboard('[Enter]');

        const item1 = screen.getByTestId('item-1');
        const item2 = screen.getByTestId('item-2');
        const item3 = screen.getByTestId('item-3');

        await waitFor(() => {
          expect(item1).toHaveFocus();
        });

        await userEvent.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(item2).toHaveFocus();
        });

        await userEvent.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(item3).toHaveFocus();
        });

        await userEvent.keyboard('{ArrowUp}');
        await waitFor(() => {
          expect(item2).toHaveFocus();
        });
      });

      it.skipIf(isJSDOM)('navigates across grouped items with arrow keys and text', async () => {
        const { user } = await render(
          <TestMenu
            popupProps={{
              children: (
                <React.Fragment>
                  <Menu.Group>
                    <Menu.Item>Apple</Menu.Item>
                    <Menu.Item>Banana</Menu.Item>
                  </Menu.Group>
                  <Menu.Group>
                    <Menu.Item>Cherry</Menu.Item>
                  </Menu.Group>
                </React.Fragment>
              ),
            }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });
        await user.keyboard('[Enter]');

        const apple = screen.getByRole('menuitem', { name: 'Apple' });
        const banana = screen.getByRole('menuitem', { name: 'Banana' });
        const cherry = screen.getByRole('menuitem', { name: 'Cherry' });

        await waitFor(() => {
          expect(apple).toHaveFocus();
        });
        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(banana).toHaveFocus();
        });
        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(cherry).toHaveFocus();
        });

        await act(async () => {
          apple.focus();
        });
        await user.keyboard('c');
        await waitFor(() => {
          expect(cherry).toHaveFocus();
        });
      });

      it('closes with a `detail === 0` click event on keyboard item activation', async () => {
        const openChangeSpy = vi.fn();

        await render(<TestMenu rootProps={{ onOpenChange: openChangeSpy }} />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await userEvent.keyboard('[Enter]');

        const item1 = screen.getByTestId('item-1');
        await waitFor(() => {
          expect(item1).toHaveFocus();
        });

        await userEvent.keyboard('[Enter]');

        await waitFor(() => {
          expect(openChangeSpy.mock.lastCall?.[0]).toBe(false);
        });

        expect(openChangeSpy.mock.lastCall?.[1].reason).toBe(REASONS.itemPress);
        // Keyboard activation clicks carry `detail === 0`, which MenuRoot classifies
        // as a keyboard (instant) activation.
        expect((openChangeSpy.mock.lastCall?.[1].event as MouseEvent).detail).toBe(0);
      });

      it('changes the highlighted item using the Home and End keys', async () => {
        await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await userEvent.keyboard('[Enter]');
        const item1 = screen.getByTestId('item-1');
        const item5 = screen.getByTestId('item-5');

        await waitFor(() => {
          expect(item1).toHaveFocus();
        });

        await userEvent.keyboard('{End}');
        await waitFor(() => {
          expect(item5).toHaveFocus();
        });

        await userEvent.keyboard('{Home}');
        await waitFor(() => {
          expect(item1).toHaveFocus();
        });
      });

      it('includes disabled items during keyboard navigation', async () => {
        await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await userEvent.keyboard('[Enter]');

        const item1 = screen.getByTestId('item-1');
        const item2 = screen.getByTestId('item-2');
        const disabledItem3 = screen.getByTestId('item-3');

        await waitFor(() => {
          expect(item1).toHaveFocus();
        });

        await userEvent.keyboard('{ArrowDown}');

        await waitFor(() => {
          expect(item2).toHaveFocus();
        });

        await userEvent.keyboard('{ArrowDown}');

        await waitFor(() => {
          expect(disabledItem3).toHaveFocus();
        });

        expect(disabledItem3).toHaveAttribute('aria-disabled', 'true');
      });

      it.skipIf(isJSDOM)('skips items hidden with CSS during keyboard navigation', async () => {
        await render(
          <TestMenu
            popupProps={{
              children: (
                <React.Fragment>
                  <Menu.Item data-testid="item-1" style={{ display: 'none' }}>
                    Item 1
                  </Menu.Item>
                  <Menu.Item data-testid="item-2">Item 2</Menu.Item>
                  <Menu.Item data-testid="item-3">Item 3</Menu.Item>
                </React.Fragment>
              ),
            }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await userEvent.keyboard('[Enter]');

        const hiddenItem = screen.getByTestId('item-1');
        const item2 = screen.getByTestId('item-2');
        const item3 = screen.getByTestId('item-3');

        await waitFor(() => {
          expect(item2).toHaveFocus();
        });
        expect(hiddenItem).toHaveAttribute('tabindex', '-1');

        await userEvent.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(item3).toHaveFocus();
        });

        await userEvent.keyboard('{ArrowUp}');
        await waitFor(() => {
          expect(item2).toHaveFocus();
        });
      });

      describe('text navigation', () => {
        it.skipIf(isJSDOM)('changes the highlighted item', async () => {
          const itemElements = [
            <Menu.Item key="aa">Aa</Menu.Item>,
            <Menu.Item key="ba">Ba</Menu.Item>,
            <Menu.Item key="bb">Bb</Menu.Item>,
            <Menu.Item key="ca">Ca</Menu.Item>,
            <Menu.Item key="cb">Cb</Menu.Item>,
            <Menu.Item key="cd">Cd</Menu.Item>,
          ];

          const { user } = await render(
            <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
          );

          const items = screen.getAllByRole('menuitem');

          await act(async () => {
            items[0].focus();
          });

          await user.keyboard('c');
          await waitFor(() => {
            expect(screen.getByText('Ca')).toHaveFocus();
          });

          expect(screen.getByText('Ca')).toHaveAttribute('tabindex', '0');

          await user.keyboard('d');
          await waitFor(() => {
            expect(screen.getByText('Cd')).toHaveFocus();
          });

          expect(screen.getByText('Cd')).toHaveAttribute('tabindex', '0');
        });

        it.skipIf(isJSDOM)('skips items hidden with CSS in text navigation', async () => {
          const itemElements = [
            <Menu.Item key="hidden" data-testid="item-hidden" style={{ display: 'none' }}>
              Apple
            </Menu.Item>,
            <Menu.Item key="apricot" data-testid="item-apricot">
              Apricot
            </Menu.Item>,
            <Menu.Item key="banana" data-testid="item-banana">
              Banana
            </Menu.Item>,
          ];

          const { user } = await render(
            <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
          );

          const hiddenItem = screen.getByTestId('item-hidden');
          const apricotItem = screen.getByTestId('item-apricot');
          const bananaItem = screen.getByTestId('item-banana');

          await act(async () => {
            bananaItem.focus();
          });

          await user.keyboard('a');
          await waitFor(() => {
            expect(apricotItem).toHaveFocus();
          });

          expect(hiddenItem).toHaveAttribute('tabindex', '-1');
        });

        it.skipIf(isJSDOM)('skips natively disabled items in text navigation', async () => {
          const itemElements = [
            <Menu.Item key="apple">Apple</Menu.Item>,
            <Menu.Item
              key="banana"
              data-testid="item-banana"
              nativeButton
              render={<button type="button" disabled />}
            >
              Banana
            </Menu.Item>,
            <Menu.Item key="blueberry" data-testid="item-blueberry">
              Blueberry
            </Menu.Item>,
          ];

          const { user } = await render(
            <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
          );

          const appleItem = screen.getByText('Apple');
          const bananaItem = screen.getByTestId('item-banana');
          const blueberryItem = screen.getByTestId('item-blueberry');

          await act(async () => {
            appleItem.focus();
          });

          await user.keyboard('b');
          await waitFor(() => {
            expect(blueberryItem).toHaveFocus();
          });

          expect(bananaItem).toHaveAttribute('tabindex', '-1');
          expect(bananaItem).not.toHaveAttribute('data-highlighted');
        });

        it.skipIf(!isJSDOM)(
          'changes the highlighted item using text navigation on label prop',
          async () => {
            const itemElements = [
              <Menu.Item key="1" label="Aa">
                1
              </Menu.Item>,
              <Menu.Item key="2" label="Ba">
                2
              </Menu.Item>,
              <Menu.Item key="3" label="Bb">
                3
              </Menu.Item>,
              <Menu.Item key="4" label="Ca">
                4
              </Menu.Item>,
            ];

            const { user } = await render(<TestMenu popupProps={{ children: itemElements }} />);

            const trigger = screen.getByRole('button', { name: 'Toggle' });
            await user.click(trigger);
            const items = screen.getAllByRole('menuitem');
            await flushMicrotasks();

            await user.keyboard('b');
            await waitFor(() => {
              expect(items[1]).toHaveFocus();
            });

            await waitFor(() => {
              expect(items[1]).toHaveAttribute('tabindex', '0');
            });

            await user.keyboard('b');
            await waitFor(() => {
              expect(items[2]).toHaveFocus();
            });

            await waitFor(() => {
              expect(items[2]).toHaveAttribute('tabindex', '0');
            });

            await user.keyboard('b');
            await waitFor(() => {
              expect(items[2]).toHaveFocus();
            });

            await waitFor(() => {
              expect(items[2]).toHaveAttribute('tabindex', '0');
            });
          },
        );

        it.skipIf(isJSDOM)('skips the non-stringifiable items', async () => {
          const itemElements = [
            <Menu.Item key="aa">Aa</Menu.Item>,
            <Menu.Item key="ba">Ba</Menu.Item>,
            <Menu.Item key="empty" />,
            <Menu.Item key="nested">
              <div>Nested Content</div>
            </Menu.Item>,
            <Menu.Item key="undefined">{undefined}</Menu.Item>,
            <Menu.Item key="null">{null}</Menu.Item>,
            <Menu.Item key="bc">Bc</Menu.Item>,
          ];

          const { user } = await render(
            <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
          );

          const items = screen.getAllByRole('menuitem');

          await act(async () => {
            items[0].focus();
          });

          await user.keyboard('b');
          await waitFor(() => {
            expect(screen.getByText('Ba')).toHaveFocus();
          });
          expect(screen.getByText('Ba')).toHaveAttribute('tabindex', '0');

          await user.keyboard('c');
          await waitFor(() => {
            expect(screen.getByText('Bc')).toHaveFocus();
          });
          expect(screen.getByText('Bc')).toHaveAttribute('tabindex', '0');
        });

        it.skipIf(isJSDOM)('navigate to options with diacritic characters', async () => {
          const itemElements = [
            <Menu.Item key="aa">Aa</Menu.Item>,
            <Menu.Item key="ba">Ba</Menu.Item>,
            <Menu.Item key="bb">Bb</Menu.Item>,
            <Menu.Item key="bą">Bą</Menu.Item>,
          ];

          const { user } = await render(
            <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
          );

          const items = screen.getAllByRole('menuitem');

          await act(async () => {
            items[0].focus();
          });

          await user.keyboard('b');
          await waitFor(() => {
            expect(screen.getByText('Ba')).toHaveFocus();
          });
          expect(screen.getByText('Ba')).toHaveAttribute('tabindex', '0');

          await user.keyboard('ą');
          await waitFor(() => {
            expect(screen.getByText('Bą')).toHaveFocus();
          });
          expect(screen.getByText('Bą')).toHaveAttribute('tabindex', '0');
        });

        it.skipIf(isJSDOM)(
          'navigate to next options that begin with diacritic characters',
          async () => {
            const itemElements = [
              <Menu.Item key="aa">Aa</Menu.Item>,
              <Menu.Item key="ąa">ąa</Menu.Item>,
              <Menu.Item key="ąb">ąb</Menu.Item>,
              <Menu.Item key="ąc">ąc</Menu.Item>,
            ];

            const { user } = await render(
              <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
            );

            const items = screen.getAllByRole('menuitem');

            await act(async () => {
              items[0].focus();
            });

            await user.keyboard('ą');
            await waitFor(() => {
              expect(screen.getByText('ąa')).toHaveFocus();
            });
            expect(screen.getByText('ąa')).toHaveAttribute('tabindex', '0');
          },
        );

        it.skipIf(isJSDOM)(
          'does not trigger the onClick event when Space is pressed during text navigation',
          async () => {
            const handleClick = vi.fn();

            const itemElements = [
              <Menu.Item key="one" onClick={() => handleClick()}>
                Item One
              </Menu.Item>,
              <Menu.Item key="two" onClick={() => handleClick()}>
                Item Two
              </Menu.Item>,
              <Menu.Item key="three" onClick={() => handleClick()}>
                Item Three
              </Menu.Item>,
            ];

            const { user } = await render(
              <TestMenu rootProps={{ open: true }} popupProps={{ children: itemElements }} />,
            );

            const items = screen.getAllByRole('menuitem');

            await act(async () => {
              items[0].focus();
            });

            await user.keyboard('Item T');

            expect(handleClick.mock.calls.length > 0).toBe(false);

            await waitFor(() => {
              expect(items[1]).toHaveFocus();
            });
          },
        );

        it.skipIf(isJSDOM)(
          'does not open a submenu when pressing Space during a typeahead session',
          async () => {
            const { user } = await render(
              <TestMenu
                rootProps={{ open: true }}
                popupProps={{
                  children: (
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger data-testid="submenu-trigger">
                        Add to Playlist
                      </Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner>
                          <Menu.Popup data-testid="submenu">
                            <Menu.Item>Add now</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  ),
                }}
              />,
            );

            const submenuTrigger = screen.getByTestId('submenu-trigger');

            await act(async () => {
              submenuTrigger.focus();
            });

            await user.keyboard('Add to p');

            await waitFor(() => {
              expect(submenuTrigger).toHaveFocus();
            });

            await user.keyboard('[Space]');
            expect(screen.queryByTestId('submenu')).toBe(null);

            await user.keyboard('[Space]');
            expect(screen.queryByTestId('submenu')).toBe(null);
          },
        );

        it('opens a focused submenu trigger with Space when not typing', async () => {
          const { user } = await render(<TestMenu rootProps={{ open: true }} />);

          const submenuTrigger = screen.getByTestId('submenu-trigger');

          await act(async () => {
            submenuTrigger.focus();
          });

          await user.keyboard('[Space]');
          expect(screen.queryByTestId('submenu')).not.toBe(null);
        });

        it.skipIf(isJSDOM)(
          'matches "Item 2" after "Item " currently matches "Item 1"',
          async () => {
            const { user } = await render(
              <TestMenu
                rootProps={{ open: true }}
                popupProps={{
                  children: (
                    <React.Fragment>
                      <Menu.Item>Item 1</Menu.Item>
                      <Menu.Item data-testid="item-2">Item 2</Menu.Item>
                      <Menu.Item>Item 3</Menu.Item>
                    </React.Fragment>
                  ),
                }}
              />,
            );

            const item1 = screen.getByRole('menuitem', { name: 'Item 1' });
            const item2 = screen.getByTestId('item-2');

            await act(async () => {
              item1.focus();
            });

            await user.keyboard('Item 2');
            expect(item2).toHaveFocus();
          },
        );

        it.skipIf(isJSDOM)(
          'matches a submenu trigger label after a space + numeric suffix',
          async () => {
            const { user } = await render(
              <TestMenu
                rootProps={{ open: true }}
                popupProps={{
                  children: (
                    <React.Fragment>
                      <Menu.Item>Item 1</Menu.Item>
                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger data-testid="submenu-trigger">
                          Item 2
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner>
                            <Menu.Popup data-testid="submenu">
                              <Menu.Item>Nested 2.1</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                      <Menu.Item>Item 3</Menu.Item>
                    </React.Fragment>
                  ),
                }}
              />,
            );

            const item1 = screen.getByRole('menuitem', { name: 'Item 1' });
            const submenuTrigger = screen.getByTestId('submenu-trigger');

            await act(async () => {
              item1.focus();
            });

            await user.keyboard('Item 2');
            expect(submenuTrigger).toHaveFocus();
            expect(screen.queryByTestId('submenu')).toBe(null);
          },
        );
      });
    });

    describe('nested menus', () => {
      it('closes only a hover-opened submenu on Escape while focus stays on its trigger', async () => {
        const { user } = await render(<TestMenu submenuTriggerProps={{ delay: 0 }} />);

        await user.click(screen.getByRole('button', { name: 'Toggle' }));
        const submenuTrigger = await screen.findByTestId('submenu-trigger');
        await user.hover(submenuTrigger);
        await screen.findByTestId('submenu');
        await act(async () => {
          submenuTrigger.focus();
        });
        expect(screen.getByTestId('menu')).toBeVisible();

        await user.keyboard('{Escape}');

        await waitFor(() => {
          expect(screen.queryByTestId('submenu')).toBe(null);
        });
        expect(screen.getByTestId('menu')).toBeVisible();
      });

      it.skipIf(isJSDOM).each([
        { orientation: 'vertical', direction: 'ltr', openKey: 'ArrowRight', closeKey: 'ArrowLeft' },
        { orientation: 'vertical', direction: 'rtl', openKey: 'ArrowLeft', closeKey: 'ArrowRight' },
        { orientation: 'horizontal', direction: 'ltr', openKey: 'ArrowDown', closeKey: 'ArrowUp' },
        { orientation: 'horizontal', direction: 'rtl', openKey: 'ArrowDown', closeKey: 'ArrowUp' },
      ] as const)(
        'opens a nested menu of a $orientation $direction menu with $openKey key and closes it with $closeKey',
        async ({ orientation, direction, openKey, closeKey }) => {
          const { user } = await render(
            <DirectionProvider direction={direction}>
              <TestMenu rootProps={{ open: true, orientation }} submenuProps={{ orientation }} />
            </DirectionProvider>,
          );

          const submenuTrigger = screen.getByTestId('submenu-trigger');

          await act(async () => {
            submenuTrigger.focus();
          });

          // This check fails in JSDOM
          await waitFor(() => {
            expect(submenuTrigger).toHaveFocus();
          });

          await user.keyboard(`[${openKey}]`);

          await screen.findByTestId('submenu');

          const submenuItem1 = screen.getByTestId('item-4_1');
          await waitFor(() => {
            expect(submenuItem1).toHaveFocus();
          });

          await user.keyboard(`[${closeKey}]`);

          expect(screen.queryByTestId('submenu')).toBe(null);
          expect(submenuTrigger).toHaveFocus();
        },
      );

      it('opens submenu on click when openOnHover is false', async () => {
        const { user } = await render(<TestMenu submenuTriggerProps={{ openOnHover: false }} />);

        const mainTrigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(mainTrigger);

        const menu = await screen.findByTestId('menu');
        expect(screen.queryByTestId('submenu')).toBe(null);

        const submenuTrigger = await screen.findByTestId('submenu-trigger');
        await user.click(submenuTrigger);

        expect(menu).not.toBe(null);
        expect(await screen.findByTestId('item-4_1')).toHaveTextContent('Item 4.1');
      });

      it('renders root menu portal ownership without an accessibility role', async () => {
        const { user } = await render(<TestMenu />);

        const mainTrigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(mainTrigger);

        const menu = await screen.findByTestId('menu');
        const menuPortal = menu.closest('[data-base-ui-portal]');
        const menuPortalId = menuPortal?.id ?? '';
        const owner = menu.ownerDocument.querySelector('span[aria-owns]');

        expect(menuPortalId).not.toBe('');
        expect(owner).toHaveAttribute('aria-owns', menuPortalId);
        expect(owner).not.toHaveAttribute('role');
        // Clipping the owner's overflow also clips the owned menu for Voice Control.
        expect(owner).toHaveStyle({ clipPath: 'inset(50%)', position: 'fixed' });
        expect(owner).not.toHaveStyle({ overflow: 'hidden' });
      });

      it('renders submenu portal ownership as an allowed menu child', async () => {
        const { user } = await render(<TestMenu submenuTriggerProps={{ openOnHover: false }} />);

        const mainTrigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(mainTrigger);

        const menu = await screen.findByTestId('menu');
        const submenuTrigger = await screen.findByTestId('submenu-trigger');
        await user.click(submenuTrigger);

        const submenu = await screen.findByTestId('submenu');
        const submenuPortal = submenu.closest('[data-base-ui-portal]');
        const submenuPortalId = submenuPortal?.id ?? '';
        const owner = menu.querySelector('span[aria-owns]');

        expect(submenuPortalId).not.toBe('');
        expect(owner).toHaveAttribute('role', 'group');
        expect(owner).toHaveAttribute('aria-owns', submenuPortalId);
        expect(submenuTrigger).not.toHaveAttribute('aria-owns');
      });

      it('keeps the root menu open when a submenu opens and the trigger `render` element has a custom id', async () => {
        const onOpenChange = vi.fn();
        const { user } = await render(
          <TestMenu
            rootProps={{ onOpenChange }}
            triggerProps={{ render: <button id="custom-trigger" /> }}
            submenuTriggerProps={{ openOnHover: false }}
          />,
        );

        const mainTrigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(mainTrigger);

        await screen.findByTestId('menu');

        const submenuTrigger = await screen.findByTestId('submenu-trigger');
        await user.click(submenuTrigger);

        await screen.findByTestId('submenu');

        expect(screen.getByTestId('menu')).not.toBe(null);
        expect(onOpenChange).not.toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: REASONS.siblingOpen }),
        );
      });

      it('closes submenus when focus is lost by shift-tabbing from a nested menu', async () => {
        const { user } = await render(<TestMenu />);

        const mainTrigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(mainTrigger);

        await screen.findByTestId('menu');
        expect(screen.queryByTestId('submenu')).toBe(null);

        const submenuTrigger = await screen.findByTestId('submenu-trigger');
        await user.hover(submenuTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('submenu')).not.toBe(null);
        });

        const submenuItem = await screen.findByTestId('item-4_1');
        await act(async () => {
          submenuItem.focus();
        });

        await waitFor(() => {
          expect(submenuItem).toHaveFocus();
        });

        // Shift+Tab should close the submenu and focus should return to the submenu trigger
        await user.keyboard('{Shift>}{Tab}{/Shift}');

        await waitFor(() => {
          expect(screen.queryByTestId('submenu')).toBe(null);
        });

        expect(submenuTrigger).toHaveFocus();
        expect(screen.getByTestId('menu')).not.toBe(null);
      });

      it('closes the entire tree when clicking outside the deepest submenu', async () => {
        const { user } = await render(
          <div>
            <TestMenu />
            <button data-testid="outside">Outside</button>
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);

        const menu = await screen.findByTestId('menu');
        // The menu focuses itself a frame after opening; keys sent earlier go to the trigger.
        await waitFor(() => {
          expect(menu).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await user.keyboard('[ArrowDown]');
        await user.keyboard('[ArrowDown]');
        await user.keyboard('[ArrowDown]');

        const submenuTrigger1 = await screen.findByTestId('submenu-trigger');
        await waitFor(() => {
          expect(submenuTrigger1).toHaveFocus();
        });

        await user.keyboard('[ArrowRight]');
        await screen.findByTestId('submenu');
        await waitFor(() => {
          expect(screen.getByTestId('item-4_1')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await user.keyboard('[ArrowDown]');

        const submenuTrigger2 = await screen.findByTestId('nested-submenu-trigger');
        await waitFor(() => {
          expect(submenuTrigger2).toHaveFocus();
        });

        await user.keyboard('[ArrowRight]');
        await screen.findByTestId('nested-submenu');

        const outside = screen.getByTestId('outside');
        await user.click(outside);

        await waitFor(() => {
          expect(screen.queryByTestId('menu')).toBe(null);
        });
        expect(screen.queryByTestId('submenu')).toBe(null);
        expect(screen.queryByTestId('nested-submenu')).toBe(null);
      });

      it.skipIf(isJSDOM)(
        'calls onOpenChange with false exactly once per menu when a submenu item is clicked',
        async () => {
          const rootOnOpenChange = vi.fn();
          const submenuOnOpenChange = vi.fn();

          const { user } = await render(
            <TestMenu
              rootProps={{ onOpenChange: rootOnOpenChange }}
              submenuProps={{ onOpenChange: submenuOnOpenChange }}
              submenuTriggerProps={{ delay: 0, closeDelay: 50 }}
            />,
          );

          await user.click(screen.getByRole('button', { name: 'Toggle' }));
          await screen.findByTestId('menu');

          const submenuTrigger = await screen.findByTestId('submenu-trigger');
          await user.hover(submenuTrigger);

          await waitFor(() => {
            expect(screen.queryByTestId('submenu')).not.toBe(null);
          });

          // Schedule a delayed hover close, then click the item before it fires.
          fireEvent.mouseLeave(submenuTrigger);
          fireEvent.click(screen.getByTestId('item-4_1'));

          await waitFor(() => {
            expect(screen.queryByTestId('menu')).toBe(null);
          });

          // Wait out pending hover close timers; they must not refire a close.
          await wait(100);

          const rootCloseCalls = rootOnOpenChange.mock.calls.filter((args) => args[0] === false);
          const submenuCloseCalls = submenuOnOpenChange.mock.calls.filter(
            (args) => args[0] === false,
          );
          const staleHoverCloseCalls = submenuCloseCalls.filter(
            (args) => args[1].reason === REASONS.triggerHover,
          );
          expect(rootCloseCalls.length).toBe(1);
          expect(submenuCloseCalls.length).toBe(1);
          expect(staleHoverCloseCalls.length).toBe(0);
        },
      );

      it.skipIf(isJSDOM)(
        'returns focus to submenu triggers when closing nested menus',
        async () => {
          const { user } = await render(<TestMenu />);

          const trigger = screen.getByRole('button', { name: 'Toggle' });
          await user.click(trigger);

          const menu = await screen.findByTestId('menu');
          // The menu focuses itself a frame after opening; keys sent earlier go to the trigger.
          await waitFor(() => {
            expect(menu).toHaveFocus();
          });

          await user.keyboard('[ArrowDown]');
          await user.keyboard('[ArrowDown]');
          await user.keyboard('[ArrowDown]');
          await user.keyboard('[ArrowDown]');

          const submenuTrigger = await screen.findByTestId('submenu-trigger');
          await waitFor(() => {
            expect(submenuTrigger).toHaveFocus();
          });

          await user.keyboard('[ArrowRight]');

          const nestedSubmenuTrigger = await screen.findByTestId('nested-submenu-trigger');
          await waitFor(() => {
            expect(screen.getByTestId('item-4_1')).toHaveFocus();
          });
          await user.keyboard('[ArrowDown]');
          await user.keyboard('[ArrowDown]');

          await waitFor(() => {
            expect(nestedSubmenuTrigger).toHaveFocus();
          });

          await user.keyboard('[ArrowRight]');
          await screen.findByTestId('nested-submenu');
          await waitFor(() => {
            expect(screen.getByTestId('item-4_3_1')).toHaveFocus();
          });

          await user.keyboard('[ArrowLeft]');

          await waitFor(() => {
            expect(screen.queryByTestId('nested-submenu')).toBe(null);
          });
          expect(nestedSubmenuTrigger).toHaveFocus();

          await user.keyboard('[ArrowLeft]');

          await waitFor(() => {
            expect(screen.queryByTestId('submenu')).toBe(null);
          });
          expect(submenuTrigger).toHaveFocus();
        },
      );
    });

    describe('nested popups', () => {
      it('keeps the menu and dialog open when pressing Shift+Tab inside a nested dialog', async () => {
        function MenuWithNestedDialog() {
          return (
            <Menu.Root>
              <Menu.Trigger data-testid="menu-trigger">Open Menu</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup data-testid="menu-popup">
                    <Menu.Item>Item 1</Menu.Item>
                    <Dialog.Root>
                      <Menu.Item
                        render={<Dialog.Trigger />}
                        closeOnClick={false}
                        nativeButton
                        data-testid="dialog-trigger"
                      >
                        Open Dialog
                      </Menu.Item>
                      <Dialog.Portal>
                        <Dialog.Popup data-testid="dialog-popup">
                          <button type="button" data-testid="dialog-button">
                            Dialog Button
                          </button>
                        </Dialog.Popup>
                      </Dialog.Portal>
                    </Dialog.Root>
                    <Menu.Item>Item 2</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          );
        }

        const { user } = await render(<MenuWithNestedDialog />);

        const menuTrigger = screen.getByTestId('menu-trigger');
        await user.click(menuTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('menu-popup')).not.toBe(null);
        });

        const dialogTrigger = screen.getByTestId('dialog-trigger');
        await user.click(dialogTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('dialog-popup')).not.toBe(null);
        });

        const dialogButton = screen.getByTestId('dialog-button');
        await act(async () => {
          dialogButton.focus();
        });

        await waitFor(() => {
          expect(dialogButton).toHaveFocus();
        });

        // Shift+Tab inside the dialog should NOT close the menu or the dialog
        await user.keyboard('{Shift>}{Tab}{/Shift}');

        await flushMicrotasks();

        // Both menu and dialog should still be open
        expect(screen.getByTestId('menu-popup')).toBeInTheDocument();
        expect(screen.getByTestId('dialog-popup')).toBeInTheDocument();
      });

      it.skipIf(isJSDOM)(
        'keeps focus in a nested alert dialog popup when the pointer leaves the triggering menu item',
        async () => {
          function MenuWithNestedAlertDialog() {
            return (
              <Menu.Root>
                <Menu.Trigger data-testid="menu-trigger">Open Menu</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="menu-popup">
                      <Menu.Item>Item 1</Menu.Item>
                      <AlertDialog.Root>
                        <Menu.Item
                          render={<AlertDialog.Trigger />}
                          closeOnClick={false}
                          nativeButton
                          data-testid="alert-dialog-trigger"
                        >
                          Open Alert Dialog
                        </Menu.Item>
                        <AlertDialog.Portal>
                          <AlertDialog.Backdrop data-testid="alert-dialog-backdrop" />
                          <AlertDialog.Popup data-testid="alert-dialog-popup">
                            <AlertDialog.Close data-testid="alert-dialog-close">
                              Close
                            </AlertDialog.Close>
                          </AlertDialog.Popup>
                        </AlertDialog.Portal>
                      </AlertDialog.Root>
                      <Menu.Item>Item 2</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            );
          }

          const { user } = await render(<MenuWithNestedAlertDialog />);

          await user.click(screen.getByTestId('menu-trigger'));

          const alertDialogTrigger = await screen.findByTestId('alert-dialog-trigger');
          await user.click(alertDialogTrigger);

          const menuPopup = screen.getByTestId('menu-popup');
          const alertDialogPopup = await screen.findByTestId('alert-dialog-popup');

          await waitFor(() => {
            expect(alertDialogPopup.contains(document.activeElement)).toBe(true);
          });

          fireEvent.pointerLeave(alertDialogTrigger, {
            pointerType: 'mouse',
            relatedTarget: document.body,
          });

          await waitFor(() => {
            expect(alertDialogPopup.contains(document.activeElement)).toBe(true);
          });
          expect(menuPopup.contains(document.activeElement)).toBe(false);
        },
      );

      it.skipIf(isJSDOM)(
        'keeps pending focus in a nested dialog when the pointer leaves the triggering menu item',
        async () => {
          function MenuWithNestedDialog() {
            return (
              <Menu.Root>
                <Menu.Trigger data-testid="menu-trigger">Open Menu</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup data-testid="menu-popup">
                      <Menu.Item>Item 1</Menu.Item>
                      <Dialog.Root>
                        <Menu.Item
                          render={<Dialog.Trigger render={<div />} nativeButton={false} />}
                          closeOnClick={false}
                          data-testid="dialog-trigger"
                        >
                          Open Dialog
                        </Menu.Item>
                        <Dialog.Portal>
                          <Dialog.Popup data-testid="dialog-popup">
                            <Dialog.Close data-testid="dialog-close">Close</Dialog.Close>
                          </Dialog.Popup>
                        </Dialog.Portal>
                      </Dialog.Root>
                      <Menu.Item>Item 2</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            );
          }

          const { user } = await render(<MenuWithNestedDialog />);

          await user.click(screen.getByTestId('menu-trigger'));

          const frameCallbacks = new Map<number, FrameRequestCallback>();
          let frameId = 0;
          const requestAnimationFrameSpy = vi
            .spyOn(window, 'requestAnimationFrame')
            .mockImplementation((callback) => {
              frameId += 1;
              frameCallbacks.set(frameId, callback);
              return frameId;
            });
          const cancelAnimationFrameSpy = vi
            .spyOn(window, 'cancelAnimationFrame')
            .mockImplementation((id) => {
              frameCallbacks.delete(id);
            });

          try {
            const dialogTrigger = await screen.findByTestId('dialog-trigger');
            fireEvent.click(dialogTrigger);
            await flushMicrotasks();
            fireEvent.pointerLeave(dialogTrigger, {
              pointerType: 'mouse',
              relatedTarget: document.body,
            });

            const dialogClose = await screen.findByTestId('dialog-close');

            await waitFor(() => {
              expect(frameCallbacks.size).toBeGreaterThan(0);
            });

            act(() => {
              const callbacks = Array.from(frameCallbacks.values());
              frameCallbacks.clear();
              callbacks.forEach((callback) => callback(performance.now()));
            });

            await waitFor(() => {
              expect(dialogClose).toHaveFocus();
            });

            expect(screen.getByTestId('menu-popup').contains(document.activeElement)).toBe(false);
          } finally {
            requestAnimationFrameSpy.mockRestore();
            cancelAnimationFrameSpy.mockRestore();
          }
        },
      );
    });

    describe('focus management', () => {
      it('focuses the first item after the menu is opened by keyboard', async () => {
        await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await userEvent.keyboard('[Enter]');

        const [firstItem, ...otherItems] = screen.getAllByRole('menuitem');
        await waitFor(() => {
          expect(firstItem.tabIndex).toBe(0);
        });
        otherItems.forEach((item) => {
          expect(item.tabIndex).toBe(-1);
        });
      });

      it('focuses the first item when down arrow key opens the menu', async () => {
        const { user } = await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await user.keyboard('[ArrowDown]');

        const [firstItem, ...otherItems] = screen.getAllByRole('menuitem');
        await waitFor(() => expect(firstItem).toHaveFocus());
        expect(firstItem.tabIndex).toBe(0);
        otherItems.forEach((item) => {
          expect(item.tabIndex).toBe(-1);
        });
      });

      it('focuses the last item when up arrow key opens the menu', async () => {
        const { user } = await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await act(async () => {
          trigger.focus();
        });

        await user.keyboard('[ArrowUp]');

        const items = screen.getAllByRole('menuitem');
        await waitFor(() => {
          expect(items[4]).toHaveFocus();
        });

        expect(items[4].tabIndex).toBe(0);
        [items[0], items[1], items[2], items[3]].forEach((item) => {
          expect(item.tabIndex).toBe(-1);
        });
      });

      it('focuses the trigger after the menu is closed', async () => {
        const { user } = await render(
          <div>
            <input type="text" />
            <TestMenu />
            <input type="text" />
          </div>,
        );

        const button = screen.getByRole('button', { name: 'Toggle' });
        await user.click(button);

        const menuItem = await screen.findAllByRole('menuitem');
        await user.click(menuItem[0]);

        expect(button).toHaveFocus();
      });

      it.skipIf(isJSDOM)(
        'focuses the trigger after Escape when the closing menu receives mouseleave',
        async () => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

          const { user } = await render(
            <React.Fragment>
              <style>
                {`
                  .transition-test-indicator {
                    transition:
                      transform 100ms ease-out,
                      opacity 100ms ease-out;
                  }

                  .transition-test-indicator[data-ending-style] {
                    opacity: 0;
                    transform: scale(0.98);
                  }
                `}
              </style>
              <TestMenu popupProps={{ className: 'transition-test-indicator' }} />
            </React.Fragment>,
          );

          const button = screen.getByRole('button', { name: 'Toggle' });
          await user.click(button);

          const firstItem = await screen.findByTestId('item-1');
          await hoverItem(user, firstItem);

          await waitFor(() => {
            expect(firstItem).toHaveFocus();
          });

          await user.keyboard('[Escape]');

          // During an exit transition, the positioner can receive a mouseleave after Escape
          // when pointer-events change while the pointer rests over the popup.
          fireEvent.mouseLeave(screen.getByTestId('menu-positioner'), {
            relatedTarget: document.body,
          });

          await waitFor(() => {
            expect(screen.queryByRole('menu')).toBe(null);
          });
          expect(button).toHaveFocus();
        },
      );

      it.skipIf(isJSDOM)(
        'focuses the trigger after the menu is closed but not unmounted',
        async () => {
          const { user } = await render(
            <div>
              <input type="text" />
              <TestMenu portalProps={{ keepMounted: true }} />
              <input type="text" />
            </div>,
          );

          const button = screen.getByRole('button', { name: 'Toggle' });
          await user.click(button);

          const menuItem = await screen.findAllByRole('menuitem');
          await user.click(menuItem[0]);

          await waitFor(() => {
            expect(button).toHaveFocus();
          });
        },
      );
    });

    describe('focus guards', () => {
      it('closes the menu and moves focus to the next element when tabbing forward from the open menu', async () => {
        const { user } = await render(
          <div>
            <input />
            <TestMenu rootProps={{ modal: false }} />
            <input data-testid="after" />
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);

        await screen.findByTestId('menu');

        const menuItem = screen.getByTestId('item-1');
        await act(async () => {
          menuItem.focus();
        });

        await user.tab();

        expect(screen.getByTestId('after')).toHaveFocus();
        await waitFor(() => {
          expect(screen.queryByTestId('menu')).toBe(null);
        });
      });

      it('closes the menu and moves focus to the trigger when shift-tabbing from the open menu', async () => {
        const { user } = await render(
          <div>
            <input data-testid="before" />
            <TestMenu />
            <input />
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);

        await screen.findByTestId('menu');

        const menuItem = screen.getByTestId('item-1');
        await act(async () => {
          menuItem.focus();
        });

        await user.keyboard('{Shift>}{Tab}{/Shift}');

        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });

        await waitFor(() => {
          expect(screen.queryByTestId('menu')).toBe(null);
        });
      });
    });

    describe('prop: closeParentOnEsc', () => {
      it('does not close the parent menu when the Escape key is pressed by default', async () => {
        const { user } = await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-1')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-2')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-3')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
        });

        await user.keyboard('[ArrowRight]');
        await waitFor(() => {
          expect(screen.getByTestId('item-4_1')).toHaveFocus();
        });

        await user.keyboard('[Escape]');

        const menus = screen.queryAllByRole('menu', { hidden: false });
        await waitFor(() => {
          expect(menus.length).toBe(1);
        });

        expect(menus[0].dataset.testid).toBe('menu');
      });

      it('does not close the parent menu when the Escape key is pressed while focus is outside the menus', async () => {
        const { user } = await render(<TestMenu />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-1')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await user.keyboard('[ArrowDown]');
        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
        });

        await user.keyboard('[ArrowRight]');
        await waitFor(() => {
          expect(screen.getByTestId('item-4_1')).toHaveFocus();
        });

        await act(async () => {
          screen.getByTestId('item-4_1').blur();
        });
        expect(document.activeElement).toBe(document.body);

        await user.keyboard('[Escape]');

        await waitFor(() => {
          expect(screen.queryByTestId('submenu')).toBe(null);
        });
        expect(screen.getByTestId('menu')).not.toBe(null);
      });

      it('closes the parent menu when the Escape key is pressed  if `closeParentOnEsc=true`', async () => {
        const { user } = await render(<TestMenu submenuProps={{ closeParentOnEsc: true }} />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(async () => {
          trigger.focus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-1')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-2')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-3')).toHaveFocus();
        });

        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
        });

        await user.keyboard('[ArrowRight]');
        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'Item 4.1' })).toHaveFocus();
        });

        await user.keyboard('[Escape]');
        await flushMicrotasks();

        expect(screen.queryByRole('menu', { hidden: false })).toBe(null);
      });

      it('closes the parent menu when the Escape key is pressed while focus is outside the menus if `closeParentOnEsc=true`', async () => {
        const { user } = await render(<TestMenu submenuProps={{ closeParentOnEsc: true }} />);

        await act(async () => {
          screen.getByRole('button', { name: 'Toggle' }).focus();
        });
        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('item-1')).toHaveFocus();
        });
        await user.keyboard('[ArrowDown][ArrowDown][ArrowDown]');
        await waitFor(() => {
          expect(screen.getByTestId('submenu-trigger')).toHaveFocus();
        });
        await user.keyboard('[ArrowRight]');
        await waitFor(() => {
          expect(screen.getByTestId('item-4_1')).toHaveFocus();
        });

        await act(async () => {
          screen.getByTestId('item-4_1').blur();
        });
        expect(document.activeElement).toBe(document.body);

        await user.keyboard('[Escape]');

        await waitFor(() => {
          expect(screen.queryByTestId('menu')).toBe(null);
        });
        expect(screen.queryByTestId('submenu')).toBe(null);
      });
    });

    describe('prop: modal', () => {
      it('should render an internal backdrop when `true`', async () => {
        const { user } = await render(
          <div>
            <TestMenu rootProps={{ modal: true }} />
            <button>Outside</button>
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        const positioner = screen.getByTestId('menu-positioner');

        expect(positioner.previousElementSibling).toHaveAttribute('role', 'presentation');
      });

      it('should not render an internal backdrop when `false`', async () => {
        const { user } = await render(
          <div>
            <TestMenu rootProps={{ modal: false }} />
            <button>Outside</button>
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        const positioner = screen.getByTestId('menu-positioner');

        expect(positioner.previousElementSibling).toBe(null);
      });
    });

    describe('hover close', () => {
      it('does not close after hovering out of a popup opened without trigger hover', async () => {
        await render(<TestMenu rootProps={{ defaultOpen: true }} />);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        const positioner = screen.getByTestId('menu-positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        expect(screen.queryByRole('menu')).not.toBe(null);
      });
    });

    describe('controlled open interactions', () => {
      it('returns focus to the opener when a menu is opened programmatically', async () => {
        function Test() {
          const [open, setOpen] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setOpen(true)}>
                Open menu programmatically
              </button>
              <Menu.Root open={open} triggerId="menu-trigger" onOpenChange={setOpen}>
                <Menu.Trigger id="menu-trigger">Menu trigger</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
                      <Menu.Item>Close menu</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </React.Fragment>
          );
        }

        const { user } = await render(<Test />);

        const opener = screen.getByRole('button', { name: 'Open menu programmatically' });
        await user.click(opener);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        await user.click(screen.getByRole('menuitem', { name: 'Close menu' }));

        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });
        expect(opener).toHaveFocus();
      });

      it('does not close after hovering out of a popup opened externally', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setOpen(true)}>
                Show
              </button>
              <TestMenu rootProps={{ open, onOpenChange: setOpen }} />
            </React.Fragment>
          );
        }

        const { user } = await render(<App />);

        await user.click(screen.getByRole('button', { name: 'Show' }));

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        const positioner = screen.getByTestId('menu-positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        expect(screen.queryByRole('menu')).not.toBe(null);
      });

      it('closes after hovering out of a popup opened by its trigger', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <TestMenu
              rootProps={{ open, onOpenChange: setOpen, modal: false }}
              triggerProps={{ openOnHover: true, delay: 0 }}
            />
          );
        }

        await render(<App />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        expect(screen.queryByRole('menu')).not.toBe(null);

        const positioner = screen.getByTestId('menu-positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        expect(screen.queryByRole('menu')).toBe(null);
      });

      it('keeps the trigger that reopens the menu before its exit animation completes', async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        let finishExit!: () => void;
        const exitFinished = new Promise<void>((resolve) => {
          finishExit = resolve;
        });
        let setOpenExternal!: (open: boolean) => void;
        // Lets the test hold a controlled reopen back, the way React 18 can commit it only after
        // the exit animation's completion callback has run.
        let deferOpenChange = false;
        let deferredOpen: boolean | null = null;

        function App() {
          const [open, setOpen] = React.useState(false);
          setOpenExternal = setOpen;

          return (
            <Menu.Root
              open={open}
              onOpenChange={(nextOpen) => {
                if (deferOpenChange) {
                  deferredOpen = nextOpen;
                } else {
                  setOpen(nextOpen);
                }
              }}
            >
              <Menu.Trigger>Trigger 1</Menu.Trigger>
              <Menu.Trigger>Trigger 2</Menu.Trigger>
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

        const { user } = await render(<App />);
        const trigger1 = screen.getByRole('button', { name: 'Trigger 1' });
        const trigger2 = screen.getByRole('button', { name: 'Trigger 2' });
        const popup = screen.getByTestId('popup');

        await user.click(trigger1);
        await waitFor(() => {
          expect(trigger1).toHaveAttribute('aria-expanded', 'true');
        });

        Object.defineProperty(popup, 'getAnimations', {
          value: () => [{ finished: exitFinished }],
          configurable: true,
        });

        await act(async () => setOpenExternal(false));
        expect(popup).toHaveAttribute('data-ending-style');

        deferOpenChange = true;
        await user.click(trigger2);
        await waitFor(() => {
          expect(deferredOpen).toBe(true);
        });

        await act(async () => {
          finishExit();
        });
        await act(async () => setOpenExternal(true));

        expect(trigger2).toHaveAttribute('aria-expanded', 'true');
        expect(trigger1).toHaveAttribute('aria-expanded', 'false');
      });

      it('clears the active trigger when a controlled close completes without a reopen', async () => {
        let setOpenExternal!: (open: boolean) => void;

        function App() {
          const [open, setOpen] = React.useState(false);
          setOpenExternal = setOpen;

          return (
            <Menu.Root open={open} onOpenChange={setOpen}>
              <Menu.Trigger>Trigger 1</Menu.Trigger>
              <Menu.Trigger>Trigger 2</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup data-testid="popup">
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          );
        }

        const { user } = await render(<App />);
        const trigger1 = screen.getByRole('button', { name: 'Trigger 1' });

        await user.click(trigger1);
        await waitFor(() => {
          expect(trigger1).toHaveAttribute('aria-expanded', 'true');
        });

        await act(async () => setOpenExternal(false));
        await waitFor(() => {
          expect(screen.queryByTestId('popup')).toBe(null);
        });

        await act(async () => setOpenExternal(true));
        await waitFor(() => {
          expect(screen.queryByTestId('popup')).not.toBe(null);
        });

        expect(trigger1).toHaveAttribute('aria-expanded', 'false');
      });
    });

    describe.skipIf(isJSDOM)('scroll locking', () => {
      describe('interaction type tracking (openMethod)', () => {
        it('should not apply scroll lock when opened via touch', async () => {
          await render(<TestMenu rootProps={{ modal: true }} />);

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          fireEvent.pointerDown(trigger, { pointerType: 'touch' });
          fireEvent.mouseDown(trigger);

          const menu = await screen.findByRole('menu');

          const doc = menu.ownerDocument;

          expect(isScrollLocked(doc)).toBe(false);
        });

        it('should apply scroll lock when opened via mouse', async () => {
          const { user } = await render(<TestMenu rootProps={{ modal: true }} />);

          const trigger = screen.getByRole('button', { name: 'Toggle' });
          const doc = trigger.ownerDocument;

          await user.click(trigger);
          await screen.findByRole('menu');

          expect(isScrollLocked(doc)).toBe(true);
        });
      });

      describe('touch scroll lock', () => {
        it.each([
          { name: 'unmounted while closed', keepMounted: false },
          { name: 'kept mounted while closed', keepMounted: true },
        ])(
          'should apply scroll lock when a touch-opened popup $name covers the viewport width',
          async ({ keepMounted }) => {
            await render(
              <Menu.Root modal>
                <Menu.Trigger>Open</Menu.Trigger>
                <Menu.Portal keepMounted={keepMounted}>
                  <Menu.Positioner data-testid="positioner" style={{ width: 'calc(100vw - 10px)' }}>
                    <Menu.Popup>
                      <Menu.Item>1</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>,
            );

            const trigger = screen.getByRole('button', { name: 'Open' });

            fireEvent.pointerDown(trigger, { pointerType: 'touch' });
            fireEvent.mouseDown(trigger);

            const menu = await screen.findByRole('menu');
            const doc = menu.ownerDocument;

            await waitFor(() => {
              expect(isScrollLocked(doc)).toBe(true);
            });
          },
        );

        it.each([
          { name: 'unmounted while closed', keepMounted: false },
          { name: 'kept mounted while closed', keepMounted: true },
        ])(
          'should not apply scroll lock when a touch-opened popup $name is narrower than the viewport',
          async ({ keepMounted }) => {
            await render(
              <Menu.Root modal>
                <Menu.Trigger>Open</Menu.Trigger>
                <Menu.Portal keepMounted={keepMounted}>
                  <Menu.Positioner data-testid="positioner" style={{ width: '240px' }}>
                    <Menu.Popup>
                      <Menu.Item>1</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>,
            );

            const trigger = screen.getByRole('button', { name: 'Open' });

            fireEvent.pointerDown(trigger, { pointerType: 'touch' });
            fireEvent.mouseDown(trigger);

            const menu = await screen.findByRole('menu');
            const doc = menu.ownerDocument;

            await act(async () => {
              await new Promise<void>((resolve) => {
                requestAnimationFrame(() => resolve());
              });
            });

            expect(isScrollLocked(doc)).toBe(false);
          },
        );
      });
    });

    describe('prop: actionsRef', () => {
      it('unmounts the menu when the `unmount` method is called', async () => {
        const actionsRef = {
          current: {
            unmount: vi.fn(),
            close: vi.fn(),
          },
        };

        const { user } = await render(
          <TestMenu
            rootProps={{
              actionsRef,
              onOpenChange: (open, details) => {
                details.preventUnmountOnClose();
              },
            }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await act(() => {
          trigger.focus();
        });

        await user.keyboard('{Enter}');

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        await act(async () => {
          await new Promise((resolve) => {
            requestAnimationFrame(resolve);
          });

          actionsRef.current.unmount();
        });

        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });
      });
    });

    describe('prop: openOnHover', () => {
      it.skipIf(isJSDOM)(
        'keeps a hover-opened menu open while the pointer moves into its open submenu',
        async () => {
          ignoreActWarnings();
          const { userEvent: pointer } = await import('vitest/browser');
          await render(
            <Menu.Root>
              <Menu.Trigger openOnHover delay={0} closeDelay={0}>
                Open
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup data-testid="menu">
                    <Menu.Item>Item</Menu.Item>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger delay={0}>More</Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner>
                          <Menu.Popup data-testid="submenu">
                            <Menu.Item>Deep</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>,
          );

          await pointer.hover(screen.getByRole('button', { name: 'Open' }));
          await screen.findByTestId('menu');
          await pointer.hover(screen.getByRole('menuitem', { name: 'Item' }));
          await pointer.hover(screen.getByRole('menuitem', { name: 'More' }));
          await screen.findByTestId('submenu');

          await pointer.hover(screen.getByRole('menuitem', { name: 'Deep' }));
          await act(async () => {
            await wait(100);
          });

          expect(screen.queryByTestId('menu')).not.toBe(null);
          expect(screen.queryByTestId('submenu')).not.toBe(null);
        },
      );

      it('leaves the page interactive when it moves to a trigger the pointer reached through the popup', async () => {
        await render(
          <Menu.Root>
            <Menu.Trigger openOnHover delay={0}>
              First
            </Menu.Trigger>
            <Menu.Trigger openOnHover delay={0}>
              Second
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-testid="positioner">
                <Menu.Popup />
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );
        const [first, second] = [screen.getByText('First'), screen.getByText('Second')];
        enterWithMouse(first);
        const positioner = await screen.findByTestId('positioner');
        await waitFor(() => {
          expect(document.body.style.pointerEvents).toBe('none');
        });
        moveMouse(first, positioner);
        expect(document.body.style.pointerEvents).toBe('');

        moveMouse(positioner, second);
        fireEvent.mouseMove(second);
        await waitFor(() => {
          expect(second).toHaveAttribute('data-popup-open');
        });

        expect(document.body.style.pointerEvents).toBe('');
      });

      it('opens when the trigger is hovered and closes when it is no longer hovered', async () => {
        await render(<TestMenu triggerProps={{ openOnHover: true, delay: 0 }} />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await act(async () => {
          trigger.focus();
        });

        enterWithMouse(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        moveMouse(trigger, document.body);

        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });
      });

      it('does not focus the trigger when it closes because the pointer left', async () => {
        await render(<TestMenu triggerProps={{ openOnHover: true, delay: 0 }} />);
        const trigger = screen.getByRole('button', { name: 'Toggle' });

        enterWithMouse(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });
        expect(trigger).not.toHaveFocus();

        moveMouse(trigger, document.body);
        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });

        expect(trigger).not.toHaveFocus();
      });

      it('cancels a pending hover open when the `close` action is called', async () => {
        const handleOpenChange = vi.fn();
        const actionsRef = React.createRef<Menu.Root.Actions>();
        await render(
          <TestMenu
            rootProps={{ actionsRef, onOpenChange: handleOpenChange }}
            triggerProps={{ openOnHover: true, delay: 100 }}
          />,
        );

        enterWithMouse(screen.getByRole('button', { name: 'Toggle' }));
        await act(async () => {
          actionsRef.current!.close();
          await wait(200);
        });

        expect(handleOpenChange).not.toHaveBeenCalled();
        expect(screen.queryByRole('menu')).toBe(null);
      });

      it('opens the submenu on hover with zero delay', async () => {
        await render(
          <ContainedTriggerMenu
            rootProps={{ defaultOpen: true }}
            submenuTriggerProps={{ delay: 0 }}
          />,
        );

        const submenuTrigger = screen.getByTestId('submenu-trigger');

        await userEvent.hover(submenuTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('submenu')).not.toBe(null);
        });
      });

      it('does not clear body pointer-events styles when closing a scoped submenu', async () => {
        await render(
          <TestMenu
            rootProps={{ defaultOpen: true }}
            submenuTriggerProps={{ delay: 0, closeDelay: 0 }}
          />,
        );

        const submenuTrigger = screen.getByTestId('submenu-trigger');
        await userEvent.hover(submenuTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('submenu')).not.toBe(null);
        });

        const previousBodyPointerEvents = document.body.style.pointerEvents;
        try {
          document.body.style.pointerEvents = 'none';

          const sibling = screen.getByTestId('item-2');
          // Use fireEvent to bypass pointer-events checks during safe-polygon pointer events mutation
          fireEvent.mouseMove(sibling);

          await waitFor(() => {
            expect(screen.queryByTestId('submenu')).toBe(null);
          });

          expect(document.body.style.pointerEvents).toBe('none');
        } finally {
          document.body.style.pointerEvents = previousBodyPointerEvents;
        }
      });

      it('scopes submenu safePolygon pointer events to the parent menu with keepMounted portal', async () => {
        await render(
          <TestMenu
            rootProps={{ defaultOpen: true }}
            popupProps={{
              children: (
                <React.Fragment>
                  <Menu.Item data-testid="item-1">Item 1</Menu.Item>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger data-testid="submenu-trigger" delay={0}>
                      Item 2
                    </Menu.SubmenuTrigger>
                    <Menu.Portal keepMounted>
                      <Menu.Positioner data-testid="submenu-positioner">
                        <Menu.Popup data-testid="submenu">
                          <Menu.Item>Item 2.1</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                  <Menu.Item data-testid="item-3">Item 3</Menu.Item>
                </React.Fragment>
              ),
            }}
          />,
        );

        const submenuTrigger = screen.getByTestId('submenu-trigger');
        await userEvent.hover(submenuTrigger);

        await waitFor(() => {
          expect(screen.getByTestId('submenu')).not.toBe(null);
        });

        const menu = screen.getByTestId('menu');
        const submenuPositioner = screen.getByTestId('submenu-positioner');

        expect(menu.style.pointerEvents).toBe('none');
        expect(submenuPositioner.style.pointerEvents).toBe('auto');
        expect(screen.getByTestId('item-3').style.pointerEvents).toBe('');
      });

      it('should not close when submenu is hovered after root menu is hovered', async () => {
        await render(
          <TestMenu
            triggerProps={{ openOnHover: true, delay: 0 }}
            submenuTriggerProps={{ delay: 0 }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await act(async () => {
          trigger.focus();
        });

        await userEvent.hover(trigger);

        await waitFor(() => {
          expect(screen.getByTestId('menu')).not.toBe(null);
        });

        const menu = screen.getByTestId('menu');

        await userEvent.hover(menu);

        const submenuTrigger = screen.getByRole('menuitem', { name: 'Item 4' });

        await userEvent.hover(submenuTrigger);

        await waitFor(() => {
          expect(screen.getByTestId('menu')).not.toBe(null);
        });
        await waitFor(() => {
          expect(screen.getByTestId('submenu')).not.toBe(null);
        });

        const submenu = screen.getByTestId('submenu');

        // Use fireEvent to bypass pointer-events checks during safe-polygon pointer events mutation
        fireEvent.mouseMove(menu);
        fireEvent.mouseLeave(menu);
        await userEvent.hover(submenu);

        await waitFor(() => {
          expect(screen.getByTestId('menu')).not.toBe(null);
        });
        await waitFor(() => {
          expect(screen.getByTestId('submenu')).not.toBe(null);
        });
      });

      it('keeps the parent submenu open after a third-level submenu closes due to sibling hover', async () => {
        await render(
          <ContainedTriggerMenu
            triggerProps={{ openOnHover: true, delay: 0 }}
            submenuTriggerProps={{ delay: 0 }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await act(async () => {
          trigger.focus();
        });

        await userEvent.hover(trigger);

        await waitFor(() => {
          expect(screen.getByTestId('menu')).not.toBe(null);
        });

        // Open first-level submenu
        const level1Trigger = screen.getByRole('menuitem', { name: 'Item 4' });
        await userEvent.hover(level1Trigger);

        await waitFor(() => {
          expect(screen.getByTestId('submenu')).not.toBe(null);
        });

        // Open second-level submenu
        const level2Trigger = screen.getByRole('menuitem', { name: 'Item 4.3' });
        await userEvent.hover(level2Trigger);

        await waitFor(() => {
          expect(screen.getByTestId('nested-submenu')).not.toBe(null);
        });

        // Hover a sibling item in the parent submenu to close the second-level submenu
        const parentSibling = screen.getByRole('menuitem', { name: 'Item 4.2' });
        // Use fireEvent to bypass pointer-events checks during safe-polygon pointer events mutation
        fireEvent.mouseMove(parentSibling);

        await waitFor(() => {
          expect(screen.queryByTestId('nested-submenu')).toBe(null);
        });

        // Now unhover the parent submenu container; it should remain open
        const submenu1 = screen.getByTestId('submenu');
        fireEvent.mouseLeave(submenu1);

        // Parent submenu should still be open
        await waitFor(() => {
          expect(screen.getByTestId('submenu')).not.toBe(null);
        });
      });

      describe('modal behavior', () => {
        const { render: renderFakeTimers, clock } = createRenderer();

        clock.withFakeTimers();

        it('reopens on hover after an impatient click closes via item press', async () => {
          await renderFakeTimers(<TestMenu triggerProps={{ openOnHover: true, delay: 100 }} />);

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger, { movementX: 10, movementY: 0 });

          clock.tick(100);
          await flushMicrotasks();

          expect(screen.queryByRole('menu')).not.toBe(null);

          clock.tick(PATIENT_CLICK_THRESHOLD - 1);
          fireEvent.click(trigger);

          await flushMicrotasks();

          fireEvent.click(screen.getByTestId('item-1'));

          await flushMicrotasks();

          expect(screen.queryByRole('menu')).toBe(null);

          // Re-enter with mouse events only. A fresh pointerenter can be
          // missed after the click-driven close, but hover should still work.
          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger, { movementX: 10, movementY: 0 });

          clock.tick(100);
          await flushMicrotasks();

          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        it('treats hover-opened menus as modal after a click', async () => {
          await renderFakeTimers(
            <Menu.Root>
              <Menu.Trigger openOnHover delay={0}>
                Toggle
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner data-testid="positioner">
                  <Menu.Popup>
                    <Menu.Item>Item 1</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>,
          );

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger);

          await flushMicrotasks();
          expect(screen.queryByRole('menu')).not.toBe(null);

          const positioner = screen.getByTestId('positioner');
          expect(positioner.previousElementSibling).toBe(null);

          clock.tick(PATIENT_CLICK_THRESHOLD - 1);
          fireEvent.click(trigger);

          await flushMicrotasks();
          expect(positioner.previousElementSibling).toHaveAttribute('role', 'presentation');
        });
      });
    });

    describe('prop: closeDelay', () => {
      const { render: renderFakeTimers, clock } = createRenderer();

      clock.withFakeTimers();

      it('should close after delay', async () => {
        await renderFakeTimers(
          <TestMenu triggerProps={{ openOnHover: true, delay: 0, closeDelay: 100 }} />,
        );

        const anchor = screen.getByRole('button');

        fireEvent.mouseEnter(anchor);
        fireEvent.mouseMove(anchor);

        await flushMicrotasks();

        expect(screen.getByText('Item 1')).not.toBe(null);

        fireEvent.mouseLeave(anchor);

        clock.tick(50);

        expect(screen.getByText('Item 1')).not.toBe(null);

        clock.tick(50);

        expect(screen.queryByText('Item 1')).toBe(null);
      });

      it('should close submenu after delay when hovering a sibling item', async () => {
        await renderFakeTimers(
          <TestMenu
            triggerProps={{ openOnHover: true, delay: 0 }}
            submenuTriggerProps={{ delay: 0, closeDelay: 100 }}
          />,
        );

        const trigger = screen.getByRole('button');

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await flushMicrotasks();

        // Open the submenu by hovering its trigger
        const submenuTrigger = screen.getByRole('menuitem', { name: 'Item 4' });
        fireEvent.mouseEnter(submenuTrigger);
        fireEvent.mouseMove(submenuTrigger);

        await flushMicrotasks();

        expect(screen.queryByTestId('submenu')).not.toBe(null);

        // Hover a sibling item in the parent menu
        const siblingItem = screen.getByRole('menuitem', { name: 'Item 1' });
        fireEvent.mouseMove(siblingItem);

        // Submenu should still be open after partial delay
        clock.tick(50);
        expect(screen.queryByTestId('submenu')).not.toBe(null);

        // Submenu should close after the full delay
        clock.tick(50);
        expect(screen.queryByTestId('submenu')).toBe(null);
      });

      it('should not restart closeDelay on repeated mousemove over sibling items', async () => {
        await renderFakeTimers(
          <TestMenu
            triggerProps={{ openOnHover: true, delay: 0 }}
            submenuTriggerProps={{ delay: 0, closeDelay: 100 }}
          />,
        );

        const trigger = screen.getByRole('button');

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        await flushMicrotasks();

        // Open the submenu by hovering its trigger
        const submenuTrigger = screen.getByRole('menuitem', { name: 'Item 4' });
        fireEvent.mouseEnter(submenuTrigger);
        fireEvent.mouseMove(submenuTrigger);

        await flushMicrotasks();

        expect(screen.queryByTestId('submenu')).not.toBe(null);

        // Hover a sibling item in the parent menu
        const siblingItem = screen.getByRole('menuitem', { name: 'Item 1' });
        fireEvent.mouseMove(siblingItem);

        // Wait 80ms (most of the delay), then move again over the sibling
        clock.tick(80);
        expect(screen.queryByTestId('submenu')).not.toBe(null);

        // Move again - this should NOT restart the timer
        fireEvent.mouseMove(siblingItem);

        // After 20 more ms (100ms total from first move), the submenu should close
        clock.tick(20);
        expect(screen.queryByTestId('submenu')).toBe(null);
      });
    });

    describe('submenu hover open', () => {
      const { render: renderFakeTimers, clock } = createRenderer();

      clock.withFakeTimers();

      it('opens a submenu after a plain delay without waiting for the pointer to rest', async () => {
        // The menu is opened programmatically, so `allowMouseEnter` starts
        // `false`. Hovering the submenu trigger as the first item must still
        // open it after a plain delay rather than collapsing to a rest-only
        // path that requires the cursor to stop moving.
        await renderFakeTimers(
          <TestMenu rootProps={{ open: true }} submenuTriggerProps={{ delay: 100 }} />,
        );

        const submenuTrigger = screen.getByTestId('submenu-trigger');

        fireEvent.mouseEnter(submenuTrigger);
        fireEvent.mouseMove(submenuTrigger, { movementX: 10 });

        // Keep the pointer moving past the open delay so it never comes to rest.
        clock.tick(40);
        fireEvent.mouseMove(submenuTrigger, { movementX: 10 });
        clock.tick(40);
        fireEvent.mouseMove(submenuTrigger, { movementX: 10 });
        clock.tick(40);

        await flushMicrotasks();

        expect(screen.queryByTestId('submenu')).not.toBe(null);
      });

      it('cancels a pending submenu hover-open when the pointer leaves via mouseout', async () => {
        // Chrome can drop a submenu trigger's non-bubbling `mouseleave` during a
        // fast pointer sweep across adjacent triggers, but the bubbling
        // `mouseout` still fires. The pending delayed open must be cancelled from
        // that `mouseout`, otherwise a stale submenu opens for a trigger the
        // pointer has already left (stranding the parent at
        // `pointer-events: none`). See #5152.
        await renderFakeTimers(
          <TestMenu rootProps={{ open: true }} submenuTriggerProps={{ delay: 100 }} />,
        );

        const submenuTrigger = screen.getByTestId('submenu-trigger');
        const otherItem = screen.getByTestId('item-1');

        // Arm the submenu's delayed open, then leave the trigger via `mouseout`
        // (with `relatedTarget` outside it) but without delivering `mouseleave`.
        fireEvent.mouseMove(submenuTrigger, { movementX: 10 });
        fireEvent.mouseEnter(submenuTrigger);
        fireEvent.mouseOut(submenuTrigger, { relatedTarget: otherItem });

        // Let the open delay elapse.
        clock.tick(200);
        await flushMicrotasks();

        expect(screen.queryByTestId('submenu')).toBe(null);
      });

      it('keeps a pending submenu hover-open when mouseout stays within the trigger', async () => {
        // `mouseout` bubbles and fires as the pointer moves between elements
        // inside the trigger's own subtree. Those crossings (where
        // `relatedTarget` is still inside the trigger) must not cancel the
        // pending open, otherwise a plain hover would never open the submenu.
        // See #5152.
        await renderFakeTimers(
          <TestMenu rootProps={{ open: true }} submenuTriggerProps={{ delay: 100 }} />,
        );

        const submenuTrigger = screen.getByTestId('submenu-trigger');

        // Arm the submenu's delayed open, then fire a `mouseout` whose
        // `relatedTarget` is still inside the trigger (the trigger itself).
        fireEvent.mouseMove(submenuTrigger, { movementX: 10 });
        fireEvent.mouseEnter(submenuTrigger);
        fireEvent.mouseOut(submenuTrigger, { relatedTarget: submenuTrigger });

        // Let the open delay elapse.
        clock.tick(200);
        await flushMicrotasks();

        expect(screen.queryByTestId('submenu')).not.toBe(null);
      });
    });

    describe.skipIf(isJSDOM)('mouse interaction', () => {
      afterEach(async () => {
        const { cleanup } = await import('vitest-browser-react');
        await cleanup();
      });

      it('triggers a menu item and closes the menu on click, drag, release', async () => {
        ignoreActWarnings();
        const openChangeSpy = vi.fn();
        const clickSpy = vi.fn();

        const items = [
          <Menu.Item key="1" data-testid="item-1">
            1
          </Menu.Item>,
          <Menu.Item key="2" data-testid="item-2" onClick={clickSpy}>
            2
          </Menu.Item>,
          <Menu.Item key="3" data-testid="item-3">
            3
          </Menu.Item>,
        ];

        await render(
          <div>
            <TestMenu
              rootProps={{ onOpenChange: openChangeSpy }}
              popupProps={{ children: items }}
            />
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.mouseDown(trigger);

        await waitFor(() => {
          expect(screen.queryByTestId('menu')).not.toBe(null);
        });

        await wait(200);

        const item2 = screen.getByTestId('item-2');
        fireEvent.mouseUp(item2);

        await waitFor(() => {
          expect(screen.queryByTestId('menu')).toBe(null);
        });

        expect(clickSpy.mock.calls.length).toBe(1);

        expect(openChangeSpy.mock.calls.length).toBe(2);
        expect(openChangeSpy.mock.calls[0][0]).toBe(true);
        expect(openChangeSpy.mock.lastCall?.[0]).toBe(false);
        expect(openChangeSpy.mock.lastCall?.[1].reason).toBe(REASONS.itemPress);
        // The synthesized drag-release click must carry `detail: 1` so MenuRoot does
        // not classify it as a keyboard (`detail === 0`) activation.
        expect((openChangeSpy.mock.lastCall?.[1].event as MouseEvent).detail).toBe(1);
      });

      it('continues arrow navigation from a checkbox item selected by drag release', async () => {
        ignoreActWarnings();
        const { user } = await render(
          <Menu.Root>
            <Menu.Trigger>Toggle</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>One</Menu.Item>
                  <Menu.CheckboxItem>Two</Menu.CheckboxItem>
                  <Menu.Item>Three</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        fireEvent.mouseDown(trigger);

        const firstItem = await screen.findByRole('menuitem', { name: 'One' });
        const checkboxItem = screen.getByRole('menuitemcheckbox', { name: 'Two' });
        const thirdItem = screen.getByRole('menuitem', { name: 'Three' });
        await waitFor(() => {
          expect(firstItem).toHaveFocus();
        });

        await wait(200);

        fireEvent.mouseUp(checkboxItem);

        await waitFor(() => {
          expect(checkboxItem).toHaveAttribute('aria-checked', 'true');
        });
        expect(checkboxItem).toHaveFocus();
        expect(screen.getByRole('menu')).toBeInTheDocument();

        await user.keyboard('{ArrowDown}');
        await waitFor(() => {
          expect(thirdItem).toHaveFocus();
        });
      });

      it('focuses a disabled item on drag release without activating it', async () => {
        ignoreActWarnings();
        const onClick = vi.fn();
        await render(
          <Menu.Root highlightItemOnHover={false}>
            <Menu.Trigger>Toggle</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item>One</Menu.Item>
                  <Menu.Item disabled onClick={onClick}>
                    Two
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
        );

        fireEvent.mouseDown(screen.getByRole('button', { name: 'Toggle' }));

        const firstItem = await screen.findByRole('menuitem', { name: 'One' });
        const disabledItem = screen.getByRole('menuitem', { name: 'Two' });
        await waitFor(() => {
          expect(firstItem).toHaveFocus();
        });

        await wait(200);
        fireEvent.mouseUp(disabledItem);
        await flushMicrotasks();

        expect(disabledItem).toHaveFocus();
        expect(onClick).not.toHaveBeenCalled();
        expect(screen.getByRole('menu')).toBeInTheDocument();
      });

      it('closes the menu on click, drag outside, release', async () => {
        const { userEvent: user, page } = await import('vitest/browser');
        const { render: vbrRender } = await import('vitest-browser-react');

        const openChangeSpy = vi.fn();

        const items = [
          <Menu.Item key="1" data-testid="item-1">
            1
          </Menu.Item>,
          <Menu.Item key="2" data-testid="item-2">
            2
          </Menu.Item>,
          <Menu.Item key="3" data-testid="item-3">
            3
          </Menu.Item>,
        ];

        await vbrRender(
          <div>
            <TestMenu
              rootProps={{ onOpenChange: openChangeSpy }}
              popupProps={{ children: items }}
            />
            <div data-testid="outside">Outside</div>
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        // eslint-disable-next-line testing-library/prefer-screen-queries -- The browser locator must resolve after pointer-down.
        const backdrop = page.getByRole('presentation').first();

        await user.dragAndDrop(trigger, backdrop);

        await waitFor(() => {
          expect(screen.queryByTestId('menu')).toBe(null);
        });

        expect(openChangeSpy.mock.calls.length).toBe(2);
        expect(openChangeSpy.mock.calls[0][0]).toBe(true);
        expect(openChangeSpy.mock.lastCall?.[0]).toBe(false);
        expect(openChangeSpy.mock.lastCall?.[1].reason).toBe(REASONS.cancelOpen);
      });
    });

    describe('BaseUIChangeEventDetails', () => {
      it('unmounts on a later normal close after a preventUnmountOnClose cycle and reopen', async () => {
        let preventNextUnmount = true;
        const { user } = await render(
          <TestMenu
            rootProps={{
              onOpenChange: (open, details) => {
                if (!open && preventNextUnmount) {
                  preventNextUnmount = false;
                  details.preventUnmountOnClose();
                }
              },
            }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('menu')).not.toBe(null);
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).not.toHaveAttribute('data-popup-open');
        });
        expect(screen.queryByRole('menu')).not.toBe(null);

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).toHaveAttribute('data-popup-open');
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('menu')).toBe(null);
        });
      });
    });
  });

  it('does not leave a tabbable item after tabbing out of a keepMounted menu before close', async () => {
    const actionsRef = {
      current: {
        unmount: vi.fn(),
        close: vi.fn(),
      },
    };

    const { user } = await render(
      <div>
        <input />
        <DetachedTriggerMenu
          rootProps={{ modal: false, actionsRef }}
          portalProps={{ keepMounted: true }}
        />
        <input data-testid="after" />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Toggle' });
    await act(async () => {
      trigger.focus();
    });
    await user.keyboard('[Enter]');

    const menuItem = await screen.findByTestId('item-1');
    await waitFor(() => {
      expect(menuItem).toHaveFocus();
    });
    expect(menuItem).toHaveAttribute('tabindex', '0');

    await user.tab();

    await waitFor(() => {
      expect(screen.getByTestId('after')).toHaveFocus();
    });

    await act(async () => {
      actionsRef.current.close();
    });

    await waitFor(() => {
      expect(screen.getByTestId('menu')).not.toHaveAttribute('data-open');
    });
    expect(menuItem).toHaveAttribute('tabindex', '-1');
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
    it('marks items as disabled when controlled open', async () => {
      await render(
        <TestMenuContents
          rootProps={{ open: true, disabled: true }}
          popupProps={{
            children: (
              <React.Fragment>
                <Menu.Item data-testid="item">Item</Menu.Item>
                <Menu.CheckboxItem data-testid="checkbox-item">Checkbox item</Menu.CheckboxItem>
                <Menu.RadioGroup>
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
          <ReportingMenu onItemHighlighted={onItemHighlighted} inserted={false} />,
        );

        await openWithKeyboard(user);
        await user.keyboard('[ArrowDown]');
        await waitFor(() => {
          expect(screen.getByRole('menuitem', { name: 'Two' })).toHaveFocus();
        });
        expect(onItemHighlighted.mock.lastCall?.[1].reason).toBe(REASONS.keyboard);

        onItemHighlighted.mockClear();
        await setProps({ inserted: true });

        await waitFor(() => {
          expect(onItemHighlighted).toHaveBeenCalled();
        });
        expect(onItemHighlighted.mock.lastCall?.[1].reason).toBe(REASONS.none);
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

function ContainedTriggerMenu(props: TestMenuProps) {
  const { triggerProps, ...rest } = props;
  return (
    <TestMenuContents {...rest}>
      <Menu.Trigger {...triggerProps}>Toggle</Menu.Trigger>
    </TestMenuContents>
  );
}

function DetachedTriggerMenu(props: TestMenuProps) {
  const { triggerProps, ...rest } = props;
  const menuHandle = useRefWithInit(() => new Menu.Handle()).current;

  return (
    <React.Fragment>
      <TestMenuContents
        {...rest}
        rootProps={{ ...rest.rootProps, handle: menuHandle }}
      ></TestMenuContents>
      <Menu.Trigger handle={menuHandle} {...triggerProps}>
        Toggle
      </Menu.Trigger>
    </React.Fragment>
  );
}

type TestMenuProps = {
  rootProps?: Menu.Root.Props;
  portalProps?: Menu.Portal.Props;
  popupProps?: Menu.Popup.Props;
  triggerProps?: Menu.Trigger.Props;
  submenuProps?: Menu.SubmenuRoot.Props;
  submenuTriggerProps?: Menu.SubmenuTrigger.Props;
  children?: React.ReactNode;
};

function TestMenuContents(props: TestMenuProps) {
  const { children, rootProps, portalProps, submenuProps, submenuTriggerProps, popupProps } = props;
  return (
    <Menu.Root {...rootProps}>
      {children}
      <Menu.Portal {...portalProps}>
        <Menu.Positioner data-testid="menu-positioner">
          <Menu.Popup data-testid="menu" {...popupProps}>
            {popupProps?.children ?? (
              <React.Fragment>
                <Menu.Item data-testid="item-1">Item 1</Menu.Item>
                <Menu.Item data-testid="item-2">Item 2</Menu.Item>
                <Menu.Item data-testid="item-3" disabled>
                  Item 3
                </Menu.Item>
                <Menu.SubmenuRoot {...submenuProps}>
                  <Menu.SubmenuTrigger data-testid="submenu-trigger" {...submenuTriggerProps}>
                    Item 4
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup data-testid="submenu">
                        <Menu.Item data-testid="item-4_1">Item 4.1</Menu.Item>
                        <Menu.Item data-testid="item-4_2">Item 4.2</Menu.Item>
                        <Menu.SubmenuRoot {...submenuProps}>
                          <Menu.SubmenuTrigger
                            data-testid="nested-submenu-trigger"
                            {...submenuTriggerProps}
                          >
                            Item 4.3
                          </Menu.SubmenuTrigger>
                          <Menu.Portal>
                            <Menu.Positioner>
                              <Menu.Popup data-testid="nested-submenu">
                                <Menu.Item data-testid="item-4_3_1">Item 4.3.1</Menu.Item>
                                <Menu.Item data-testid="item-4_3_2">Item 4.3.2</Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.SubmenuRoot>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
                <Menu.Item data-testid="item-5">Item 5</Menu.Item>
              </React.Fragment>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
