import { expect, vi, describe, beforeEach, it } from 'vitest';
import * as React from 'react';
import { Tooltip } from '@base-ui/react/tooltip';
import { Toolbar } from '@base-ui/react/toolbar';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import {
  createRenderer,
  describeConformance,
  enterWithMouse,
  isJSDOM,
  resetBrowserPointer,
  wait,
  waitSingleFrame,
} from '#test-utils';

/** The listeners of one type that are added from now on and not removed yet. */
function trackListeners(target: Window | Document, type: string) {
  const listeners = new Set<unknown>();
  const { addEventListener, removeEventListener } = EventTarget.prototype;
  vi.spyOn(target, 'addEventListener').mockImplementation((...args: [any, any, any?]) => {
    if (args[0] === type) {
      listeners.add(args[1]);
    }
    addEventListener.apply(target, args);
  });
  vi.spyOn(target, 'removeEventListener').mockImplementation((...args: [any, any, any?]) => {
    if (args[0] === type) {
      listeners.delete(args[1]);
    }
    removeEventListener.apply(target, args);
  });
  return listeners;
}

describe('<Tooltip.Trigger />', () => {
  // Tests here hover triggers with the real pointer and leave it resting on one, which the next
  // render would put a fresh trigger under, opening the tooltip before the test interacts.
  beforeEach(resetBrowserPointer);

  const { render, clock } = createRenderer();

  describeConformance(<Tooltip.Trigger />, () => ({
    refInstanceof: window.HTMLButtonElement,
    render(node) {
      return render(<Tooltip.Root>{node}</Tooltip.Root>);
    },
  }));

  it('throws a descriptive error when rendered without a root or a handle', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      await expect(render(<Tooltip.Trigger>Trigger</Tooltip.Trigger>)).rejects.toThrow(
        '<Tooltip.Trigger> must be either used within a <Tooltip.Root> component or provided with a handle.',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('removes `data-popup-open` as soon as `open` becomes false', async () => {
    function TooltipWithPreventedUnmount() {
      const [open, setOpen] = React.useState(false);

      return (
        <Tooltip.Root
          open={open}
          onOpenChange={(nextOpen, eventDetails) => {
            if (!nextOpen) {
              eventDetails.preventUnmountOnClose();
            }
            setOpen(nextOpen);
          }}
        >
          <Tooltip.Trigger
            data-testid="trigger"
            delay={0}
            closeDelay={0}
            style={{ pointerEvents: 'none' }}
          >
            Trigger
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner>
              <Tooltip.Popup>Content</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      );
    }

    await render(<TooltipWithPreventedUnmount />);
    const trigger = screen.getByTestId('trigger');

    fireEvent.mouseEnter(trigger);
    fireEvent.mouseMove(trigger);
    await act(async () => flushMicrotasks());
    expect(trigger).toHaveAttribute('data-popup-open');
    expect(screen.getByText('Content')).not.toBe(null);

    fireEvent.mouseLeave(trigger);
    await act(async () => flushMicrotasks());
    expect(trigger).not.toHaveAttribute('data-popup-open');
    expect(screen.getByText('Content')).not.toBe(null);
  });

  it('allows focus to open a dismissed tooltip again after the pointer leaves', async () => {
    const { user } = await render(
      <Tooltip.Root>
        <Tooltip.Trigger>Help</Tooltip.Trigger>
      </Tooltip.Root>,
    );
    const trigger = screen.getByText('Help');
    await user.keyboard('{Tab}');
    expect(trigger).toHaveAttribute('data-popup-open');
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
    expect(trigger).not.toHaveAttribute('data-popup-open');

    // Focus restoration alone must not reopen the dismissed tooltip.
    fireEvent.focus(trigger);
    expect(trigger).not.toHaveAttribute('data-popup-open');
    fireEvent.mouseLeave(trigger);
    fireEvent.focus(trigger);
    expect(trigger).toHaveAttribute('data-popup-open');
  });

  it('leaves no blur listener on the window when disabled', async () => {
    const listeners = trackListeners(window, 'blur');
    const { setProps } = await render(
      <Tooltip.Root>
        <Tooltip.Trigger>Help</Tooltip.Trigger>
      </Tooltip.Root>,
    );
    expect(listeners.size).toBeGreaterThan(0);

    await setProps({ disabled: true });
    expect(listeners.size).toBe(0);
  });

  it('stops tracking the pointer when Escape interrupts travel to the tooltip', async () => {
    const { user } = await render(
      <Tooltip.Root>
        <Tooltip.Trigger delay={0} closeDelay={1000}>
          Help
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner side="bottom" sideOffset={20}>
            <Tooltip.Popup>Details</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );
    const trigger = screen.getByText('Help');
    await user.hover(trigger);
    const popup = await screen.findByText('Details');
    const listeners = trackListeners(document, 'mousemove');
    const rect = trigger.getBoundingClientRect();
    fireEvent.mouseLeave(trigger, {
      clientX: rect.left + rect.width / 2,
      clientY: rect.bottom,
      relatedTarget: popup,
    });
    expect(listeners.size).toBeGreaterThan(0);
    expect(popup).toBeVisible();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText('Details')).toBe(null));
    expect(listeners.size).toBe(0);
  });

  it('mounts when the rendered component exposes a handle instead of its element', async () => {
    const Custom = React.forwardRef(function Custom(
      props: React.ComponentProps<'button'>,
      ref: React.ForwardedRef<any>,
    ) {
      React.useImperativeHandle(ref, () => ({ focus() {} }), []);
      return <button {...props} ref={undefined} />;
    });

    await render(
      <Tooltip.Root>
        <Tooltip.Trigger render={<Custom />}>Help</Tooltip.Trigger>
      </Tooltip.Root>,
    );

    expect(screen.getByRole('button', { name: 'Help' })).toBeVisible();
  });

  it('stops tracking the pointer when the trigger unmounts during travel to the tooltip', async () => {
    function App({ showTrigger = true }: { showTrigger?: boolean }) {
      return (
        <Tooltip.Root>
          {showTrigger && (
            <Tooltip.Trigger delay={0} closeDelay={1000}>
              Help
            </Tooltip.Trigger>
          )}
          <Tooltip.Portal>
            <Tooltip.Positioner side="bottom" sideOffset={20}>
              <Tooltip.Popup>Details</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      );
    }

    const { user, setProps } = await render(<App />);
    const trigger = screen.getByText('Help');

    await user.hover(trigger);
    const popup = await screen.findByText('Details');

    const listeners = trackListeners(document, 'mousemove');
    const rect = trigger.getBoundingClientRect();

    fireEvent.mouseLeave(trigger, {
      clientX: rect.left + rect.width / 2,
      clientY: rect.bottom,
      relatedTarget: popup,
    });
    expect(listeners.size).toBeGreaterThan(0);

    await setProps({ showTrigger: false });
    expect(listeners.size).toBe(0);
  });

  it('withdraws a pending hover request on leave even after a click', async () => {
    const onOpenChange = vi.fn();
    await render(
      <Tooltip.Root open={false} onOpenChange={onOpenChange}>
        <Tooltip.Trigger delay={0}>Help</Tooltip.Trigger>
      </Tooltip.Root>,
    );
    const trigger = screen.getByText('Help');

    enterWithMouse(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: 'trigger-hover' }),
    );
    fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
    fireEvent.click(trigger);
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    fireEvent.mouseLeave(trigger, { relatedTarget: document.body });
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: 'trigger-hover' }),
    );
  });

  describe('while the open delay is pending', () => {
    clock.withFakeTimers();

    function App() {
      return (
        <Tooltip.Root>
          <Tooltip.Trigger delay={100} closeDelay={500}>
            Help
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner>
              <Tooltip.Popup>Details</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>
      );
    }

    async function hoverFor(trigger: HTMLElement, pointerType: string, ms: number) {
      fireEvent.pointerEnter(trigger, { pointerType });
      fireEvent.mouseEnter(trigger);
      fireEvent.mouseMove(trigger);

      clock.tick(ms);
      await flushMicrotasks();
    }

    it('does not open after the pointer leaves, and opens once it rests on the trigger again', async () => {
      await render(<App />);
      const trigger = screen.getByText('Help');

      await hoverFor(trigger, 'mouse', 50);
      fireEvent.mouseLeave(trigger, { relatedTarget: document.body });

      clock.tick(100);
      await flushMicrotasks();
      expect(screen.queryByText('Details')).toBe(null);

      await hoverFor(trigger, 'mouse', 99);
      expect(screen.queryByText('Details')).toBe(null);

      clock.tick(1);
      await flushMicrotasks();
      expect(screen.queryByText('Details')).not.toBe(null);
    });

    it.each([
      { pointerType: 'mouse', name: 'opens for a mouse', opens: true },
      { pointerType: 'touch', name: 'does not open for a touch', opens: false },
    ])('$name that rests on the trigger', async ({ pointerType, opens }) => {
      await render(<App />);

      await hoverFor(screen.getByText('Help'), pointerType, 100);

      expect(screen.queryByText('Details') !== null).toBe(opens);
    });
  });

  it('opens from a shape inside an SVG trigger and closes when leaving the SVG', async () => {
    const { user } = await render(
      <Tooltip.Root>
        <Tooltip.Trigger render={<svg />} delay={0} closeDelay={0}>
          <circle data-testid="point" cx="10" cy="10" r="8" />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner>
            <Tooltip.Popup>Point</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );

    const point = screen.getByTestId('point');
    await user.hover(point);
    expect(await screen.findByText('Point')).toBeVisible();
    await user.unhover(point);
    await waitFor(() => expect(screen.queryByText('Point')).toBe(null));
  });

  it('opens when the rendered trigger element has its own id', async () => {
    const { user } = await render(
      <Tooltip.Root>
        <Tooltip.Trigger
          delay={0}
          closeDelay={0}
          render={<button id="custom-button" data-testid="trigger" type="button" />}
        >
          Trigger
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner>
            <Tooltip.Popup data-testid="popup">Content</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );

    const trigger = screen.getByTestId('trigger');

    expect(trigger).toHaveAttribute('id', 'custom-button');

    await user.hover(trigger);

    await waitFor(() => {
      expect(screen.getByTestId('popup')).not.toBe(null);
    });
    expect(trigger).toHaveAttribute('data-popup-open');
  });

  it.skipIf(isJSDOM)(
    'opens on delayed hover when rendered as a disabled toolbar button',
    async () => {
      const { user } = await render(
        <Toolbar.Root>
          <Tooltip.Root>
            <Tooltip.Trigger delay={20} render={<Toolbar.Button disabled data-testid="trigger" />}>
              Push
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup data-testid="popup">Nothing to push</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Toolbar.Root>,
      );

      const trigger = screen.getByTestId('trigger');

      expect(trigger).not.toHaveAttribute('disabled');
      expect(trigger).toHaveAttribute('aria-disabled', 'true');

      await user.hover(trigger);

      await waitFor(() => {
        expect(screen.getByTestId('popup')).not.toBe(null);
      });
    },
  );

  it.skipIf(isJSDOM)(
    'keeps a focused tooltip open on window blur but closes on a real focus transfer',
    async () => {
      const { user } = await render(
        <React.Fragment>
          <Tooltip.Root>
            <Tooltip.Trigger>Help</Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Positioner>
                <Tooltip.Popup>Details</Tooltip.Popup>
              </Tooltip.Positioner>
            </Tooltip.Portal>
          </Tooltip.Root>
          <button type="button">Next</button>
        </React.Fragment>,
      );

      const trigger = screen.getByText('Help');
      await user.keyboard('{Tab}');
      expect(trigger).toHaveFocus();
      expect(await screen.findByText('Details')).toBeVisible();

      fireEvent.blur(trigger);
      fireEvent.blur(window);
      await act(() => wait(0));
      expect(trigger).toHaveFocus();
      expect(screen.getByText('Details')).toBeVisible();

      fireEvent.focus(window);
      fireEvent.focus(trigger);
      await user.keyboard('{Tab}');
      expect(screen.getByText('Next')).toHaveFocus();
      await waitFor(() => expect(screen.queryByText('Details')).toBe(null));
    },
  );

  describe('once the tooltip has unmounted', () => {
    it('stays closed when focus returns to the trigger after leaving the window', async () => {
      const { user } = await render(
        <Tooltip.Root>
          <Tooltip.Trigger>Trigger</Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Positioner>
              <Tooltip.Popup data-testid="popup">Content</Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        </Tooltip.Root>,
      );
      const trigger = screen.getByRole('button', { name: 'Trigger' });

      await user.keyboard('[Tab]');
      expect(trigger).toHaveFocus();
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });

      await user.keyboard('[Escape]');
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });

      // Leaving the window blurs the trigger, then the window, while the trigger stays the
      // active element; coming back focuses the window, then the trigger.
      fireEvent.blur(trigger);
      fireEvent.blur(window);
      fireEvent.focus(window);
      fireEvent.focus(trigger);
      await wait(50);

      expect(screen.queryByTestId('popup')).toBe(null);
    });

    it('does not request an open when its previously active trigger is hovered while the tooltip is open without a trigger', async () => {
      const onOpenChange = vi.fn();

      function App() {
        const [open, setOpen] = React.useState(false);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setOpen(true)}>
              Open externally
            </button>
            <Tooltip.Root
              open={open}
              onOpenChange={(nextOpen, eventDetails) => {
                onOpenChange(nextOpen, eventDetails);
                setOpen(nextOpen);
              }}
            >
              <Tooltip.Trigger delay={50}>Trigger</Tooltip.Trigger>
              <Tooltip.Trigger delay={50}>Other trigger</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Positioner>
                  <Tooltip.Popup data-testid="popup">Content</Tooltip.Popup>
                </Tooltip.Positioner>
              </Tooltip.Portal>
            </Tooltip.Root>
          </React.Fragment>
        );
      }

      const { user } = await render(<App />);
      const trigger = screen.getByRole('button', { name: 'Trigger' });

      await act(async () => {
        trigger.focus();
      });
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });
      await act(async () => {
        trigger.blur();
      });
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });

      await user.click(screen.getByRole('button', { name: 'Open externally' }));
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });
      // The opening transition ends on a later frame, which WebKit can run during the hover.
      await act(waitSingleFrame);
      expect(screen.getByTestId('popup')).not.toHaveAttribute('data-starting-style');
      onOpenChange.mockClear();

      await user.hover(trigger);
      await wait(100);

      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });
});
