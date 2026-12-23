import { expect, vi, describe, beforeEach, it, onTestFinished } from 'vitest';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Popover } from '@base-ui/react/popover';
import { Combobox } from '@base-ui/react/combobox';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { PreviewCard } from '@base-ui/react/preview-card';
import { Select } from '@base-ui/react/select';
import { Tooltip } from '@base-ui/react/tooltip';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import {
  act,
  fireEvent,
  flushMicrotasks,
  ignoreActWarnings,
  screen,
  waitFor,
} from '@mui/internal-test-utils';
import {
  createRenderer,
  enterWithMouse,
  fireTouch,
  waitSingleFrame,
  isJSDOM,
  isScrollLocked,
  popupConformanceTests,
  resetBrowserPointer,
  tapWithTouch,
  wait,
  popupDismissConformanceTests,
} from '#test-utils';
import type { PopupTestConfig } from '#test-utils';
import { OPEN_DELAY } from '../utils/constants';
import { PATIENT_CLICK_THRESHOLD } from '../../internals/constants';
import { REASONS } from '../../internals/reasons';
import type { PopupTreeRegistry } from '../../utils/popups/tree/PopupTreeRegistry';
import { usePopoverRootContext } from './PopoverRootContext';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';

describe('<Popover.Root />', () => {
  beforeEach(() => {
    globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
  });
  beforeEach(resetBrowserPointer);

  const { render, clock } = createRenderer();

  describe('closing before the popup attaches', () => {
    it.skipIf(isJSDOM)('waits for the closing animation once the popup attaches', async () => {
      globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
      onTestFinished(() => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = true;
      });
      const onOpenChangeComplete = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(true);
        useIsoLayoutEffect(() => {
          setOpen(false);
        }, []);
        return (
          <React.Fragment>
            <style>
              {`@keyframes popover-test-exit { from { opacity: 1; } to { opacity: 0; } }
                .popover-test-popup[data-ending-style] { animation: popover-test-exit 300ms; }`}
            </style>
            <Popover.Root
              open={open}
              onOpenChange={setOpen}
              onOpenChangeComplete={onOpenChangeComplete}
            >
              <Popover.Trigger>Open</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup className="popover-test-popup">Content</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </React.Fragment>
        );
      }

      await render(<App />);

      const popup = await screen.findByRole('dialog', { hidden: true });
      expect(popup).toHaveAttribute('data-ending-style');
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      expect(screen.queryByRole('dialog', { hidden: true })).toBe(null);
    });

    it('unmounts the popup when a layout effect closes it on mount', async () => {
      const onOpenChangeComplete = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(true);
        useIsoLayoutEffect(() => {
          setOpen(false);
        }, []);
        return (
          <Popover.Root
            open={open}
            onOpenChange={setOpen}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      await render(<App />);

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      expect(screen.queryByRole('dialog', { hidden: true })).toBe(null);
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
          <Popover.Root
            open={open}
            onOpenChange={setOpen}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { user } = await render(<App />);
      await user.click(screen.getByTestId('trigger'));

      await waitFor(() => {
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });
      expect(screen.queryByRole('dialog', { hidden: true })).toBe(null);
    });
  });

  describe('hover intent across opens', () => {
    clock.withFakeTimers();

    function App() {
      return (
        <Popover.Root modal={false}>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Toggle
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner data-testid="positioner">
              <Popover.Popup>
                <button type="button" aria-haspopup="menu">
                  More
                </button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    function hoverOpen(trigger: HTMLElement) {
      fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
    }

    function leave(trigger: HTMLElement) {
      fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
      fireEvent.mouseLeave(trigger, { relatedTarget: document.body });
      fireEvent.mouseMove(document.body);
    }

    it('closes a later hover open on leave after a press inside an earlier one', async () => {
      await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      hoverOpen(trigger);
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).not.toBe(null);

      fireEvent.pointerDown(screen.getByRole('button', { name: 'More' }), { pointerType: 'mouse' });
      leave(trigger);
      clock.tick(100);
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).not.toBe(null);

      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
      clock.tick(100);
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).toBe(null);

      hoverOpen(trigger);
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).not.toBe(null);

      leave(trigger);
      clock.tick(100);
      await flushMicrotasks();

      expect(screen.queryByRole('dialog')).toBe(null);
    });

    describe('with multiple triggers', () => {
      function MultipleTriggersApp({
        delay = 0,
        onOpenChange,
      }: {
        delay?: number;
        onOpenChange?: Popover.Root.Props<string>['onOpenChange'];
      }) {
        return (
          <Popover.Root<string> onOpenChange={onOpenChange}>
            {({ payload }) => (
              <React.Fragment>
                <Popover.Trigger payload="A" openOnHover delay={delay} closeDelay={0}>
                  A
                </Popover.Trigger>
                <Popover.Trigger payload="B" openOnHover delay={delay} closeDelay={0}>
                  B
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup>Details for {payload}</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </React.Fragment>
            )}
          </Popover.Root>
        );
      }

      it('keeps a click-opened popup open when the pointer leaves its trigger', async () => {
        await render(<MultipleTriggersApp />);
        const triggerA = screen.getByRole('button', { name: 'A' });

        fireEvent.pointerEnter(triggerA, { pointerType: 'mouse' });
        fireEvent.click(triggerA);
        await flushMicrotasks();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for A');

        leave(triggerA);
        clock.tick(100);
        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for A');
      });

      it('closes on leave when hovering another trigger takes over a click-opened popup', async () => {
        await render(<MultipleTriggersApp />);
        const triggerA = screen.getByRole('button', { name: 'A' });
        const triggerB = screen.getByRole('button', { name: 'B' });

        fireEvent.pointerEnter(triggerA, { pointerType: 'mouse' });
        fireEvent.click(triggerA);
        await flushMicrotasks();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for A');

        leave(triggerA);
        hoverOpen(triggerB);
        await flushMicrotasks();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for B');

        leave(triggerB);
        clock.tick(100);
        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).toBe(null);
      });

      it('does not move back to a clicked trigger when its pending hover delay elapses after another trigger takes over', async () => {
        const onOpenChange = vi.fn();
        // Strict Mode cancels pending hover work when the popup mounts, which hides the stale timer.
        await render(<MultipleTriggersApp delay={300} onOpenChange={onOpenChange} />, {
          strict: false,
        });
        const triggerA = screen.getByRole('button', { name: 'A' });
        const triggerB = screen.getByRole('button', { name: 'B' });

        hoverOpen(triggerA);
        clock.tick(100);
        fireEvent.click(triggerA);
        await flushMicrotasks();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for A');

        leave(triggerA);
        hoverOpen(triggerB);
        await flushMicrotasks();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for B');
        onOpenChange.mockClear();

        // Past trigger A's original 300ms hover deadline, while the pointer is still over B.
        clock.tick(300);
        await flushMicrotasks();

        expect(onOpenChange).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for B');
      });
    });
  });

  const popupConfig: PopupTestConfig = {
    createComponent: (props) => (
      <Popover.Root {...props.root}>
        <Popover.Trigger {...props.trigger}>Open menu</Popover.Trigger>
        <Popover.Portal {...props.portal}>
          <Popover.Positioner>
            <Popover.Popup {...props.popup}>Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    ),
    render,
    triggerMouseAction: 'click',
    expectedPopupRole: 'dialog',
  };

  popupConformanceTests(popupConfig);

  popupDismissConformanceTests({
    ...popupConfig,
    outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
    ignoresElementsAddedWhileOpen: true,
  });

  // A modal popover traps focus only once a `<Popover.Close>` is rendered inside it.
  describe.each([
    { name: 'modal', closePart: true },
    { name: 'modal without a close part', closePart: false },
  ])('$name', ({ closePart }) => {
    const modalConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Popover.Root {...props.root} modal>
          <Popover.Trigger {...props.trigger}>Open menu</Popover.Trigger>
          <Popover.Portal {...props.portal}>
            <Popover.Positioner>
              <Popover.Popup {...props.popup}>
                Content
                {closePart && <Popover.Close>Close</Popover.Close>}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
      modal: true,
    };

    popupConformanceTests(modalConfig);

    popupDismissConformanceTests({
      ...modalConfig,
      outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
      // A modal popover only closes on presses that land on its backdrop.
      getOutsideTarget: () => document.querySelector('[role="presentation"]')!,
      stacksWithOtherInstances: false,
    });
  });

  describe('modal="trap-focus"', () => {
    popupDismissConformanceTests({
      ...popupConfig,
      createComponent: (props) => (
        <Popover.Root {...props.root} modal="trap-focus">
          <Popover.Trigger {...props.trigger}>Open menu</Popover.Trigger>
          <Popover.Portal {...props.portal}>
            <Popover.Positioner>
              <Popover.Popup {...props.popup}>
                Content
                <Popover.Close>Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
      // Pressing outside removes `aria-hidden` from the page right away, so it doesn't wait for a
      // click.
      outsidePressEvent: { mouse: 'sloppy', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });
  });

  describe('prop: openOnHover', () => {
    const hoverConfig: PopupTestConfig = {
      ...popupConfig,
      createComponent: (props) => (
        <Popover.Root {...props.root}>
          <Popover.Trigger openOnHover {...props.trigger}>
            Open menu
          </Popover.Trigger>
          <Popover.Portal {...props.portal}>
            <Popover.Positioner>
              <Popover.Popup {...props.popup}>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      ),
      triggerMouseAction: 'hover',
    };

    popupConformanceTests(hoverConfig);

    popupDismissConformanceTests({
      ...hoverConfig,
      outsidePressEvent: { mouse: 'intentional', touch: 'sloppy' },
      ignoresElementsAddedWhileOpen: true,
    });
  });

  describe('focus after an outside press', () => {
    it.each([
      { name: 'returns focus to the trigger', supported: true },
      { name: 'leaves focus where the press put it', supported: false },
    ])(
      '$name when the browser supports focus({ preventScroll }): $supported',
      async ({ supported }) => {
        const originalFocus = HTMLElement.prototype.focus;
        // Support is detected by whether `focus()` reads the `preventScroll` option.
        const focus = vi
          .spyOn(HTMLElement.prototype, 'focus')
          .mockImplementation(function mockFocus(this: HTMLElement, options?: FocusOptions) {
            if (supported) {
              return originalFocus.call(this, { preventScroll: options?.preventScroll });
            }
            return originalFocus.call(this);
          });
        onTestFinished(() => focus.mockRestore());

        const { user } = await render(
          <div>
            <Popover.Root>
              <Popover.Trigger>Open</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="popup">Content</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            {/* Not focusable, so the press itself moves focus to the body. */}
            <div data-testid="outside">Outside</div>
          </div>,
        );
        const trigger = screen.getByRole('button', { name: 'Open' });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.getByTestId('popup')).toContainElement(
            document.activeElement as HTMLElement,
          );
        });

        await user.click(screen.getByTestId('outside'));
        await waitFor(() => {
          expect(screen.queryByTestId('popup')).toBe(null);
        });
        await flushMicrotasks();

        expect(document.activeElement === trigger).toBe(supported);
      },
    );
  });

  describe('non-modal presses and focus', () => {
    function TestPopover(props: Popover.Root.Props) {
      return (
        <Popover.Root {...props}>
          <Popover.Trigger data-testid="trigger">Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup">
                <button data-testid="inside">Inside</button>
                <Popover.Close>Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    it.each([
      { closesWith: 'Escape', press: '[Escape]' },
      { closesWith: 'its close button', press: '[Enter]' },
    ])(
      'returns focus to the trigger when $closesWith closes it after a canceled focus out',
      async ({ press }) => {
        const onFocusOut = vi.fn();
        const { user } = await render(
          <TestPopover
            onOpenChange={(open, eventDetails) => {
              if (eventDetails.reason === REASONS.focusOut) {
                onFocusOut();
                eventDetails.cancel();
              }
            }}
          />,
        );
        const trigger = screen.getByTestId('trigger');
        await user.click(trigger);
        await waitFor(() => {
          expect(screen.getByTestId('inside')).toHaveFocus();
        });
        const close = screen.getByText('Close');
        await act(async () => close.focus());
        await user.tab();
        expect(onFocusOut).toHaveBeenCalledTimes(1);
        await act(async () => close.focus());

        await user.keyboard(press);

        await waitFor(() => {
          expect(trigger).toHaveFocus();
        });
        expect(screen.queryByTestId('popup')).toBe(null);
      },
    );

    it('closes on an outside press that also closes a select nested in it', async () => {
      const { user } = await render(
        <Popover.Root defaultOpen>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup">
                <Select.Root>
                  <Select.Trigger data-testid="select">Select</Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner data-testid="select-positioner">
                      <Select.Popup />
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByTestId('select');
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
      await user.click(trigger);
      await waitFor(() => {
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
      });
      const positioner = screen.getByTestId('select-positioner');
      const backdrop = positioner.parentElement!.querySelector(
        '[role="presentation"]:not([data-testid])',
      )!;

      // The backdrop is gone by the time the press ends on the page.
      await user.pointer({ keys: '[MouseLeft>]', target: backdrop });
      expect(backdrop).not.toBeInTheDocument();
      expect(screen.getByTestId('popup')).toBeVisible();
      await user.pointer({ keys: '[/MouseLeft]', target: document.body });
      fireEvent.click(document.body, { detail: 1 });

      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
    });

    it('stays closed when the pointer moves on its trigger after Escape', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={100} data-testid="trigger" />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup" />
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByTestId('trigger');
      const popupAfterDelay = async () => {
        await act(async () => vi.advanceTimersByTime(200));
        return screen.queryByTestId('popup');
      };
      enterWithMouse(trigger);
      expect(await popupAfterDelay()).not.toBe(null);
      fireEvent.keyDown(document.body, { key: 'Escape' });
      await flushMicrotasks();
      expect(screen.queryByTestId('popup')).toBe(null);

      fireEvent.mouseMove(trigger, { movementX: 10, movementY: 10 });

      expect(await popupAfterDelay()).toBe(null);
    });

    it('exposes a trigger that becomes the active one while focus is trapped', async () => {
      const { user } = await render(
        <Popover.Root modal="trap-focus">
          <Popover.Trigger>First</Popover.Trigger>
          <Popover.Trigger>Second</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>
                <Popover.Close>Close</Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const [first, second] = [screen.getByText('First'), screen.getByText('Second')];
      await user.click(first);
      await waitFor(() => {
        expect(second).toBeInaccessible();
      });

      await user.click(second);

      await waitFor(() => {
        expect(second).not.toBeInaccessible();
      });
      expect(first).toBeInaccessible();
    });
  });

  describe('dismissal across open sessions', () => {
    it.each([
      { name: 'controlled updates', controlled: true, batched: false },
      { name: 'separate handle actions', controlled: false, batched: false },
      { name: 'batched handle actions', controlled: false, batched: true },
    ])(
      'ignores a mouse press from before a close and reopen through $name',
      async ({ controlled, batched }) => {
        const handle = Popover.createHandle();
        const onOpenChange = vi.fn();
        let setControlledOpen = (_open: boolean) => {};

        function Test() {
          const [open, setOpen] = React.useState(true);
          setControlledOpen = setOpen;
          return (
            <React.Fragment>
              <Popover.Trigger handle={handle} id="trigger">
                Open
              </Popover.Trigger>
              <Popover.Root
                handle={handle}
                open={controlled ? open : undefined}
                defaultOpen={!controlled}
                onOpenChange={(nextOpen, details) => {
                  onOpenChange(nextOpen, details);
                  setOpen(nextOpen);
                }}
              >
                <Popover.Portal keepMounted>
                  <Popover.Positioner>
                    <Popover.Popup initialFocus={false} data-testid="popup">
                      Content
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </React.Fragment>
          );
        }

        await render(<Test />);
        expect(screen.getByTestId('popup')).toBeVisible();
        fireEvent.pointerDown(document.body, { pointerType: 'mouse', button: 0 });
        fireEvent.mouseDown(document.body);
        expect(onOpenChange).not.toHaveBeenCalled();

        if (batched) {
          await act(async () => {
            handle.close();
            handle.open('trigger');
          });
        } else {
          await act(async () => (controlled ? setControlledOpen(false) : handle.close()));
          await act(async () => (controlled ? setControlledOpen(true) : handle.open('trigger')));
        }
        expect(screen.getByTestId('popup')).toBeVisible();
        onOpenChange.mockClear();

        fireEvent.mouseUp(document.body);
        fireEvent.click(document.body, { detail: 1 });
        await flushMicrotasks();
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(screen.getByTestId('popup')).toBeVisible();

        fireEvent.pointerDown(document.body, { pointerType: 'mouse', button: 0 });
        fireEvent.mouseDown(document.body);
        fireEvent.mouseUp(document.body);
        fireEvent.click(document.body, { detail: 1 });

        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
          false,
          expect.objectContaining({ reason: REASONS.outsidePress }),
        );
      },
    );

    it('keeps a mouse press across an open call while already open', async () => {
      const handle = Popover.createHandle();
      const onOpenChange = vi.fn();

      await render(
        <React.Fragment>
          <Popover.Trigger handle={handle} id="trigger">
            Open
          </Popover.Trigger>
          <Popover.Root handle={handle} defaultOpen onOpenChange={onOpenChange}>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup initialFocus={false} data-testid="popup">
                  Content
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </React.Fragment>,
      );
      expect(screen.getByTestId('popup')).toBeVisible();
      fireEvent.pointerDown(document.body, { pointerType: 'mouse', button: 0 });
      fireEvent.mouseDown(document.body);

      // As hovering another trigger of an open popup does, this doesn't start a new session.
      await act(async () => handle.open('trigger'));
      expect(screen.getByTestId('popup')).toBeVisible();
      onOpenChange.mockClear();

      fireEvent.mouseUp(document.body);
      fireEvent.click(document.body, { detail: 1 });

      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
        false,
        expect.objectContaining({ reason: REASONS.outsidePress }),
      );
    });
  });

  describe.for([
    { name: 'contained triggers', Component: ContainedTriggerPopover },
    { name: 'detached triggers', Component: DetachedTriggerPopover },
    { name: 'multiple detached triggers', Component: MultipleDetachedTriggersPopover },
  ])('when using $name', ({ name, Component: TestPopover }) => {
    it('should render the children', async () => {
      await render(<TestPopover />);

      expect(screen.getByText('Toggle')).not.toBe(null);
    });

    describe('uncontrolled open', () => {
      it('should close when the anchor is clicked twice', async () => {
        await render(<TestPopover />);

        const anchor = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.click(anchor);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);

        fireEvent.click(anchor);

        expect(screen.queryByText('Content')).toBe(null);
      });

      it('rewires dismiss interactions after closing and reopening', async () => {
        const { user } = await render(
          <TestPopover
            rootProps={{ modal: false }}
            popupProps={{ children: <Popover.Close>Close</Popover.Close> }}
          />,
        );

        const trigger = screen.getByTestId('trigger');

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await user.keyboard('{Escape}');
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        fireEvent.click(document.body);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });
    });

    describe('controlled open', () => {
      it('should call onChange when the open state changes', async () => {
        const handleChange = vi.fn();

        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <TestPopover
              rootProps={{
                open,
                onOpenChange: (nextOpen) => {
                  handleChange(open);
                  setOpen(nextOpen);
                },
              }}
            />
          );
        }

        await render(<App />);

        expect(screen.queryByText('Content')).toBe(null);

        const anchor = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.click(anchor);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);

        fireEvent.click(anchor);

        expect(screen.queryByText('Content')).toBe(null);
        expect(handleChange.mock.calls.length).toBe(2);
        expect(handleChange.mock.calls[0][0]).toBe(false);
        expect(handleChange.mock.calls[1][0]).toBe(true);
      });

      it('unmounts on a normal close after preventUnmountOnClose and external reopen', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);
          const preventNextUnmountRef = React.useRef(true);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setOpen(true)}>
                Open externally
              </button>
              <TestPopover
                rootProps={{
                  open,
                  onOpenChange(nextOpen, details) {
                    if (!nextOpen && preventNextUnmountRef.current) {
                      preventNextUnmountRef.current = false;
                      details.preventUnmountOnClose();
                    }

                    setOpen(nextOpen);
                  },
                }}
              />
            </React.Fragment>
          );
        }

        const { user } = await render(<App />);
        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).toHaveAttribute('data-popup-open');
        });
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).not.toHaveAttribute('data-popup-open');
        });
        expect(screen.queryByText('Content')).not.toBe(null);

        await user.click(screen.getByRole('button', { name: 'Open externally' }));
        await waitFor(() => {
          expect(trigger).toHaveAttribute('data-popup-open');
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByText('Content')).toBe(null);
        });
      });

      it('does not close after hovering out of a popup opened externally', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <React.Fragment>
              <button type="button" onClick={() => setOpen(true)}>
                Show
              </button>
              <TestPopover
                rootProps={{ open, onOpenChange: setOpen }}
                triggerProps={{ openOnHover: true, delay: 0 }}
              />
            </React.Fragment>
          );
        }

        const { user } = await render(<App />);

        await user.click(screen.getByRole('button', { name: 'Show' }));

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const positioner = screen.getByTestId('positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        expect(screen.queryByRole('dialog')).not.toBe(null);
      });

      it('closes after hovering out of a popup opened by its trigger', async () => {
        function App() {
          const [open, setOpen] = React.useState(false);

          return (
            <TestPopover
              rootProps={{ open, onOpenChange: setOpen }}
              triggerProps={{ openOnHover: true, delay: 0 }}
            />
          );
        }

        await render(<App />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.mouseEnter(trigger);
        fireEvent.mouseMove(trigger);

        expect(screen.queryByRole('dialog')).not.toBe(null);

        const positioner = screen.getByTestId('positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        expect(screen.queryByRole('dialog')).toBe(null);
      });

      it('cleans up the safe polygon handler after a hover-opened popup becomes click-sticky', async () => {
        const addEventListenerSpy = vi.spyOn(document, 'addEventListener');
        const removeEventListenerSpy = vi.spyOn(document, 'removeEventListener');

        try {
          await render(
            <TestPopover
              rootProps={{ modal: false }}
              triggerProps={{ openOnHover: true, delay: 0, closeDelay: 0 }}
            />,
          );

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger);

          expect(screen.queryByRole('dialog')).not.toBe(null);

          const positioner = screen.getByTestId('positioner');

          fireEvent.mouseLeave(trigger, { relatedTarget: positioner });
          fireEvent.mouseEnter(positioner);

          let documentMouseMoveHandler: EventListenerOrEventListenerObject | undefined;
          for (let i = addEventListenerSpy.mock.calls.length - 1; i >= 0; i -= 1) {
            const [eventName, listener] = addEventListenerSpy.mock.calls[i];
            if (eventName === 'mousemove') {
              documentMouseMoveHandler = listener;
              break;
            }
          }

          expect(documentMouseMoveHandler).toEqual(expect.any(Function));

          fireEvent.click(trigger);
          await flushMicrotasks();

          fireEvent.mouseLeave(positioner);

          expect(screen.queryByRole('dialog')).not.toBe(null);
          expect(removeEventListenerSpy).toHaveBeenCalledWith(
            'mousemove',
            documentMouseMoveHandler,
          );
        } finally {
          addEventListenerSpy.mockRestore();
          removeEventListenerSpy.mockRestore();
        }
      });
    });

    describe('nested menu interactions', () => {
      it('keeps the popover open when a nested menu opens via Enter using a shared container', async () => {
        function Test() {
          const [dialogNode, setDialogNode] = React.useState<HTMLDialogElement | null>(null);
          const handleDialogRef = React.useCallback((node: HTMLDialogElement | null) => {
            if (node) {
              setDialogNode(node);
            }
          }, []);

          return (
            <dialog open ref={handleDialogRef}>
              <TestPopover
                portalProps={{ container: dialogNode ?? undefined }}
                popupProps={{
                  children: (
                    <Menu.Root>
                      <Menu.Trigger>Open nested</Menu.Trigger>
                      <Menu.Portal container={dialogNode ?? undefined}>
                        <Menu.Positioner>
                          <Menu.Popup data-testid="menu-popup">Nested Menu</Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.Root>
                  ),
                }}
              />
            </dialog>
          );
        }

        const { user } = await render(<Test />);

        const popoverTrigger = screen.getByRole('button', { name: 'Toggle' });

        await act(async () => {
          popoverTrigger.focus();
        });

        await user.keyboard('{Enter}');
        await screen.findByTestId('popover-popup');

        const nestedTrigger = await screen.findByRole('button', { name: 'Open nested' });

        await act(async () => {
          nestedTrigger.focus();
        });

        await user.keyboard('{Enter}');
        await screen.findByTestId('menu-popup');

        expect(screen.getByTestId('popover-popup')).not.toBe(null);
      });

      it('keeps the popover open when a nested menu opens via pointer using a shared container', async () => {
        function Test() {
          const [dialogNode, setDialogNode] = React.useState<HTMLDialogElement | null>(null);
          const handleDialogRef = React.useCallback((node: HTMLDialogElement | null) => {
            if (node) {
              setDialogNode(node);
            }
          }, []);

          return (
            <dialog open ref={handleDialogRef}>
              <TestPopover
                portalProps={{ container: dialogNode ?? undefined }}
                popupProps={{
                  children: (
                    <Menu.Root>
                      <Menu.Trigger>Open nested</Menu.Trigger>
                      <Menu.Portal container={dialogNode ?? undefined}>
                        <Menu.Positioner>
                          <Menu.Popup data-testid="menu-popup">
                            <Menu.Item closeOnClick={false}>Item</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.Root>
                  ),
                }}
              />
            </dialog>
          );
        }

        const { user } = await render(<Test />);
        async function click(element: HTMLElement) {
          if (isJSDOM) {
            await user.click(element);
          } else {
            const { userEvent: browserUser } = await import('vitest/browser');
            await act(() => browserUser.click(element));
            // The popup schedules its opening frame when the click commits.
            await act(waitSingleFrame);
          }
        }

        const popoverTrigger = screen.getByRole('button', { name: 'Toggle' });
        await click(popoverTrigger);
        await screen.findByTestId('popover-popup');

        const nestedTrigger = await screen.findByRole('button', { name: 'Open nested' });
        await click(nestedTrigger);
        await screen.findByTestId('menu-popup');

        const item = await screen.findByText('Item');
        await click(item);

        await waitFor(() => {
          expect(screen.getByTestId('popover-popup')).not.toBe(null);
        });
      });

      it.each([
        { name: 'Escape', closeKey: '{Escape}' },
        { name: 'choosing an item', closeKey: '{Enter}' },
      ])(
        'keeps the popover content tabbable after closing a nested menu with $name using a shared container',
        async ({ closeKey }) => {
          function Test() {
            const [dialogNode, setDialogNode] = React.useState<HTMLDialogElement | null>(null);
            const handleDialogRef = React.useCallback((node: HTMLDialogElement | null) => {
              if (node) {
                setDialogNode(node);
              }
            }, []);

            return (
              <dialog open ref={handleDialogRef}>
                <button>Before</button>
                <TestPopover
                  portalProps={{ container: dialogNode ?? undefined }}
                  afterTrigger={<button data-testid="focus-target">Save</button>}
                  popupProps={{
                    children: (
                      <Menu.Root>
                        <Menu.Trigger>Open nested</Menu.Trigger>
                        <Menu.Portal container={dialogNode ?? undefined}>
                          <Menu.Positioner>
                            <Menu.Popup data-testid="menu-popup">
                              <Menu.Item data-testid="menu-item">Item</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.Root>
                    ),
                  }}
                />
                <button>After</button>
              </dialog>
            );
          }

          const { user } = await render(<Test />);

          await act(async () => {
            screen.getByRole('button', { name: 'Toggle' }).focus();
          });
          await user.keyboard('{Enter}');
          await screen.findByTestId('popover-popup');

          const nestedTrigger = await screen.findByRole('button', { name: 'Open nested' });
          await act(async () => {
            nestedTrigger.focus();
          });
          await user.keyboard('{Enter}');

          const item = await screen.findByTestId('menu-item');
          await waitFor(() => {
            expect(item).toHaveFocus();
          });

          await user.keyboard(closeKey);

          await waitFor(() => {
            expect(screen.queryByTestId('menu-popup')).toBe(null);
          });
          await waitFor(() => {
            expect(nestedTrigger).toHaveFocus();
          });
          expect(nestedTrigger).not.toHaveAttribute('tabindex', '-1');

          await user.tab();

          expect(screen.getByTestId('focus-target')).toHaveFocus();
        },
      );
    });

    describe('prop: defaultOpen', () => {
      it('remains uncontrolled, so a trigger click closes it', async () => {
        const { user } = await render(<TestPopover rootProps={{ defaultOpen: true }} />);

        expect(screen.getByText('Content')).not.toBe(null);

        await user.click(screen.getByTestId('trigger'));

        await waitFor(() => {
          expect(screen.queryByText('Content')).toBe(null);
        });
      });

      it('does not close after hovering out of a popup opened without trigger hover', async () => {
        await render(
          <TestPopover rootProps={{ defaultOpen: true }} triggerProps={{ openOnHover: true }} />,
        );

        expect(screen.getByText('Content')).not.toBe(null);

        const positioner = screen.getByTestId('positioner');

        fireEvent.mouseEnter(positioner);
        fireEvent.mouseLeave(positioner);

        expect(screen.getByText('Content')).not.toBe(null);
      });
    });

    describe('prop: delay', () => {
      clock.withFakeTimers();

      it('should open after delay with rest type by default', async () => {
        await render(<TestPopover triggerProps={{ openOnHover: true, delay: 100 }} />);

        const anchor = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.mouseEnter(anchor);
        fireEvent.mouseMove(anchor);

        await flushMicrotasks();

        expect(screen.queryByText('Content')).toBe(null);

        clock.tick(100);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);
      });
    });

    describe('prop: closeDelay', () => {
      clock.withFakeTimers();

      it('should close after delay', async () => {
        await render(<TestPopover triggerProps={{ openOnHover: true, closeDelay: 100 }} />);

        const anchor = screen.getByRole('button', { name: 'Toggle' });

        fireEvent.mouseEnter(anchor);
        fireEvent.mouseMove(anchor);

        clock.tick(OPEN_DELAY);

        await flushMicrotasks();

        expect(screen.getByText('Content')).not.toBe(null);

        fireEvent.mouseLeave(anchor);

        clock.tick(50);

        expect(screen.getByText('Content')).not.toBe(null);

        clock.tick(50);

        expect(screen.queryByText('Content')).toBe(null);
      });
    });

    it.skipIf(isJSDOM)(
      'calls onOpenChangeComplete once a popup that is replaced while it opens has animated',
      async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        const runningAnimations: number[] = [];
        const getPopupAnimations = () => screen.getByTestId('popup').getAnimations();

        function App(props: { popupKey: string }) {
          return (
            <Popover.Root
              defaultOpen
              onOpenChangeComplete={() => runningAnimations.push(getPopupAnimations().length)}
            >
              <style>
                {`@keyframes popover-enter { from { opacity: 0; } }
                  .popover-enter { animation: popover-enter 300ms; }`}
              </style>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup
                    key={props.popupKey}
                    className="popover-enter"
                    data-testid="popup"
                  />
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          );
        }

        const { setProps } = await render(<App popupKey="a" />);
        await waitFor(() => {
          expect(Number(getPopupAnimations()[0]?.currentTime)).toBeGreaterThan(50);
        });
        const popup = screen.getByTestId('popup');
        await setProps({ popupKey: 'b' });
        expect(screen.getByTestId('popup')).not.toBe(popup);
        expect(runningAnimations).toEqual([]);

        await waitFor(() => {
          expect(runningAnimations).toEqual([0]);
        });
      },
    );

    describe('hover close transitions', () => {
      it.skipIf(isJSDOM)(
        'reopens immediately when re-hovering the trigger during a hover close transition',
        async () => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

          // Long enough that a slow run can't finish the close before the re-enter.
          const closeTransitionMs = 10_000;
          const style = `
            @keyframes popover-reopen-during-close {
              from {
                opacity: 1;
              }
              to {
                opacity: 0.01;
              }
            }

            .animation-test-indicator[data-ending-style] {
              animation: popover-reopen-during-close ${closeTransitionMs}ms linear forwards;
            }
          `;

          const { user } = await render(
            <React.Fragment>
              {/* eslint-disable-next-line react/no-danger */}
              <style dangerouslySetInnerHTML={{ __html: style }} />
              <TestPopover
                portalProps={{ keepMounted: true }}
                // Popover.Trigger uses `delay` as `restMs`, so this remains a
                // rest-only hover reopen case with no fallback open delay.
                triggerProps={{ openOnHover: true, delay: 1 }}
                popupProps={{ className: 'animation-test-indicator' }}
              />
            </React.Fragment>,
          );

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          await user.hover(trigger);
          await waitFor(() => {
            expect(screen.getByTestId('popover-popup')).toHaveAttribute('data-open');
          });

          await user.unhover(trigger);
          await waitFor(() => {
            expect(screen.getByTestId('popover-popup')).toHaveAttribute('data-ending-style');
          });

          // Re-enter without a follow-up mousemove so this only passes if the
          // close-transition fast path runs from `onMouseEnter`.
          fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
          fireEvent.mouseEnter(trigger);

          await waitFor(() => {
            expect(screen.getByTestId('popover-popup')).toHaveAttribute('data-open');
          });
          expect(screen.getByTestId('popover-popup')).not.toHaveAttribute('data-closed');
        },
      );
    });

    describe('BaseUIChangeEventDetails', () => {
      it('onOpenChange cancel() prevents closing from a close press without changing the trigger', async () => {
        let closePressTriggerId: string | undefined;

        await render(
          <TestPopover
            triggerProps={{ id: 'trigger-1' }}
            rootProps={{
              onOpenChange: (nextOpen, eventDetails) => {
                if (!nextOpen && eventDetails.reason === REASONS.closePress) {
                  closePressTriggerId = eventDetails.trigger?.id;
                  eventDetails.cancel();
                }
              },
            }}
            popupProps={{
              children: (
                <Popover.Close data-testid="close" id="close-button">
                  Close
                </Popover.Close>
              ),
            }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        fireEvent.click(trigger);
        await flushMicrotasks();

        fireEvent.click(screen.getByTestId('close'));

        expect(closePressTriggerId).toBe('trigger-1');
        expect(screen.queryByTestId('close')).not.toBe(null);
      });

      it('unmounts on a later normal close after a preventUnmountOnClose cycle and reopen', async () => {
        let preventNextUnmount = true;
        const { user } = await render(
          <TestPopover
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
          expect(trigger).toHaveAttribute('data-popup-open');
        });
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).not.toHaveAttribute('data-popup-open');
        });
        expect(screen.queryByText('Content')).not.toBe(null);

        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).toHaveAttribute('data-popup-open');
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByText('Content')).toBe(null);
        });
      });
    });

    describe('focus management', () => {
      it('focuses the trigger after the popover is closed but not unmounted', async () => {
        const { user } = await render(
          <div>
            <input type="text" />
            <TestPopover
              portalProps={{ keepMounted: true }}
              popupProps={{ children: <Popover.Close>Close</Popover.Close> }}
            />
            <input type="text" />
          </div>,
        );

        const toggle = screen.getByRole('button', { name: 'Toggle' });

        await user.click(toggle);
        await flushMicrotasks();

        const close = screen.getByRole('button', { name: 'Close' });

        await user.click(close);

        await waitFor(
          () => {
            expect(toggle).toHaveFocus();
          },
          { timeout: 1500 },
        );
      });

      it('restores temporarily disabled focus before focusing a reopened keepMounted popover', async () => {
        const { user } = await render(
          <div>
            <input />
            <TestPopover
              portalProps={{ keepMounted: true }}
              popupProps={{ children: <button data-testid="inside">Inside</button> }}
              afterTrigger={<input data-testid="after" />}
            />
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);

        const inside = await screen.findByTestId('inside');
        await waitFor(() => {
          expect(inside).toHaveFocus();
        });

        await user.tab();

        expect(screen.getByTestId('after')).toHaveFocus();
        await waitFor(() => {
          expect(screen.getByTestId('popover-popup')).not.toHaveAttribute('data-open');
        });

        await user.click(trigger);

        await waitFor(() => {
          expect(inside).toHaveFocus();
        });
      });

      it('does not move focus to the popover when opened with hover', async () => {
        const { user } = await render(
          <TestPopover
            triggerProps={{ openOnHover: true, delay: 0 }}
            popupProps={{ children: <Popover.Close>Close</Popover.Close> }}
          />,
        );

        const toggle = screen.getByRole('button', { name: 'Toggle' });

        act(() => toggle.focus());

        await user.hover(toggle);
        await flushMicrotasks();

        const close = screen.getByRole('button', { name: 'Close' });

        expect(close).not.toBe(null);
        expect(close).not.toHaveFocus();
      });

      it('does not change focus when opened with hover and closed', async () => {
        const style = `
        .popup {
          width: 100px;
          height: 100px;
          background-color: red;
          opacity: 1;
          transition: opacity 1ms;
        }

        .popup[data-ending-style] {
          opacity: 0;
        }
      `;

        const { user } = await render(
          <div>
            {/* eslint-disable-next-line react/no-danger */}
            <style dangerouslySetInnerHTML={{ __html: style }} />
            <input type="text" data-testid="first-input" />
            <TestPopover
              triggerProps={{ openOnHover: true, delay: 0, closeDelay: 0 }}
              popupProps={{ className: 'popup', children: null }}
            />
            <input type="text" data-testid="last-input" />
          </div>,
        );

        const toggle = screen.getByRole('button', { name: 'Toggle' });
        const firstInput = screen.getByTestId('first-input');
        const lastInput = screen.getByTestId('last-input');

        await act(async () => lastInput.focus());

        await user.hover(toggle);
        await flushMicrotasks();

        await user.hover(firstInput);
        await flushMicrotasks();

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });

        expect(lastInput).toHaveFocus();
      });

      describe('with the popup following immediately the only trigger', () => {
        it('moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup', async () => {
          const { user } = await render(
            <div>
              <input />
              <TestPopover
                rootProps={{ defaultOpen: true }}
                popupProps={{ children: <input data-testid="input-inside" /> }}
                afterTrigger={<input data-testid="focus-target" />}
              />
              <input />
            </div>,
          );

          const inputInside = screen.getByTestId('input-inside');
          await act(async () => inputInside.focus());

          await user.tab();

          expect(screen.getByTestId('focus-target')).toHaveFocus();

          await waitFor(() => {
            expect(screen.queryByTestId('popover-popup')).toBe(null);
          });
        });

        it('closes a nested combobox popup when tabbing out of the popover', async () => {
          const { user } = await render(
            <div>
              <TestPopover
                rootProps={{ defaultOpen: true }}
                portalProps={{ keepMounted: true }}
                popupProps={{
                  children: (
                    <Combobox.Root items={['a', 'b']}>
                      <Combobox.Input data-testid="combobox-input" />
                      <Combobox.Portal>
                        <Combobox.Positioner>
                          <Combobox.Popup>
                            <Combobox.List>
                              <Combobox.Item value="a">a</Combobox.Item>
                              <Combobox.Item value="b">b</Combobox.Item>
                            </Combobox.List>
                          </Combobox.Popup>
                        </Combobox.Positioner>
                      </Combobox.Portal>
                    </Combobox.Root>
                  ),
                }}
                afterTrigger={<input data-testid="focus-target" />}
              />
            </div>,
          );

          const comboboxInput = screen.getByTestId('combobox-input');
          await waitFor(() => {
            expect(comboboxInput).toHaveFocus();
          });

          await user.click(comboboxInput);
          await flushMicrotasks();

          expect(screen.getByRole('listbox')).toBeVisible();

          await user.tab();

          expect(screen.getByTestId('focus-target')).toHaveFocus();

          await waitFor(() => {
            expect(screen.getByTestId('popover-popup')).toHaveAttribute('data-closed');
          });

          await waitFor(() => {
            expect(screen.queryByRole('listbox')).toBe(null);
          });
        });

        it('closes a nested combobox popup when tabbing backward to the trigger', async () => {
          const { user } = await render(
            <div>
              <TestPopover
                rootProps={{ defaultOpen: true }}
                portalProps={{ keepMounted: true }}
                popupProps={{
                  children: (
                    <Combobox.Root items={['a', 'b']}>
                      <Combobox.Input data-testid="combobox-input" />
                      <Combobox.Portal>
                        <Combobox.Positioner>
                          <Combobox.Popup>
                            <Combobox.List>
                              <Combobox.Item value="a">a</Combobox.Item>
                              <Combobox.Item value="b">b</Combobox.Item>
                            </Combobox.List>
                          </Combobox.Popup>
                        </Combobox.Positioner>
                      </Combobox.Portal>
                    </Combobox.Root>
                  ),
                }}
              />
            </div>,
          );

          const comboboxInput = screen.getByTestId('combobox-input');
          await waitFor(() => {
            expect(comboboxInput).toHaveFocus();
          });

          await user.click(comboboxInput);
          await flushMicrotasks();

          expect(screen.getByRole('listbox')).toBeVisible();

          const trigger = screen.getByTestId('trigger');
          expect(trigger).not.toHaveAttribute('aria-hidden', 'true');

          await user.tab({ shift: true });

          expect(trigger).toHaveFocus();

          await waitFor(() => {
            expect(screen.queryByRole('listbox')).toBe(null);
          });
        });

        it.skipIf(isJSDOM)(
          'moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward',
          async () => {
            const { user } = await render(
              <div>
                <input />
                <TestPopover
                  rootProps={{ defaultOpen: true }}
                  popupProps={{ children: <input data-testid="input-inside" /> }}
                />
                <input />
              </div>,
            );

            const inputInside = screen.getByTestId('input-inside');
            await act(async () => inputInside.focus());

            await wait(50);
            await user.tab({ shift: true });

            await waitFor(() => {
              expect(screen.getByRole('button', { name: 'Toggle' })).toHaveFocus();
            });

            await waitFor(() => {
              expect(screen.queryByTestId('popover-popup')).toBeVisible();
            });

            await wait(50);
            await user.keyboard('{Tab}');
            await waitFor(() => {
              expect(screen.getByTestId('input-inside')).toHaveFocus();
            });
          },
        );
      });

      describe('with focusable elements between the trigger and the popup', () => {
        it('closes and moves focus before the trigger when tabbing backward from the focused trigger', async () => {
          const { user } = await render(
            <div>
              <input data-testid="before" />
              <TestPopover
                rootProps={{ defaultOpen: true }}
                popupProps={{ children: <input data-testid="input-inside" /> }}
              />
              <input />
            </div>,
          );

          // The popup takes focus asynchronously on open; let that settle so it can't move focus
          // back off the trigger.
          await waitFor(() => {
            expect(screen.getByTestId('input-inside')).toHaveFocus();
          });

          const trigger = screen.getByTestId('trigger');
          await act(async () => trigger.focus());

          await user.tab({ shift: true });

          await waitFor(() => {
            expect(screen.getByTestId('before')).toHaveFocus();
          });

          await waitFor(() => {
            expect(screen.queryByTestId('popover-popup')).toBe(null);
          });
        });

        it('moves focus to the element following the trigger when tabbing forward from the open popup', async () => {
          const { user } = await render(
            <div>
              <input />
              <TestPopover
                rootProps={{ defaultOpen: true }}
                afterTrigger={<input data-testid="focus-target" />}
                popupProps={{ children: <input data-testid="input-inside" /> }}
              />
              <input />
            </div>,
          );

          const inputInside = screen.getByTestId('input-inside');
          await act(async () => inputInside.focus());

          await user.tab();

          await waitFor(() => {
            expect(screen.getByTestId('focus-target')).toHaveFocus();
          });

          await waitFor(() => {
            expect(screen.queryByTestId('popover-popup')).toBe(null);
          });
        });

        it.skipIf(isJSDOM)(
          'moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward',
          async () => {
            const { user } = await render(
              <div>
                <input />
                <TestPopover
                  rootProps={{ defaultOpen: true }}
                  afterTrigger={<input />}
                  popupProps={{ children: <input data-testid="input-inside" /> }}
                />
                <input />
              </div>,
            );

            await waitFor(() => {
              expect(screen.getByTestId('input-inside')).toHaveFocus();
            });

            await user.tab({ shift: true });

            await waitFor(() => {
              expect(screen.getByRole('button', { name: 'Toggle' })).toHaveFocus();
            });

            await waitFor(() => {
              expect(screen.queryByTestId('popover-popup')).toBeVisible();
            });

            await wait(50);
            await user.tab();
            await wait(50);
            await waitFor(() => {
              expect(screen.getByTestId('input-inside')).toHaveFocus();
            });
          },
        );

        it.skipIf(isJSDOM)(
          'moves focus to the element preceding the trigger when tabbing backward from the trigger while open',
          async () => {
            ignoreActWarnings();
            // Native Tab runs a microtask checkpoint between the trigger's blur and the guard's focus.
            const { userEvent: user } = await import('vitest/browser');
            globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

            await render(
              <div>
                <input data-testid="focus-target" />
                <TestPopover
                  rootProps={{ defaultOpen: true }}
                  afterTrigger={<input />}
                  popupProps={{ children: <input data-testid="input-inside" /> }}
                />
                <input />
              </div>,
            );

            await waitFor(() => {
              expect(screen.getByTestId('input-inside')).toHaveFocus();
            });

            await user.tab({ shift: true });
            await waitFor(() => {
              expect(screen.getByRole('button', { name: 'Toggle' })).toHaveFocus();
            });

            await user.tab({ shift: true });

            await waitFor(() => {
              expect(screen.getByTestId('focus-target')).toHaveFocus();
            });
            await waitFor(() => {
              expect(screen.queryByTestId('popover-popup')).toBe(null);
            });
          },
        );
      });

      describe('with the popup preceding immediately the only trigger', () => {
        it('moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup', async () => {
          const { user } = await render(
            <div>
              <input />
              <TestPopover
                rootProps={{ defaultOpen: true }}
                triggerPlacement="after-content"
                popupProps={{ children: <input data-testid="input-inside" /> }}
                afterTrigger={<input data-testid="focus-target" />}
              />
              <input />
            </div>,
          );

          const inputInside = screen.getByTestId('input-inside');
          await act(async () => inputInside.focus());

          await user.tab();

          expect(screen.getByTestId('focus-target')).toHaveFocus();

          await waitFor(() => {
            expect(screen.queryByTestId('popover-popup')).toBe(null);
          });
        });

        it.skipIf(isJSDOM)(
          'moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward',
          async () => {
            const { user } = await render(
              <div>
                <input />
                <TestPopover
                  rootProps={{ defaultOpen: true }}
                  triggerPlacement="after-content"
                  popupProps={{ children: <input data-testid="input-inside" /> }}
                />
                <input />
              </div>,
            );

            const inputInside = screen.getByTestId('input-inside');
            await act(async () => inputInside.focus());

            await wait(50);
            await user.tab({ shift: true });

            await waitFor(() => {
              expect(screen.getByRole('button', { name: 'Toggle' })).toHaveFocus();
            });

            await waitFor(() => {
              expect(screen.queryByTestId('popover-popup')).toBeVisible();
            });

            await wait(50);
            await user.keyboard('{Tab}');

            await waitFor(() => {
              expect(screen.getByTestId('input-inside')).toHaveFocus();
            });
          },
        );
      });
    });

    describe('outside press event with backdrops', () => {
      it('uses intentional outside press with user backdrop (mouse): closes on click, not on mousedown', async () => {
        const handleOpenChange = vi.fn();

        await render(
          <TestPopover
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange }}
            portalProps={{ children: <Popover.Backdrop data-testid="backdrop" /> }}
          />,
        );

        const backdrop = screen.getByTestId('backdrop');

        fireEvent.mouseDown(backdrop);
        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(handleOpenChange.mock.calls.length).toBe(0);

        fireEvent.click(backdrop);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(handleOpenChange.mock.calls.length).toBe(1);
      });

      it('uses intentional outside press with internal backdrop (modal=true): closes on click, not on mousedown', async () => {
        const handleOpenChange = vi.fn();

        await render(
          <TestPopover
            rootProps={{ defaultOpen: true, onOpenChange: handleOpenChange, modal: true }}
          />,
        );

        const internalBackdrop = document.querySelector('[role="presentation"]') as HTMLElement;

        fireEvent.mouseDown(internalBackdrop);
        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(handleOpenChange.mock.calls.length).toBe(0);

        fireEvent.click(internalBackdrop);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(handleOpenChange.mock.calls.length).toBe(1);
      });
    });

    describe('non-modal focus transitions', () => {
      it('closes as soon as focus leaves the popup on pointer down outside', async () => {
        function TestCase() {
          return (
            <React.Fragment>
              <TestPopover
                rootProps={{ defaultOpen: true }}
                popupProps={{ children: <button data-testid="inside">Inside</button> }}
              />
              <button data-testid="outside">Outside</button>
            </React.Fragment>
          );
        }

        await render(<TestCase />);

        const inside = screen.getByTestId('inside');
        await act(async () => {
          inside.focus();
        });

        const outside = screen.getByTestId('outside');

        fireEvent.pointerDown(outside);
        await act(async () => {
          outside.focus();
        });
        fireEvent.focusOut(inside, { relatedTarget: outside });

        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).toBe(null);
      });

      it('closes as soon as focus leaves the popup on pointer down outside after a nested trigger was pressed', async () => {
        await render(
          <React.Fragment>
            <TestPopover
              rootProps={{ defaultOpen: true }}
              popupProps={{
                children: (
                  <Popover.Root>
                    <Popover.Trigger data-testid="nested-trigger">Nested</Popover.Trigger>
                  </Popover.Root>
                ),
              }}
            />
            <button data-testid="outside">Outside</button>
          </React.Fragment>,
        );

        const nestedTrigger = screen.getByTestId('nested-trigger');
        await act(async () => {
          nestedTrigger.focus();
        });
        // Pressing a trigger holds off closing on focus out only until the next task.
        fireEvent.pointerDown(nestedTrigger);
        await act(() => wait(0));

        const outside = screen.getByTestId('outside');
        fireEvent.pointerDown(outside);
        await act(async () => {
          outside.focus();
        });
        fireEvent.focusOut(nestedTrigger, { relatedTarget: outside });

        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).toBe(null);
        expect(outside).toHaveFocus();
      });

      it.skipIf(isJSDOM)(
        'moves focus to the next element when tabbing out of a nested menu inside the popover',
        async () => {
          const { user } = await render(
            <div>
              <TestPopover
                rootProps={{ defaultOpen: true }}
                portalProps={{ keepMounted: true }}
                popupProps={{
                  children: (
                    <React.Fragment>
                      <button type="button" data-testid="before">
                        Before
                      </button>
                      <Menu.Root>
                        <Menu.Trigger>Menu</Menu.Trigger>
                        <Menu.Portal>
                          <Menu.Positioner>
                            <Menu.Popup>
                              <Menu.Item>Item</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.Root>
                      <button type="button" data-testid="after">
                        After
                      </button>
                    </React.Fragment>
                  ),
                }}
              />
            </div>,
          );

          await user.click(screen.getByRole('button', { name: 'Menu' }));

          const menu = await screen.findByRole('menu');
          await waitFor(() => {
            expect(menu).toHaveFocus();
          });

          await user.tab();

          expect(screen.getByTestId('after')).toHaveFocus();
          expect(screen.queryByRole('menu')).toBe(null);
          expect(screen.getByTestId('popover-popup')).toBeVisible();
        },
      );

      describe.skipIf(isJSDOM)('during the exit animation', () => {
        beforeEach(() => {
          globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        });

        it('moves focus to the element following the trigger when tabbing forward from the trigger', async () => {
          const style = `
            .popup {
              transition: opacity 500ms;
            }

            .popup[data-ending-style] {
              opacity: 0;
            }
          `;

          const { user } = await render(
            <div>
              {/* eslint-disable-next-line react/no-danger */}
              <style dangerouslySetInnerHTML={{ __html: style }} />
              <TestPopover
                afterTrigger={<input data-testid="focus-target" />}
                popupProps={{ className: 'popup', children: <input data-testid="input-inside" /> }}
              />
            </div>,
          );

          const trigger = screen.getByTestId('trigger');
          await user.click(trigger);
          await screen.findByTestId('popover-popup');
          await user.click(trigger);

          expect(screen.getByTestId('popover-popup')).toHaveAttribute('data-ending-style');
          expect(trigger).toHaveFocus();

          await user.tab();

          expect(screen.getByTestId('focus-target')).toHaveFocus();
          await waitFor(() => {
            expect(screen.queryByTestId('popover-popup')).toBe(null);
          });
          expect(screen.getByTestId('focus-target')).toHaveFocus();
        });
      });

      // The multiple-triggers variant has a second tabbable trigger.
      const multiTrigger = name === 'multiple detached triggers';
      describe.skipIf(isJSDOM || multiTrigger)('with no other tabbable element on the page', () => {
        // Records every focus guard that receives focus, so a test can tell "each guard handed
        // focus over once" from "the guards bounced focus back and forth".
        function trackFocusedGuards() {
          const focusedGuards: Element[] = [];
          function handleFocusIn(event: FocusEvent) {
            const target = event.target as Element;
            if (target.hasAttribute('data-base-ui-focus-guard')) {
              focusedGuards.push(target);
            }
          }
          document.addEventListener('focusin', handleFocusIn);
          return {
            focusedGuards,
            stop: () => document.removeEventListener('focusin', handleFocusIn),
          };
        }

        beforeEach(() => {
          // With animations enabled the popup stays mounted for a microtask after it closes.
          // Trigger guards that outlived `open` used to bounce focus between each other then.
          globalThis.BASE_UI_ANIMATIONS_DISABLED = false;
        });

        it('does not loop focus between guards when tabbing out of the popup', async () => {
          const { user } = await render(<TestPopover />);

          await user.click(screen.getByTestId('trigger'));
          const popup = await screen.findByRole('dialog');
          await waitFor(() => {
            expect(popup).toHaveFocus();
          });

          const { focusedGuards, stop } = trackFocusedGuards();
          try {
            await user.tab();
          } finally {
            stop();
          }

          await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBe(null);
          });
          expect(new Set(focusedGuards).size).toBe(focusedGuards.length);
          expect(screen.getByTestId('trigger')).toHaveFocus();
        });

        it('does not loop focus between guards when shift-tabbing out of the trigger', async () => {
          const { user } = await render(<TestPopover />);

          const trigger = screen.getByTestId('trigger');
          await user.click(trigger);
          const popup = await screen.findByRole('dialog');
          await waitFor(() => {
            expect(popup).toHaveFocus();
          });
          await act(async () => {
            trigger.focus();
          });

          const { focusedGuards, stop } = trackFocusedGuards();
          try {
            await user.keyboard('{Shift>}{Tab}{/Shift}');
          } finally {
            stop();
          }

          await waitFor(() => {
            expect(screen.queryByRole('dialog')).toBe(null);
          });
          expect(new Set(focusedGuards).size).toBe(focusedGuards.length);
          expect(screen.getByTestId('trigger')).toHaveFocus();
        });
      });
    });

    describe.skipIf(isJSDOM)('pointerdown removal', () => {
      it('moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses', async () => {
        function Test() {
          const [showButton, setShowButton] = React.useState(true);
          return (
            <TestPopover
              rootProps={{ defaultOpen: true, modal: 'trap-focus' }}
              popupProps={{
                children: showButton && (
                  <button
                    data-testid="remove"
                    onPointerDown={(event) => {
                      // Otherwise the browser can focus the popup on mousedown even if
                      // focus recovery is broken.
                      event.preventDefault();
                      setShowButton(false);
                    }}
                  >
                    Remove on pointer down
                  </button>
                ),
              }}
            />
          );
        }

        const { user } = await render(<Test />);

        const removeButton = screen.getByTestId('remove');
        await waitFor(() => {
          expect(removeButton).toHaveFocus();
        });
        // Exercise the browser's focus behavior when the press target disappears.
        const { userEvent } = await import('vitest/browser');
        // eslint-disable-next-line testing-library/no-unnecessary-act
        await act(async () => {
          await userEvent.click(removeButton);
        });
        expect(removeButton).not.toBeInTheDocument();

        const popup = screen.getByTestId('popover-popup');
        await waitFor(() => {
          expect(popup).toHaveFocus();
        });

        await user.click(document.body);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });
    });

    describe('prop: actionsRef', () => {
      // Its layout effect runs before the Root's in the commit that renders the popup as closed.
      function UnmountOnClose(props: {
        open: boolean;
        actionsRef: React.RefObject<Popover.Root.Actions | null>;
      }) {
        const { open, actionsRef } = props;
        useIsoLayoutEffect(() => {
          if (!open) {
            actionsRef.current!.unmount();
          }
        }, [open, actionsRef]);
        return null;
      }

      it('unmounts the popover when the `unmount` method is called', async () => {
        const actionsRef = {
          current: {
            unmount: vi.fn(),
            close: vi.fn(),
          },
        };

        const { user } = await render(
          <TestPopover
            rootProps={{
              actionsRef,
              onOpenChange: (open, details) => {
                details.preventUnmountOnClose();
              },
            }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await act(async () => actionsRef.current.unmount());

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
      });

      it('does not repeat closing completion when `unmount` is called after the automatic unmount', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();

        const { user } = await render(
          <TestPopover rootProps={{ actionsRef, onOpenChangeComplete }} />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);

        await act(async () => actionsRef.current!.unmount());
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('keeps the opt-out when a controlled close is applied in a transition', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        function App() {
          const [open, setOpen] = React.useState(true);
          return (
            <TestPopover
              rootProps={{
                open,
                actionsRef,
                onOpenChangeComplete,
                onOpenChange: (nextOpen, details) => {
                  if (!nextOpen) {
                    details.preventUnmountOnClose();
                  }
                  React.startTransition(() => setOpen(nextOpen));
                },
              }}
            />
          );
        }

        const { user } = await render(<App />);
        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);
        await waitFor(() => {
          expect(trigger).toHaveAttribute('aria-expanded', 'false');
        });
        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);

        await act(async () => actionsRef.current!.unmount());
        expect(screen.queryByRole('dialog')).toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('ignores `unmount` while the popup is open', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        await render(
          <TestPopover rootProps={{ defaultOpen: true, actionsRef, onOpenChangeComplete }} />,
        );
        const popup = screen.getByRole('dialog');

        await act(async () => actionsRef.current!.unmount());

        expect(screen.getByRole('dialog')).toBe(popup);
        expect(popup).not.toHaveAttribute('data-starting-style');
        expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      });

      it('unmounts when `close` and `unmount` are called in one batch', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        await render(
          <TestPopover
            rootProps={{
              defaultOpen: true,
              actionsRef,
              onOpenChangeComplete,
              onOpenChange: (open, details) => {
                if (!open) {
                  details.preventUnmountOnClose();
                }
              },
            }}
          />,
        );

        await act(async () => {
          actionsRef.current!.close();
          actionsRef.current!.unmount();
        });

        expect(screen.queryByRole('dialog')).toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('unmounts when `close` and `unmount` are called in one batch while controlled', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();

        function App() {
          const [open, setOpen] = React.useState(true);
          return (
            <TestPopover
              rootProps={{
                open,
                actionsRef,
                onOpenChangeComplete,
                onOpenChange: (nextOpen, details) => {
                  if (!nextOpen) {
                    details.preventUnmountOnClose();
                  }
                  setOpen(nextOpen);
                },
              }}
            />
          );
        }

        await render(<App />);

        await act(async () => {
          actionsRef.current!.close();
          actionsRef.current!.unmount();
        });

        expect(screen.queryByRole('dialog')).toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('still unmounts on a later close after `unmount` was called while open', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        const { user } = await render(
          <TestPopover rootProps={{ defaultOpen: true, actionsRef, onOpenChangeComplete }} />,
        );

        await act(async () => actionsRef.current!.unmount());
        expect(screen.queryByRole('dialog')).not.toBe(null);

        await user.click(screen.getByRole('button', { name: 'Toggle' }));
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false);
      });

      it('still unmounts on a later close after `unmount` and a reopen in one batch', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        let reopenOnComplete = true;
        let optOut = true;
        function App() {
          const [open, setOpen] = React.useState(true);
          return (
            <TestPopover
              rootProps={{
                open,
                actionsRef,
                onOpenChange: (nextOpen, details) => {
                  if (!nextOpen && optOut) {
                    details.preventUnmountOnClose();
                  }
                  setOpen(nextOpen);
                },
                onOpenChangeComplete: (nextOpen) => {
                  onOpenChangeComplete(nextOpen);
                  // An exit-animation callback that reopens right after it unmounts.
                  if (!nextOpen && reopenOnComplete) {
                    reopenOnComplete = false;
                    setOpen(true);
                  }
                },
              }}
            />
          );
        }

        const { user } = await render(<App />);
        await act(async () => actionsRef.current!.close());
        expect(screen.queryByRole('dialog')).not.toBe(null);

        await act(async () => actionsRef.current!.unmount());
        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);

        optOut = false;
        await user.click(screen.getByRole('button', { name: 'Toggle' }));
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(2);
      });

      it('completes closing once when `unmount` is called twice in one batch', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        const { user } = await render(
          <TestPopover
            rootProps={{
              defaultOpen: true,
              actionsRef,
              onOpenChangeComplete,
              onOpenChange: (open, details) => {
                if (!open) {
                  details.preventUnmountOnClose();
                }
              },
            }}
          />,
        );

        await user.click(screen.getByRole('button', { name: 'Toggle' }));
        expect(screen.queryByRole('dialog')).not.toBe(null);

        await act(async () => {
          actionsRef.current!.unmount();
          actionsRef.current!.unmount();
        });
        expect(screen.queryByRole('dialog')).toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('completes closing once when a popup descendant calls `unmount` on a controlled close', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();

        function App() {
          const [open, setOpen] = React.useState(true);
          return (
            <React.Fragment>
              <button onClick={() => setOpen(false)}>Close</button>
              <TestPopover
                rootProps={{ open, actionsRef, onOpenChangeComplete }}
                popupProps={{
                  render: (props, state) => (
                    <div {...props}>
                      <UnmountOnClose open={state.open} actionsRef={actionsRef} />
                    </div>
                  ),
                }}
              />
            </React.Fragment>
          );
        }

        const { user } = await render(<App />);
        expect(screen.queryByRole('dialog')).not.toBe(null);

        await user.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByRole('dialog')).toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('completes closing once when a popup descendant calls `unmount` in the commit that applies a pending `unmount`', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();

        await render(
          <TestPopover
            rootProps={{ defaultOpen: true, actionsRef, onOpenChangeComplete }}
            popupProps={{
              render: (props, state) => (
                <div {...props}>
                  <UnmountOnClose open={state.open} actionsRef={actionsRef} />
                </div>
              ),
            }}
          />,
        );

        await act(async () => {
          actionsRef.current!.close();
          actionsRef.current!.unmount();
        });

        expect(screen.queryByRole('dialog')).toBe(null);
        expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
      });

      it('drops `unmount` when a controlled close is declined', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        const onOpenChangeComplete = vi.fn();
        await render(
          <TestPopover
            rootProps={{
              open: true,
              actionsRef,
              onOpenChangeComplete,
              onOpenChange: (nextOpen, details) => {
                if (!nextOpen) {
                  details.preventUnmountOnClose();
                  actionsRef.current!.unmount();
                }
              },
            }}
          />,
        );

        await act(async () => actionsRef.current!.close());

        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      });

      it('closes the popover when the `close` method is called', async () => {
        const actionsRef = React.createRef<Popover.Root.Actions>();
        await render(<TestPopover rootProps={{ defaultOpen: true, actionsRef }} />);

        await act(async () => {
          actionsRef.current!.close();
        });

        await waitFor(() => {
          expect(screen.queryByText('Content')).toBe(null);
        });
      });

      it('clears the active trigger when `unmount` is called right after a controlled close', async () => {
        let setOpenExternal!: (open: boolean) => void;

        function App() {
          const [open, setOpen] = React.useState(false);
          setOpenExternal = setOpen;
          const actionsRef = React.useRef<Popover.Root.Actions | null>(null);

          // Runs before the Root re-renders with the synced `open` prop, so the unmount is deferred
          // to the closing commit.
          React.useEffect(() => {
            if (!open) {
              actionsRef.current?.unmount();
            }
          }, [open]);

          return (
            <Popover.Root open={open} onOpenChange={setOpen} actionsRef={actionsRef}>
              <Popover.Trigger>Trigger 1</Popover.Trigger>
              <Popover.Trigger>Trigger 2</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="popup">Content</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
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

      it('clears the active trigger when a popup part calls `unmount` as a controlled close renders', async () => {
        globalThis.BASE_UI_ANIMATIONS_DISABLED = false;

        let setOpenExternal!: (open: boolean) => void;
        const actionsRef = React.createRef<Popover.Root.Actions>();

        function App() {
          const [open, setOpen] = React.useState(false);
          setOpenExternal = setOpen;

          return (
            <Popover.Root open={open} onOpenChange={setOpen} actionsRef={actionsRef}>
              <Popover.Trigger>Trigger 1</Popover.Trigger>
              <Popover.Trigger>Trigger 2</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup
                    data-testid="popup"
                    render={(props, state) => (
                      <div {...props}>
                        <UnmountOnClose open={state.open} actionsRef={actionsRef} />
                      </div>
                    )}
                  />
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          );
        }

        const { user } = await render(<App />);
        const trigger1 = screen.getByRole('button', { name: 'Trigger 1' });

        await user.click(trigger1);
        await waitFor(() => {
          expect(trigger1).toHaveAttribute('aria-expanded', 'true');
        });

        // A pending exit animation leaves the part's `unmount` call as the only one.
        Object.defineProperty(screen.getByTestId('popup'), 'getAnimations', {
          value: () => [{ finished: new Promise(() => {}) }],
          configurable: true,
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

    describe('prop: modal', () => {
      it.each([
        { name: 'a click', open: (user: MouseUser, trigger: HTMLElement) => user.click(trigger) },
        { name: 'a tap', open: (_: MouseUser, trigger: HTMLElement) => tapWithTouch(trigger) },
      ])('renders an internal backdrop when `true` and opened by $name', async ({ open }) => {
        const { user } = await render(
          <div>
            <TestPopover rootProps={{ modal: true }} />
            <button>Outside</button>
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await open(user, trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const positioner = screen.getByTestId('positioner');

        expect(positioner.previousElementSibling).toHaveAttribute('role', 'presentation');
      });

      it('should only render focus guards inside the popup when `true`', async () => {
        const { user } = await render(
          <div>
            <TestPopover
              rootProps={{ modal: true }}
              popupProps={{ children: <Popover.Close>Close</Popover.Close> }}
            />
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        expect(
          trigger.previousElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false,
        ).toBe(false);
        expect(trigger.nextElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false).toBe(
          false,
        );
        expect(
          document.querySelectorAll('[data-base-ui-focus-guard][data-type="inside"]'),
        ).toHaveLength(2);
      });

      it('should keep trigger focus guards when `true` without a close part', async () => {
        const { user } = await render(
          <div>
            <TestPopover
              rootProps={{ defaultOpen: true, modal: true }}
              popupProps={{ children: <input data-testid="input-inside" /> }}
              afterTrigger={<input data-testid="focus-target" />}
            />
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        expect(trigger.previousElementSibling).toHaveAttribute('data-base-ui-focus-guard');
        expect(trigger.nextElementSibling).toHaveAttribute('data-base-ui-focus-guard');

        await act(async () => {
          screen.getByTestId('input-inside').focus();
        });

        await user.tab();

        expect(screen.getByTestId('focus-target')).toHaveFocus();

        await waitFor(() => {
          expect(screen.queryByTestId('popover-popup')).toBe(null);
        });
      });

      it('should add trigger focus guards when the last close part unmounts and remove them when one mounts', async () => {
        const close = <Popover.Close key="1">Close</Popover.Close>;
        const { setProps } = await render(
          <TestPopover
            rootProps={{ defaultOpen: true, modal: true }}
            popupProps={{ children: [close, <Popover.Close key="2">Close 2</Popover.Close>] }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        expect(
          trigger.previousElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false,
        ).toBe(false);

        await setProps({ popupProps: { children: close } });
        expect(
          trigger.previousElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false,
        ).toBe(false);

        await setProps({ popupProps: { children: null } });
        expect(trigger.previousElementSibling).toHaveAttribute('data-base-ui-focus-guard');
        expect(trigger.nextElementSibling).toHaveAttribute('data-base-ui-focus-guard');

        await setProps({ popupProps: { children: close } });
        expect(
          trigger.previousElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false,
        ).toBe(false);
        expect(trigger.nextElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false).toBe(
          false,
        );
      });

      it('should render trigger focus guards when reopened after its close part was removed while closed', async () => {
        const { setProps, user } = await render(
          <TestPopover
            rootProps={{ modal: true }}
            popupProps={{ children: <Popover.Close>Close</Popover.Close> }}
          />,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });
        expect(
          trigger.previousElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false,
        ).toBe(false);

        await user.keyboard('[Escape]');
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).toBe(null);
        });

        await setProps({ popupProps: { children: <input data-testid="input-inside" /> } });
        await user.click(trigger);
        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });
        expect(trigger.previousElementSibling).toHaveAttribute('data-base-ui-focus-guard');
        expect(trigger.nextElementSibling).toHaveAttribute('data-base-ui-focus-guard');
      });

      it('should not render trigger focus guards while the popup is replaced by a fallback', async () => {
        function getProps(loading: boolean, popupChildren: React.ReactNode): TestPopoverProps {
          return {
            rootProps: { defaultOpen: true, modal: true },
            positionerProps: {
              render: (props) => <div {...props}>{loading ? 'Loading' : props.children}</div>,
            },
            popupProps: { children: popupChildren },
            afterTrigger: <button>After</button>,
          };
        }
        const close = <Popover.Close>Close</Popover.Close>;
        const { setProps, user } = await render(<TestPopover {...getProps(false, close)} />);

        const trigger = screen.getByRole('button', { name: 'Toggle' });
        expect(screen.queryByRole('dialog')).not.toBe(null);

        await setProps(getProps(true, close));
        expect(screen.queryByRole('dialog')).toBe(null);
        expect(screen.getByTestId('positioner')).toHaveTextContent('Loading');
        expect(
          trigger.previousElementSibling?.hasAttribute('data-base-ui-focus-guard') ?? false,
        ).toBe(false);

        await act(async () => trigger.focus());
        await user.tab();
        expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

        await setProps(getProps(false, <input />));
        expect(screen.queryByRole('dialog')).not.toBe(null);
        expect(trigger.previousElementSibling).toHaveAttribute('data-base-ui-focus-guard');
        expect(trigger.nextElementSibling).toHaveAttribute('data-base-ui-focus-guard');
      });

      it('should not render an internal backdrop when `false`', async () => {
        const { user } = await render(
          <div>
            <TestPopover rootProps={{ modal: false }} />
            <button>Outside</button>
          </div>,
        );

        const trigger = screen.getByRole('button', { name: 'Toggle' });

        await user.click(trigger);

        await waitFor(() => {
          expect(screen.queryByRole('dialog')).not.toBe(null);
        });

        const positioner = screen.getByTestId('positioner');

        expect(positioner.previousElementSibling).toBe(null);
      });

      describe('with openOnHover', () => {
        clock.withFakeTimers();

        it('enables modal behavior after a hover-open is clicked', async () => {
          await render(
            <TestPopover
              rootProps={{ modal: true }}
              triggerProps={{ openOnHover: true, delay: 0 }}
            />,
          );

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger);

          await flushMicrotasks();
          expect(screen.queryByRole('dialog')).not.toBe(null);

          const positioner = screen.getByTestId('positioner');
          expect(positioner.previousElementSibling).toBe(null);

          clock.tick(PATIENT_CLICK_THRESHOLD - 1);
          fireEvent.click(trigger);

          await flushMicrotasks();

          expect(positioner.previousElementSibling).toHaveAttribute('role', 'presentation');
        });

        it('reopens on hover after an impatient click is followed by a close button press', async () => {
          await render(
            <TestPopover
              triggerProps={{ openOnHover: true, delay: 100 }}
              popupProps={{ children: <Popover.Close>Close</Popover.Close> }}
            />,
          );

          const trigger = screen.getByRole('button', { name: 'Toggle' });

          fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger, { movementX: 10, movementY: 0 });

          clock.tick(100);
          await flushMicrotasks();

          expect(screen.queryByRole('dialog')).not.toBe(null);

          clock.tick(PATIENT_CLICK_THRESHOLD - 1);
          fireEvent.click(trigger);
          await flushMicrotasks();

          fireEvent.click(screen.getByRole('button', { name: 'Close' }));
          await flushMicrotasks();

          expect(screen.queryByRole('dialog')).toBe(null);

          // Re-enter with mouse events only. A fresh pointerenter can be
          // missed after the click-driven close, but hover should still work.
          fireEvent.mouseEnter(trigger);
          fireEvent.mouseMove(trigger, { movementX: 10, movementY: 0 });

          clock.tick(100);
          await flushMicrotasks();

          expect(screen.queryByRole('dialog')).not.toBe(null);
        });
      });
    });

    describe.skipIf(isJSDOM)('scroll locking', () => {
      describe('touch scroll lock', () => {
        it.each([
          { name: 'unmounted while closed', keepMounted: false },
          { name: 'kept mounted while closed', keepMounted: true },
        ])(
          'applies scroll lock when a touch-opened popup $name covers the viewport width',
          async ({ keepMounted }) => {
            await render(
              <Popover.Root modal>
                <Popover.Trigger>Open</Popover.Trigger>
                <Popover.Portal keepMounted={keepMounted}>
                  <Popover.Positioner
                    data-testid="positioner"
                    style={{ width: 'calc(100vw - 10px)' }}
                  >
                    <Popover.Popup>Content</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>,
            );

            const trigger = screen.getByRole('button', { name: 'Open' });

            fireEvent.pointerDown(trigger, { pointerType: 'touch' });
            fireEvent.mouseDown(trigger);
            fireEvent.click(trigger, { detail: 1 });

            const popup = await screen.findByRole('dialog');
            const doc = popup.ownerDocument;

            await waitFor(() => {
              expect(isScrollLocked(doc)).toBe(true);
            });
          },
        );

        it.each([
          { name: 'unmounted while closed', keepMounted: false },
          { name: 'kept mounted while closed', keepMounted: true },
        ])(
          'does not apply scroll lock when a touch-opened popup $name is narrower than the viewport',
          async ({ keepMounted }) => {
            await render(
              <Popover.Root modal>
                <Popover.Trigger>Open</Popover.Trigger>
                <Popover.Portal keepMounted={keepMounted}>
                  <Popover.Positioner data-testid="positioner" style={{ width: '240px' }}>
                    <Popover.Popup>Content</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>,
            );

            const trigger = screen.getByRole('button', { name: 'Open' });

            fireEvent.pointerDown(trigger, { pointerType: 'touch' });
            fireEvent.mouseDown(trigger);
            fireEvent.click(trigger, { detail: 1 });

            const popup = await screen.findByRole('dialog');
            const doc = popup.ownerDocument;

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

    describe('nested popup interactions', () => {
      it('returns focus through nested programmatic popovers in close order', async () => {
        function Test() {
          const [childOpen, setChildOpen] = React.useState(false);

          return (
            <Popover.Root>
              <Popover.Trigger>Parent trigger</Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="parent-popup">
                    <button type="button" onClick={() => setChildOpen(true)}>
                      Open child programmatically
                    </button>

                    <Popover.Root
                      open={childOpen}
                      triggerId="child-reference"
                      onOpenChange={setChildOpen}
                    >
                      <Popover.Trigger id="child-reference">Child reference</Popover.Trigger>
                      <Popover.Portal>
                        <Popover.Positioner>
                          <Popover.Popup data-testid="child-popup">
                            <Popover.Close>Close child</Popover.Close>
                          </Popover.Popup>
                        </Popover.Positioner>
                      </Popover.Portal>
                    </Popover.Root>

                    <Popover.Close>Close parent</Popover.Close>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          );
        }

        const { user } = await render(<Test />);

        const parentTrigger = screen.getByRole('button', { name: 'Parent trigger' });
        await user.click(parentTrigger);

        await waitFor(() => {
          expect(screen.queryByTestId('parent-popup')).not.toBe(null);
        });

        const childOpener = screen.getByRole('button', {
          name: 'Open child programmatically',
        });
        await user.click(childOpener);

        await waitFor(() => {
          expect(screen.queryByTestId('child-popup')).not.toBe(null);
        });

        await user.click(screen.getByRole('button', { name: 'Close child' }));

        await waitFor(() => {
          expect(screen.queryByTestId('child-popup')).toBe(null);
        });
        expect(childOpener).toHaveFocus();
        expect(screen.queryByTestId('parent-popup')).not.toBe(null);

        await user.click(screen.getByRole('button', { name: 'Close parent' }));

        await waitFor(() => {
          expect(screen.queryByTestId('parent-popup')).toBe(null);
        });
        expect(parentTrigger).toHaveFocus();
      });

      it('keeps the parent popover open when press starts in nested popover and ends outside', async () => {
        function Test() {
          return (
            <div>
              <button type="button" data-testid="outside">
                Outside
              </button>

              <Popover.Root defaultOpen>
                <Popover.Trigger>Parent</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup data-testid="parent-popup">
                      <Popover.Root>
                        <Popover.Trigger>Child</Popover.Trigger>
                        <Popover.Portal>
                          <Popover.Positioner>
                            <Popover.Popup data-testid="child-popup">Child content</Popover.Popup>
                          </Popover.Positioner>
                        </Popover.Portal>
                      </Popover.Root>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </div>
          );
        }

        await render(<Test />);

        expect(screen.queryByTestId('parent-popup')).not.toBe(null);

        const childTrigger = screen.getByRole('button', { name: 'Child' });

        fireEvent.click(childTrigger);

        const childPopup = await screen.findByTestId('child-popup');
        const outside = screen.getByTestId('outside');

        fireEvent.pointerDown(childPopup, { pointerType: 'mouse', button: 0 });
        fireEvent.click(outside);

        await waitFor(() => {
          expect(screen.queryByTestId('parent-popup')).not.toBe(null);
        });
        expect(screen.queryByTestId('child-popup')).not.toBe(null);
      });

      it.skipIf(isJSDOM)(
        'should not close popover when scrolling nested popup on touch',
        async () => {
          const fruits = Array.from({ length: 50 }, (_, i) => i);
          await render(
            <TestPopover
              rootProps={{ defaultOpen: true }}
              popupProps={{
                children: (
                  <Combobox.Root items={fruits} defaultOpen>
                    <Combobox.Input placeholder="Choose a fruit" />
                    <Combobox.Portal>
                      <Combobox.Positioner>
                        <Combobox.Popup
                          data-testid="combobox-popup"
                          style={{ maxHeight: 200, overflow: 'auto' }}
                        >
                          <Combobox.List>
                            {(item: string) => (
                              <Combobox.Item key={item} value={item} style={{ height: 100 }}>
                                {item}
                              </Combobox.Item>
                            )}
                          </Combobox.List>
                        </Combobox.Popup>
                      </Combobox.Positioner>
                    </Combobox.Portal>
                  </Combobox.Root>
                ),
              }}
            />,
          );

          const popoverPopup = screen.getByTestId('popover-popup');
          expect(popoverPopup).not.toBe(null);

          const comboboxPopup = screen.getByTestId('combobox-popup');
          expect(comboboxPopup).not.toBe(null);

          fireTouch(comboboxPopup, 'touchstart', { identifier: 1, clientX: 100, clientY: 100 });
          // Let the inside-press marker expire before scrolling.
          await act(() => wait(0));
          fireTouch(comboboxPopup, 'touchmove', { identifier: 1, clientX: 100, clientY: 50 });
          fireTouch(comboboxPopup, 'touchend', { identifier: 1, clientX: 100, clientY: 50 });

          await flushMicrotasks();

          expect(screen.queryByTestId('popover-popup')).not.toBe(null);
          expect(screen.queryByTestId('combobox-popup')).not.toBe(null);
        },
      );

      it('should close child popover when clicking parent popover', async () => {
        const { user } = await render(
          <TestPopover
            triggerProps={{ 'data-testid': 'parent-trigger' } as Popover.Trigger.Props}
            popupProps={
              {
                'data-testid': 'parent-popup',
                children: (
                  <ContainedTriggerPopover
                    triggerProps={{ 'data-testid': 'child-trigger' } as Popover.Trigger.Props}
                    popupProps={
                      { 'data-testid': 'child-popup', children: null } as Popover.Popup.Props
                    }
                  />
                ),
              } as Popover.Popup.Props
            }
          />,
        );

        expect(screen.queryByTestId('parent-popup')).toBe(null);
        expect(screen.queryByTestId('child-popup')).toBe(null);

        const parentTrigger = screen.getByTestId('parent-trigger');
        await user.click(parentTrigger);
        await flushMicrotasks();

        const parentPopup = screen.getByTestId('parent-popup');

        expect(parentPopup).not.toBe(null);
        expect(screen.queryByTestId('child-popup')).toBe(null);

        const childTrigger = screen.getByTestId('child-trigger');
        await user.click(childTrigger);
        await flushMicrotasks();

        expect(parentPopup).not.toBe(null);
        expect(screen.getByTestId('child-popup')).not.toBe(null);

        await user.click(parentPopup);
        await flushMicrotasks();

        expect(screen.queryByTestId('parent-popup')).not.toBe(null);
        expect(screen.queryByTestId('child-popup')).toBe(null);
      });
    });
  });

  it('keeps the popover open when Escape closes a nested dialog after a backdrop press', async () => {
    const onPopoverOpenChange = vi.fn();
    const { user } = await render(
      <Popover.Root defaultOpen onOpenChange={onPopoverOpenChange}>
        <Popover.Trigger>Popover trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup data-testid="popover">
              <Dialog.Root disablePointerDismissal>
                <Dialog.Trigger>Open dialog</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Backdrop data-testid="backdrop" />
                  <Dialog.Popup data-testid="dialog">
                    <input data-testid="input" />
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );

    await user.click(screen.getByRole('button', { name: 'Open dialog' }));
    await waitFor(() => {
      expect(screen.getByTestId('input')).toHaveFocus();
    });

    // `disablePointerDismissal` keeps the dialog open, but the press still moves focus to the body.
    await user.click(screen.getByTestId('backdrop'));
    expect(document.activeElement).toBe(document.body);
    expect(screen.queryByTestId('dialog')).not.toBe(null);

    await user.keyboard('[Escape]');

    await waitFor(() => {
      expect(screen.queryByTestId('dialog')).toBe(null);
    });
    expect(screen.queryByTestId('popover')).not.toBe(null);
    expect(onPopoverOpenChange).not.toHaveBeenCalled();
  });

  describe('outside press in a dialog outside its React tree', () => {
    it.each([
      {
        name: 'clicking a button',
        submits: false,
        press: async (user: Awaited<ReturnType<typeof render>>['user']) => {
          await user.click(screen.getByRole('button', { name: 'Inside dialog' }));
        },
      },
      {
        // Implicit form submission dispatches a click on the submit button.
        name: 'pressing Enter in a form input',
        submits: true,
        press: async (user: Awaited<ReturnType<typeof render>>['user']) => {
          await user.keyboard('[Enter]');
        },
      },
    ])(
      'stays open when $name inside a modal dialog opened after it',
      async ({ press, submits }) => {
        const dialogHandle = Dialog.createHandle();
        const onPopoverOpenChange = vi.fn();
        const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());

        const { user } = await render(
          <React.Fragment>
            <Popover.Root defaultOpen onOpenChange={onPopoverOpenChange}>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="popover">
                    <Dialog.Trigger handle={dialogHandle}>Open dialog</Dialog.Trigger>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <Dialog.Root handle={dialogHandle}>
              <Dialog.Portal>
                <Dialog.Popup data-testid="dialog">
                  <form onSubmit={onSubmit}>
                    <input data-testid="input" />
                    <button type="submit">Submit</button>
                  </form>
                  <button type="button">Inside dialog</button>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </React.Fragment>,
        );

        await user.click(screen.getByRole('button', { name: 'Open dialog' }));
        await waitFor(() => {
          expect(screen.queryByTestId('dialog')).not.toBe(null);
        });
        expect(screen.queryByTestId('popover')).not.toBe(null);
        await waitFor(() => {
          expect(screen.getByTestId('input')).toHaveFocus();
        });

        await press(user);

        expect(onSubmit.mock.calls.length).toBe(submits ? 1 : 0);
        expect(screen.queryByTestId('dialog')).not.toBe(null);
        expect(screen.queryByTestId('popover')).not.toBe(null);
        expect(onPopoverOpenChange).not.toHaveBeenCalled();
      },
    );

    it('closes when pressing inside a modal dialog opened before it', async () => {
      const popoverHandle = Popover.createHandle();
      const onPopoverOpenChange = vi.fn();

      const { user } = await render(
        <React.Fragment>
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup data-testid="dialog">
                <Popover.Trigger handle={popoverHandle}>Open popover</Popover.Trigger>
                {/* Keeps focus where it is, so only the outside press can close the popover. */}
                <button type="button" onMouseDown={(event) => event.preventDefault()}>
                  Inside dialog
                </button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Popover.Root handle={popoverHandle} onOpenChange={onPopoverOpenChange}>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popover" />
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </React.Fragment>,
      );

      await user.click(screen.getByRole('button', { name: 'Open popover' }));
      await waitFor(() => {
        expect(screen.queryByTestId('popover')).not.toBe(null);
      });
      onPopoverOpenChange.mockClear();

      await user.click(screen.getByRole('button', { name: 'Inside dialog' }));

      await waitFor(() => {
        expect(screen.queryByTestId('popover')).toBe(null);
      });
      expect(onPopoverOpenChange.mock.calls[0][1].reason).toBe(REASONS.outsidePress);
      expect(screen.queryByTestId('dialog')).not.toBe(null);
    });
  });

  describe('preventUnmountOnClose()', () => {
    it('does not close again on focus out after the popup closed', async () => {
      const onOpenChange = vi.fn();

      const { user } = await render(
        <React.Fragment>
          <Popover.Root
            onOpenChange={(open, details) => {
              onOpenChange(open, details.reason);
              details.preventUnmountOnClose();
            }}
          >
            <Popover.Trigger>Toggle</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup" initialFocus={false}>
                  Content
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <button type="button">After</button>
        </React.Fragment>,
      );
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      await user.click(trigger);
      expect(trigger).toHaveFocus();
      await user.keyboard('[Escape]');
      expect(trigger).not.toHaveAttribute('data-popup-open');
      expect(screen.getByTestId('popup')).toBeInTheDocument();

      await user.tab();
      await flushMicrotasks();

      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      expect(onOpenChange.mock.calls).toEqual([
        [true, REASONS.triggerPress],
        [false, REASONS.escapeKey],
      ]);
    });

    it('does not leak from a canceled close into a synchronous second close', async () => {
      const popover = Popover.createHandle();

      function App() {
        const closeAttemptsRef = React.useRef(0);

        return (
          <React.Fragment>
            <button type="button" onClick={() => popover.close()}>
              Close popover
            </button>
            <Popover.Root
              handle={popover}
              defaultOpen
              defaultTriggerId="trigger"
              onOpenChange={(open, details) => {
                if (open) {
                  return;
                }

                closeAttemptsRef.current += 1;

                if (closeAttemptsRef.current === 1) {
                  details.preventUnmountOnClose();
                  details.cancel();
                  popover.close();
                }
              }}
            >
              <Popover.Trigger handle={popover} id="trigger">
                Toggle
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup data-testid="popup">Content</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);

      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });

      await user.click(screen.getByRole('button', { name: 'Close popover' }));

      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
    });

    it('unmounts on a normal close after a prevented close and initially open remount', async () => {
      const popover = Popover.createHandle();

      function App() {
        const [showRoot, setShowRoot] = React.useState(true);
        const [remountOpen, setRemountOpen] = React.useState(false);
        const preventNextUnmountRef = React.useRef(true);

        return (
          <React.Fragment>
            <button type="button" onClick={() => setShowRoot(false)}>
              Unmount root
            </button>
            <button
              type="button"
              onClick={() => {
                setRemountOpen(true);
                setShowRoot(true);
              }}
            >
              Remount open
            </button>
            {showRoot && (
              <Popover.Root
                handle={popover}
                defaultOpen={remountOpen}
                defaultTriggerId="trigger"
                onOpenChange={(open, details) => {
                  if (!open && preventNextUnmountRef.current) {
                    preventNextUnmountRef.current = false;
                    details.preventUnmountOnClose();
                  }
                }}
              >
                <Popover.Trigger handle={popover} id="trigger">
                  Toggle
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup data-testid="popup">Content</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            )}
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Toggle' });

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });

      await user.click(trigger);
      await waitFor(() => {
        expect(trigger).not.toHaveAttribute('data-popup-open');
      });
      expect(screen.queryByTestId('popup')).not.toBe(null);

      await user.click(screen.getByRole('button', { name: 'Unmount root' }));
      expect(screen.queryByTestId('popup')).toBe(null);

      await user.click(screen.getByRole('button', { name: 'Remount open' }));
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute('data-popup-open');
      });
      expect(screen.queryByTestId('popup')).not.toBe(null);

      await user.click(screen.getByRole('button', { name: 'Toggle' }));
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
    });
  });
  describe('data-instant with a controlled `open` prop', () => {
    function ControlledPopover(props: { setOpenRef: React.Ref<(open: boolean) => void> }) {
      const [open, setOpen] = React.useState(false);
      React.useImperativeHandle(props.setOpenRef, () => setOpen, []);
      return (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger>Trigger</Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup">Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    async function renderControlled() {
      const setOpenRef = React.createRef<(open: boolean) => void>();
      const { user } = await render(<ControlledPopover setOpenRef={setOpenRef} />);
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

  describe('close requests', () => {
    it('reports the active trigger for an outside press close', async () => {
      const onOpenChange = vi.fn();
      const { user } = await render(
        <div>
          <button type="button">Outside</button>
          <Popover.Root onOpenChange={onOpenChange}>
            <Popover.Trigger>Trigger A</Popover.Trigger>
            <Popover.Trigger>Trigger B</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup>Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>,
      );
      const triggerB = screen.getByRole('button', { name: 'Trigger B' });

      await user.click(triggerB);
      expect(screen.queryByText('Content')).not.toBe(null);
      fireEvent.click(screen.getByRole('button', { name: 'Outside' }));
      await waitFor(() => {
        expect(screen.queryByText('Content')).toBe(null);
      });

      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange.mock.calls[1][1].reason).toBe(REASONS.outsidePress);
      expect(onOpenChange.mock.calls[1][1].trigger).toBe(triggerB);
    });

    it('marks a close without a reason as a dismissal', async () => {
      const handle = Popover.createHandle();
      await render(
        <Popover.Root handle={handle} defaultOpen>
          <Popover.Trigger handle={handle}>Trigger</Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup">Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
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
  });

  describe('hover open after a dismissal', () => {
    it('renders the open popup without the dismissal instant type', async () => {
      const renders: { open: boolean; instant: string | undefined }[] = [];

      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0}>
            Trigger
          </Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner>
              <Popover.Popup
                data-testid="popup"
                className={(state) => {
                  renders.push({ open: state.open, instant: state.instant });
                  return undefined;
                }}
              >
                Content
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole('button', { name: 'Trigger' });

      await user.click(trigger);
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });
      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.getByTestId('popup')).not.toHaveAttribute('data-open');
      });
      expect(screen.getByTestId('popup')).toHaveAttribute('data-instant', 'dismiss');
      await user.unhover(trigger);
      renders.length = 0;

      fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveAttribute('data-open');
      });

      expect(renders.find((entry) => entry.open)).toEqual({ open: true, instant: undefined });
    });

    it('cancels a pending hover open when the `close` action is called', async () => {
      const onOpenChange = vi.fn();
      const actionsRef = React.createRef<Popover.Root.Actions>();
      await render(
        <Popover.Root actionsRef={actionsRef} onOpenChange={onOpenChange}>
          <Popover.Trigger openOnHover delay={100}>
            Trigger
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popup">Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      enterWithMouse(screen.getByRole('button', { name: 'Trigger' }));
      await act(async () => {
        actionsRef.current!.close();
      });
      await act(async () => {
        await wait(200);
      });

      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByTestId('popup')).toBe(null);
    });
  });
  describe('after a close from a trigger', () => {
    function App() {
      const [open, setOpen] = React.useState(false);
      return (
        <React.Fragment>
          <button type="button" onClick={() => setOpen(true)}>
            Open externally
          </button>
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger>Trigger A</Popover.Trigger>
            <Popover.Trigger>Trigger B</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup">Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Popover.Root>
            <Popover.Trigger>Other popover</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="other-popup">Other content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </React.Fragment>
      );
    }

    it('closes when that trigger is pressed after a controlled open without a trigger', async () => {
      const { user } = await render(<App />);
      const triggerA = screen.getByRole('button', { name: 'Trigger A' });

      await user.click(triggerA);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });
      await user.click(triggerA);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });

      fireEvent.click(screen.getByRole('button', { name: 'Open externally' }));
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });

      await user.click(triggerA);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
    });

    it('returns focus to that trigger when a later open started from the body', async () => {
      const { user } = await render(<App />);
      const triggerA = screen.getByRole('button', { name: 'Trigger A' });
      const otherTrigger = screen.getByRole('button', { name: 'Other popover' });

      await user.click(triggerA);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });
      await user.click(triggerA);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });

      // Another popover is the last one opened from a focused element.
      await user.click(otherTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('other-popup')).not.toBe(null);
      });
      await user.click(otherTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('other-popup')).toBe(null);
      });

      await act(async () => {
        otherTrigger.blur();
      });
      expect(document.activeElement).toBe(document.body);

      fireEvent.click(screen.getByRole('button', { name: 'Open externally' }));
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });
      await waitFor(() => {
        expect(screen.getByTestId('popup')).toHaveFocus();
      });

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
      await waitFor(() => {
        expect(triggerA).toHaveFocus();
      });
    });
  });

  describe('nested popups from other families', () => {
    function openPopoverOnHover() {
      const trigger = screen.getByRole('button', { name: 'Popover' });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
      const positioner = screen.getByTestId('popover-positioner');
      fireEvent.mouseLeave(trigger, { relatedTarget: positioner });
      fireEvent.mouseEnter(positioner);
    }

    it('closes only a tooltip open inside it on the first Escape, and itself on the next', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup">
                <Tooltip.Root>
                  <Tooltip.Trigger delay={0}>Tooltip</Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Positioner>
                      <Tooltip.Popup data-testid="tooltip-popup">Hint</Tooltip.Popup>
                    </Tooltip.Positioner>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Popover' }));
      const tooltipTrigger = await screen.findByRole('button', { name: 'Tooltip' });
      await waitFor(() => {
        expect(tooltipTrigger).toHaveFocus();
      });
      fireEvent.mouseEnter(tooltipTrigger);
      fireEvent.mouseMove(tooltipTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('tooltip-popup')).not.toBe(null);
      });

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByTestId('tooltip-popup')).toBe(null);
      });
      expect(screen.getByTestId('popover-popup')).toBeVisible();

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });

    // These pin current behavior, including limitations, so a change to it is a deliberate decision.
    it('currently closes the popover along with a hover-opened preview card inside it on Escape from the popover', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup">
                <button type="button">Inside</button>
                <PreviewCard.Root>
                  <PreviewCard.Trigger href="#" delay={0}>
                    Card
                  </PreviewCard.Trigger>
                  <PreviewCard.Portal>
                    <PreviewCard.Positioner>
                      <PreviewCard.Popup data-testid="card-popup">Card content</PreviewCard.Popup>
                    </PreviewCard.Positioner>
                  </PreviewCard.Portal>
                </PreviewCard.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Popover' }));
      const inside = await screen.findByRole('button', { name: 'Inside' });
      await act(async () => inside.focus());

      const cardTrigger = screen.getByText('Card');
      fireEvent.mouseEnter(cardTrigger);
      fireEvent.mouseMove(cardTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('card-popup')).not.toBe(null);
      });
      // Focus stays in the popover, outside the preview card and its trigger.
      expect(inside).toHaveFocus();

      await user.keyboard('{Escape}');

      // Current behavior, not necessarily the desired one: the preview card is in another popup tree,
      // so it doesn't keep the Escape from the popover. Hover content would ideally close on its own.
      await waitFor(() => {
        expect(screen.queryByTestId('card-popup')).toBe(null);
      });
      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });

    it('currently closes a hover-opened popover when the pointer leaves it for a tooltip popup opened inside it', async () => {
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Popover
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner data-testid="popover-positioner">
              <Popover.Popup data-testid="popover-popup">
                <Tooltip.Root>
                  <Tooltip.Trigger delay={0}>Tooltip</Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Positioner>
                      <Tooltip.Popup data-testid="tooltip-popup">Hint</Tooltip.Popup>
                    </Tooltip.Positioner>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      openPopoverOnHover();
      const tooltipTrigger = screen.getByRole('button', { name: 'Tooltip' });
      fireEvent.mouseEnter(tooltipTrigger);
      fireEvent.mouseMove(tooltipTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('tooltip-popup')).not.toBe(null);
      });
      expect(screen.getByTestId('popover-popup')).toBeVisible();

      const tooltipPopup = screen.getByTestId('tooltip-popup');
      fireEvent.mouseLeave(tooltipTrigger, { relatedTarget: tooltipPopup });
      fireEvent.mouseLeave(screen.getByTestId('popover-positioner'), {
        relatedTarget: tooltipPopup,
      });
      fireEvent.mouseEnter(tooltipPopup);

      // A known limitation: a tooltip reads the popup tree but doesn't join it (joining changes other
      // behavior), so its popup doesn't count as part of the popover.
      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });

    async function renderPopoverWithSelect() {
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Popover
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner data-testid="popover-positioner">
              <Popover.Popup data-testid="popover-popup">
                <Select.Root defaultValue="apple">
                  <Select.Trigger data-testid="select-trigger">
                    <Select.Value />
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner>
                      <Select.Popup data-testid="select-popup">
                        <Select.Item value="apple">Apple</Select.Item>
                        <Select.Item value="banana">Banana</Select.Item>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
    }

    it.skipIf(isJSDOM)(
      'keeps a hover-opened popover open during pointer selection in a nested Select',
      async () => {
        const { userEvent: user } = await import('vitest/browser');
        await renderPopoverWithSelect();

        await act(() => user.hover(screen.getByRole('button', { name: 'Popover' })));
        const trigger = await screen.findByTestId('select-trigger');
        await act(() => user.click(trigger));
        const banana = await screen.findByRole('option', { name: 'Banana' });
        await act(() => user.hover(banana));
        expect(screen.getByTestId('popover-popup')).toBeVisible();
        await act(() => user.click(banana));
        expect(trigger).toHaveTextContent('banana');
        expect(screen.getByTestId('popover-popup')).toBeVisible();
      },
    );

    it('currently closes a hover-opened popover when entering a nested Select opened by a virtual click', async () => {
      await renderPopoverWithSelect();
      openPopoverOnHover();
      const selectTrigger = screen.getByTestId('select-trigger');
      fireEvent.click(selectTrigger);
      await waitFor(() => {
        expect(selectTrigger).toHaveAttribute('aria-expanded', 'true');
      });
      expect(screen.getByTestId('popover-popup')).toBeVisible();

      const selectPopup = screen.getByTestId('select-popup');
      fireEvent.mouseLeave(screen.getByTestId('popover-positioner'), {
        relatedTarget: selectPopup,
      });
      fireEvent.mouseEnter(selectPopup);

      // Virtual activation skips the pointerdown inside the popover.
      await flushMicrotasks();
      expect(screen.queryByTestId('popover-popup')).toBe(null);
    });

    function renderPopoverWithMenuTriggers(onOpenChange?: Popover.Root.Props['onOpenChange']) {
      const menuHandle = Menu.createHandle();
      return render(
        <Popover.Root defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger>Popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="popover-popup">
                <Menu.Trigger handle={menuHandle} id="menu-trigger-1" payload={1}>
                  Menu 1
                </Menu.Trigger>
                <Menu.Trigger handle={menuHandle} id="menu-trigger-2" payload={2}>
                  Menu 2
                </Menu.Trigger>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
          <Menu.Root handle={menuHandle}>
            {({ payload }: { payload: unknown }) => (
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup data-testid="menu-popup">
                    <Menu.Item>{`Item ${String(payload)}`}</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            )}
          </Menu.Root>
        </Popover.Root>,
      );
    }

    it('keeps the popover open while pressing between the triggers of a nested menu', async () => {
      const handlePopoverOpenChange = vi.fn();
      const { user } = await renderPopoverWithMenuTriggers(handlePopoverOpenChange);

      const menuTrigger1 = screen.getByRole('button', { name: 'Menu 1' });
      const menuTrigger2 = screen.getByRole('button', { name: 'Menu 2' });

      await user.click(menuTrigger1);
      await screen.findByRole('menuitem', { name: 'Item 1' });
      expect(menuTrigger1).toHaveAttribute('aria-expanded', 'true');

      await user.click(menuTrigger2);
      await screen.findByRole('menuitem', { name: 'Item 2' });

      expect(menuTrigger2).toHaveAttribute('aria-expanded', 'true');
      expect(menuTrigger1).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByTestId('popover-popup')).toBeVisible();
      expect(handlePopoverOpenChange).not.toHaveBeenCalled();
    });

    it('closes on Escape after a nested menu that switched triggers has closed', async () => {
      const { user } = await renderPopoverWithMenuTriggers();

      await user.click(screen.getByRole('button', { name: 'Menu 1' }));
      await screen.findByRole('menuitem', { name: 'Item 1' });
      await user.click(screen.getByRole('button', { name: 'Menu 2' }));
      await screen.findByRole('menuitem', { name: 'Item 2' });

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByTestId('menu-popup')).toBe(null);
      });
      expect(screen.getByTestId('popover-popup')).toBeVisible();

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByTestId('popover-popup')).toBe(null);
      });
    });
  });

  describe('popup tree membership', () => {
    it('knows its tree, node and parent from the first render, and registers its node under that id', async () => {
      const stores: Array<{ tree: unknown; nodeId: unknown; parentNodeId: unknown }> = [];
      function Membership({ level }: { level: number }) {
        const store = usePopoverRootContext();
        stores[level] ??= {
          tree: store.select('popupTree'),
          nodeId: store.select('popupNodeId'),
          parentNodeId: store.select('popupParentNodeId'),
        };
        return null;
      }

      await render(
        <Popover.Root defaultOpen>
          <Membership level={0} />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>
                <Popover.Root defaultOpen>
                  <Membership level={1} />
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup>Inner</Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const [outer, inner] = stores;
      expect(outer.tree).not.toBe(null);
      expect(outer.nodeId).toEqual(expect.any(String));
      expect(outer.parentNodeId).toBe(null);
      expect(inner.tree).toBe(outer.tree);
      expect(inner.parentNodeId).toBe(outer.nodeId);
      const tree = outer.tree as PopupTreeRegistry;
      expect(tree.getNode(inner.nodeId as string)?.parentId).toBe(outer.nodeId);
    });

    it('closes on Escape and on an outside press while a kept-mounted popover nested in it is closed', async () => {
      const { user } = await render(
        <div>
          <button type="button">Outside</button>
          <Popover.Root>
            <Popover.Trigger>Parent</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="parent">
                  <Popover.Root>
                    <Popover.Trigger>Child</Popover.Trigger>
                    <Popover.Portal keepMounted>
                      <Popover.Positioner>
                        <Popover.Popup data-testid="child">Child</Popover.Popup>
                      </Popover.Positioner>
                    </Popover.Portal>
                  </Popover.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>,
      );

      const parentTrigger = screen.getByRole('button', { name: 'Parent' });
      await user.click(parentTrigger);
      await screen.findByTestId('parent');
      expect(screen.getByTestId('child')).not.toBeVisible();

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByTestId('parent')).toBe(null);
      });

      await user.click(parentTrigger);
      await screen.findByTestId('parent');

      await user.click(screen.getByRole('button', { name: 'Outside' }));
      await waitFor(() => {
        expect(screen.queryByTestId('parent')).toBe(null);
      });
    });

    it('closes on Escape after a nested popover closes once its portal unmounted while open', async () => {
      function App({ childOpen, childPortal }: { childOpen: boolean; childPortal: boolean }) {
        return (
          <Popover.Root defaultOpen>
            <Popover.Trigger>Parent</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="parent">
                  <button type="button">Inside parent</button>
                  <Popover.Root open={childOpen}>
                    <Popover.Trigger>Child</Popover.Trigger>
                    {childPortal && (
                      <Popover.Portal>
                        <Popover.Positioner>
                          <Popover.Popup data-testid="child">Child</Popover.Popup>
                        </Popover.Positioner>
                      </Popover.Portal>
                    )}
                  </Popover.Root>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }

      const { user, setProps } = await render(<App childOpen childPortal />);
      expect(screen.getByTestId('child')).toBeVisible();

      // The nested popover's portal unmounts while it's open, and then the popover closes.
      await setProps({ childOpen: true, childPortal: false });
      await setProps({ childOpen: false, childPortal: false });

      const inside = screen.getByRole('button', { name: 'Inside parent' });
      await act(async () => inside.focus());
      await user.keyboard('{Escape}');

      await waitFor(() => {
        expect(screen.queryByTestId('parent')).toBe(null);
      });
    });

    it('closes a hover-opened popover on leave while a kept-mounted popover nested in it is closed', async () => {
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Parent
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner data-testid="parent-positioner">
              <Popover.Popup data-testid="parent">
                <Popover.Root>
                  <Popover.Trigger>Child</Popover.Trigger>
                  <Popover.Portal keepMounted>
                    <Popover.Positioner>
                      <Popover.Popup data-testid="child">Child</Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Parent' });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
      const positioner = screen.getByTestId('parent-positioner');
      fireEvent.mouseLeave(trigger, { relatedTarget: positioner });
      fireEvent.mouseEnter(positioner);
      expect(screen.getByTestId('parent')).toBeVisible();
      // The nested popover stays mounted while closed.
      expect(screen.getByTestId('child')).not.toBeVisible();

      fireEvent.mouseLeave(positioner, { relatedTarget: document.body });

      await waitFor(() => {
        expect(screen.queryByTestId('parent')).toBe(null);
      });
    });

    it('keeps a hover-opened popover open when the pointer leaves it for an open popover nested in it', async () => {
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Parent
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner data-testid="parent-positioner">
              <Popover.Popup data-testid="parent">
                <Popover.Root>
                  <Popover.Trigger openOnHover delay={0} closeDelay={0}>
                    Child
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner data-testid="child-positioner">
                      <Popover.Popup data-testid="child">Child</Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const trigger = screen.getByRole('button', { name: 'Parent' });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);
      const positioner = screen.getByTestId('parent-positioner');
      fireEvent.mouseLeave(trigger, { relatedTarget: positioner });
      fireEvent.mouseEnter(positioner);
      const childTrigger = screen.getByRole('button', { name: 'Child' });
      fireEvent.mouseEnter(childTrigger);
      fireEvent.mouseMove(childTrigger);
      await screen.findByTestId('child');
      expect(screen.getByTestId('parent')).toBeVisible();

      const childPositioner = screen.getByTestId('child-positioner');
      fireEvent.mouseLeave(childTrigger, { relatedTarget: childPositioner });
      fireEvent.mouseLeave(positioner, { relatedTarget: childPositioner });
      fireEvent.mouseEnter(childPositioner);
      await flushMicrotasks();

      expect(screen.getByTestId('parent')).toBeVisible();
      expect(screen.getByTestId('child')).toBeVisible();
    });

    it('closes only a kept-mounted nested popover on Escape from the parent while it is open, then the parent', async () => {
      const { user } = await render(
        <Popover.Root>
          <Popover.Trigger>Parent</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup data-testid="parent">
                <button type="button">Inside parent</button>
                <Popover.Root>
                  <Popover.Trigger>Child</Popover.Trigger>
                  <Popover.Portal keepMounted>
                    <Popover.Positioner>
                      <Popover.Popup data-testid="child">Child</Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      await user.click(screen.getByRole('button', { name: 'Parent' }));
      await screen.findByTestId('parent');
      expect(screen.getByTestId('child')).not.toBeVisible();

      await user.click(screen.getByRole('button', { name: 'Child' }));
      await waitFor(() => {
        expect(screen.getByTestId('child')).toHaveFocus();
      });
      const insideParent = screen.getByRole('button', { name: 'Inside parent' });
      await act(async () => insideParent.focus());
      expect(insideParent).toHaveFocus();
      expect(screen.getByTestId('child')).toBeVisible();

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.getByTestId('child')).not.toBeVisible();
      });
      expect(screen.getByTestId('parent')).toBeVisible();

      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByTestId('parent')).toBe(null);
      });
    });
  });
});

type MouseUser = { click: (element: Element) => Promise<void> };

type TestPopoverProps = {
  rootProps?: Popover.Root.Props;
  triggerProps?: Popover.Trigger.Props;
  portalProps?: Popover.Portal.Props;
  positionerProps?: Popover.Positioner.Props;
  popupProps?: Popover.Popup.Props;
  triggerPlacement?: 'before-content' | 'after-content';
  beforeTrigger?: React.ReactNode;
  afterTrigger?: React.ReactNode;
  includeTrigger?: boolean;
};

function ContainedTriggerPopover(props: TestPopoverProps) {
  const {
    rootProps,
    triggerProps,
    portalProps,
    positionerProps,
    popupProps,
    triggerPlacement = 'before-content',
    afterTrigger,
    includeTrigger = true,
  } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const { children: popupChildren, ...restPopupProps } = popupProps ?? {};
  const { children: portalChildren, ...restPortalProps } = portalProps ?? {};

  const renderPortal = () => (
    <Popover.Portal {...restPortalProps}>
      {portalChildren}
      <Popover.Positioner data-testid="positioner" {...positionerProps}>
        <Popover.Popup data-testid="popover-popup" {...restPopupProps}>
          {popupChildren ?? 'Content'}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );

  const triggerElement = includeTrigger ? (
    <Popover.Trigger data-testid="trigger" {...restTriggerProps}>
      {triggerChildren ?? 'Toggle'}
    </Popover.Trigger>
  ) : null;

  return (
    <Popover.Root {...rootProps}>
      {triggerPlacement === 'before-content' ? (
        <React.Fragment>
          {triggerElement}
          {afterTrigger}
          {renderPortal()}
        </React.Fragment>
      ) : (
        <React.Fragment>
          {renderPortal()}
          {triggerElement}
          {afterTrigger}
        </React.Fragment>
      )}
    </Popover.Root>
  );
}

function DetachedTriggerPopover(props: TestPopoverProps) {
  const {
    rootProps,
    triggerProps,
    portalProps,
    positionerProps,
    popupProps,
    triggerPlacement = 'before-content',
    afterTrigger,
  } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const popoverHandle = useRefWithInit(() => Popover.createHandle()).current;

  return (
    <React.Fragment>
      {triggerPlacement === 'before-content' && (
        <React.Fragment>
          <Popover.Trigger data-testid="trigger" handle={popoverHandle} {...restTriggerProps}>
            {triggerChildren ?? 'Toggle'}
          </Popover.Trigger>
          {afterTrigger}
        </React.Fragment>
      )}
      <ContainedTriggerPopover
        rootProps={{ ...rootProps, handle: popoverHandle }}
        portalProps={portalProps}
        positionerProps={positionerProps}
        popupProps={popupProps}
        includeTrigger={false}
      />
      {triggerPlacement === 'after-content' && (
        <React.Fragment>
          <Popover.Trigger data-testid="trigger" handle={popoverHandle} {...restTriggerProps}>
            {triggerChildren ?? 'Toggle'}
          </Popover.Trigger>
          {afterTrigger}
        </React.Fragment>
      )}
    </React.Fragment>
  );
}

function MultipleDetachedTriggersPopover(props: TestPopoverProps) {
  const {
    rootProps,
    triggerProps,
    portalProps,
    positionerProps,
    popupProps,
    afterTrigger,
    triggerPlacement = 'before-content',
  } = props;

  const { children: triggerChildren, ...restTriggerProps } = triggerProps ?? {};
  const popoverHandle = useRefWithInit(() => Popover.createHandle()).current;

  const renderTriggers = () => (
    <React.Fragment>
      <Popover.Trigger data-testid="trigger" handle={popoverHandle} {...restTriggerProps}>
        {triggerChildren ?? 'Toggle'}
      </Popover.Trigger>
      {afterTrigger}
      <Popover.Trigger data-testid="trigger-2" handle={popoverHandle}>
        Toggle another
      </Popover.Trigger>
    </React.Fragment>
  );

  return (
    <React.Fragment>
      {triggerPlacement === 'before-content' && <React.Fragment>{renderTriggers()}</React.Fragment>}
      <ContainedTriggerPopover
        rootProps={{ ...rootProps, handle: popoverHandle }}
        portalProps={portalProps}
        positionerProps={positionerProps}
        popupProps={popupProps}
        includeTrigger={false}
      />
      {triggerPlacement === 'after-content' && <React.Fragment>{renderTriggers()}</React.Fragment>}
    </React.Fragment>
  );
}
