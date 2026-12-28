import { expect, vi, describe, beforeEach, it, onTestFinished } from 'vitest';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Popover } from '@base-ui/react/popover';
import { Dialog } from '@base-ui/react/dialog';
import { Menu } from '@base-ui/react/menu';
import { PreviewCard } from '@base-ui/react/preview-card';
import { Select } from '@base-ui/react/select';
import { Tooltip } from '@base-ui/react/tooltip';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, enterWithMouse, isJSDOM, resetBrowserPointer, wait } from '#test-utils';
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

    function App({
      closeDelay = 0,
      render: renderTrigger,
    }: Pick<Popover.Trigger.Props, 'closeDelay' | 'render'>) {
      return (
        <Popover.Root modal={false}>
          <Popover.Trigger openOnHover delay={0} closeDelay={closeDelay} render={renderTrigger}>
            Toggle
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner data-testid="positioner">
              <Popover.Popup>
                <button type="button" aria-haspopup="menu">
                  More
                </button>
                <button type="button">Other</button>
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

    function leave(trigger: HTMLElement, relatedTarget: HTMLElement = document.body) {
      fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
      fireEvent.mouseLeave(trigger, { relatedTarget });
      fireEvent.mouseMove(relatedTarget);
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

    it.each([
      { name: 'stays open after a press on a trigger inside it', button: 'More', open: true },
      { name: 'closes after a press on another button inside it', button: 'Other', open: false },
    ])('$name when the pointer leaves the popup', async ({ button, open }) => {
      await render(<App />);

      hoverOpen(screen.getByRole('button', { name: 'Toggle' }));
      await flushMicrotasks();

      const positioner = screen.getByTestId('positioner');
      fireEvent.mouseEnter(positioner);
      fireEvent.pointerDown(screen.getByRole('button', { name: button }), { pointerType: 'mouse' });
      fireEvent.mouseLeave(positioner, { relatedTarget: document.body });
      clock.tick(100);
      await flushMicrotasks();

      expect(screen.queryByRole('dialog') !== null).toBe(open);
    });

    it('uses the latest `closeDelay` when the pointer leaves the popup', async () => {
      const { setProps } = await render(<App closeDelay={1000} />);

      hoverOpen(screen.getByRole('button', { name: 'Toggle' }));
      await flushMicrotasks();

      const positioner = screen.getByTestId('positioner');
      fireEvent.mouseEnter(positioner);

      await setProps({ closeDelay: 200 });
      fireEvent.mouseLeave(positioner, { relatedTarget: document.body });

      clock.tick(199);
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).not.toBe(null);

      clock.tick(1);
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).toBe(null);
    });

    it('closes when the pointer leaves a trigger that renders another element while open', async () => {
      await render(
        <App
          render={(props, state) =>
            state.open ? <span {...props} key="open" /> : <button {...props} key="closed" />
          }
        />,
      );

      hoverOpen(screen.getByRole('button', { name: 'Toggle' }));
      await flushMicrotasks();
      expect(screen.queryByRole('dialog')).not.toBe(null);

      const trigger = screen.getByText('Toggle');
      expect(trigger.tagName).toBe('SPAN');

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

      it('does not request a close when the pointer moves straight to another trigger', async () => {
        const onOpenChange = vi.fn();
        await render(<MultipleTriggersApp onOpenChange={onOpenChange} />);
        const triggerA = screen.getByRole('button', { name: 'A' });
        const triggerB = screen.getByRole('button', { name: 'B' });

        hoverOpen(triggerA);
        await flushMicrotasks();
        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for A');

        leave(triggerA, triggerB);
        hoverOpen(triggerB);
        clock.tick(100);
        await flushMicrotasks();

        expect(screen.queryByRole('dialog')).toHaveTextContent('Details for B');
        expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, true]);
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

  describe('focus after an outside press', () => {
    it.each([
      { name: 'returns focus to the trigger', supported: true, nested: false },
      { name: 'leaves focus where the press put it', supported: false, nested: false },
      { name: 'returns focus to a trigger inside a popup', supported: false, nested: true },
    ])(
      '$name when the browser supports focus({ preventScroll }): $supported',
      async ({ supported, nested }) => {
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

        const popover = (
          <Popover.Root>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup data-testid="popup">Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );

        const { user } = await render(
          <div>
            {nested ? (
              <Popover.Root open>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup>{popover}</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            ) : (
              popover
            )}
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

        expect(document.activeElement === trigger).toBe(supported || nested);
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

  it('does not close when another of its triggers is pressed', async () => {
    const onOpenChange = vi.fn();
    const { user } = await render(
      <Popover.Root onOpenChange={onOpenChange}>
        <Popover.Trigger>First</Popover.Trigger>
        <Popover.Trigger>Second</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup data-testid="popup">Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    await user.click(screen.getByRole('button', { name: 'First' }));
    expect(screen.getByTestId('popup')).toBeVisible();
    onOpenChange.mockClear();

    await user.click(screen.getByRole('button', { name: 'Second' }));

    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(
      true,
      expect.objectContaining({ reason: REASONS.triggerPress }),
    );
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
    it('focuses the enclosing dialog popup when the trigger is removed on close', async () => {
      function Test() {
        const [showTrigger, setShowTrigger] = React.useState(true);
        return (
          <Dialog.Root>
            <Dialog.Trigger>Open dialog</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup data-testid="dialog-popup">
                <Popover.Root>
                  {showTrigger && <Popover.Trigger>Actions</Popover.Trigger>}
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup>
                        <Popover.Close onClick={() => setShowTrigger(false)}>Delete</Popover.Close>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
                <button>Save</button>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      const { user } = await render(<Test />);
      await user.click(screen.getByRole('button', { name: 'Open dialog' }));
      const popoverTrigger = screen.getByRole('button', { name: 'Actions' });
      await waitFor(() => {
        expect(popoverTrigger).toHaveFocus();
      });
      await user.click(popoverTrigger);
      const deleteButton = screen.getByRole('button', { name: 'Delete' });
      await waitFor(() => {
        expect(deleteButton).toHaveFocus();
      });

      await user.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByTestId('dialog-popup')).toHaveFocus();
      });
      expect(popoverTrigger.isConnected).toBe(false);
    });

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
          tree: store.state.popupTree,
          nodeId: store.state.popupNodeId,
          parentNodeId: store.state.popupParentNodeId,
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

  it('stays closed when a press on the trigger replaces the popup with a focused input', async () => {
    const onOpenChange = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(false);
      const [editing, setEditing] = React.useState(false);

      return (
        <Popover.Root
          open={open}
          onOpenChange={(nextOpen, details) => {
            setOpen(nextOpen);
            onOpenChange(nextOpen, details.reason);
          }}
        >
          <Popover.Trigger onPointerDown={() => setEditing(open)}>Edit</Popover.Trigger>
          {editing ? (
            <input autoFocus />
          ) : (
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup initialFocus={false}>Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          )}
        </Popover.Root>
      );
    }

    const { user } = await render(<App />);
    const trigger = screen.getByRole('button', { name: 'Edit' });

    await user.click(trigger);
    expect(screen.getByText('Content')).toBeVisible();
    expect(trigger).toHaveFocus();

    await user.click(trigger);

    expect(screen.queryByText('Content')).toBe(null);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(onOpenChange.mock.calls).toEqual([
      [true, 'trigger-press'],
      [false, 'trigger-press'],
    ]);
  });
});
