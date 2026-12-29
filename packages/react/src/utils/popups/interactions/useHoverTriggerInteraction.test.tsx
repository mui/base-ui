import { vi, expect, it, describe, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, flushMicrotasks, render, screen } from '@mui/internal-test-utils';
import * as React from 'react';
import { isJSDOM } from '#test-utils';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import { useHoverPopupInteraction } from './useHoverPopupInteraction';
import { useHoverTriggerInteraction } from './useHoverTriggerInteraction';
import type { HoverTriggerOptions } from './hoverIntent';
import type { FloatingRootStore } from '../floating-root/FloatingRootStore';
import type { PopupInteractionStore } from '../types';
import { REASONS } from '../../../internals/reasons';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';

describe.skipIf(!isJSDOM)('useHoverTriggerInteraction', () => {
  it('blocks pointer events in the commit that turns on blockPointerEvents', async () => {
    function Popup({ context }: { context: ReturnType<typeof useFloating>['context'] }) {
      useHoverPopupInteraction(context.rootStore);

      return <div role="tooltip" ref={context.refs.setFloating} />;
    }

    function App() {
      const [open, setOpen] = React.useState(false);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({ open, onOpenChange: setOpen });

      const hoverProps = useHoverTriggerInteraction(context.rootStore, {
        blockPointerEvents: open,
        triggerElementRef,
      });

      return (
        <React.Fragment>
          <button
            {...hoverProps}
            ref={(node) => {
              refs.setReference(node);
              triggerElementRef.current = node;
            }}
          />
          {open && <Popup context={context} />}
        </React.Fragment>
      );
    }

    const { unmount } = render(<App />);

    fireEvent.mouseEnter(screen.getByRole('button'));
    await flushMicrotasks();

    expect(document.body.style.pointerEvents).toBe('none');
    expect(screen.getByRole('tooltip').style.pointerEvents).toBe('auto');

    unmount();
    expect(document.body.style.pointerEvents).toBe('');
  });

  it('keeps pointer events blocked for the second popup when the first one closes', async () => {
    function Popup({ context }: { context: ReturnType<typeof useFloating>['context'] }) {
      useHoverPopupInteraction(context.rootStore);

      return <div ref={context.refs.setFloating} />;
    }

    function App({ name }: { name: string }) {
      const [open, setOpen] = React.useState(false);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({ open, onOpenChange: setOpen });

      const hoverProps = useHoverTriggerInteraction(context.rootStore, {
        blockPointerEvents: true,
        triggerElementRef,
      });

      return (
        <React.Fragment>
          <button
            {...hoverProps}
            ref={(node) => {
              refs.setReference(node);
              triggerElementRef.current = node;
            }}
          >
            {name}
          </button>
          <button onClick={() => setOpen(false)}>Close {name}</button>
          {open && <Popup context={context} />}
        </React.Fragment>
      );
    }

    render(
      <React.Fragment>
        <App name="first" />
        <App name="second" />
      </React.Fragment>,
    );

    const first = screen.getByRole('button', { name: 'first' });
    const second = screen.getByRole('button', { name: 'second' });

    fireEvent.mouseEnter(first);
    await flushMicrotasks();
    expect(document.body.style.pointerEvents).toBe('none');
    expect(first.style.pointerEvents).toBe('auto');

    fireEvent.mouseEnter(second);
    await flushMicrotasks();
    expect(first.style.pointerEvents).toBe('');
    expect(second.style.pointerEvents).toBe('auto');

    fireEvent.click(screen.getByRole('button', { name: 'Close first' }));
    await flushMicrotasks();
    expect(document.body.style.pointerEvents).toBe('none');

    fireEvent.click(screen.getByRole('button', { name: 'Close second' }));
    await flushMicrotasks();
    expect(document.body.style.pointerEvents).toBe('');
  });

  it('does not treat child target as inactive when handlers are on a wrapper', async () => {
    const onOpenChange = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(true);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({
        open,
        onOpenChange(nextOpen, details) {
          onOpenChange(nextOpen, details);
          setOpen(nextOpen);
        },
      });

      const hoverProps = useHoverTriggerInteraction(context.rootStore, {
        mouseOnly: true,
        restMs: 100,
        triggerElementRef,
      });

      return (
        <React.Fragment>
          <div data-testid="wrapper" {...hoverProps}>
            <button
              data-testid="trigger"
              ref={(node) => {
                refs.setReference(node);
                triggerElementRef.current = node;
              }}
            />
          </div>
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </React.Fragment>
      );
    }

    render(<App />);

    const wrapper = screen.getByTestId('wrapper');
    const trigger = screen.getByTestId('trigger');

    fireEvent.pointerEnter(wrapper, { pointerType: 'mouse' });
    fireEvent.mouseEnter(wrapper);
    fireEvent.mouseMove(trigger, { movementX: 10, movementY: 0 });

    await flushMicrotasks();

    // Moving over the active trigger should not emit a redundant openchange.
    expect(onOpenChange).toHaveBeenCalledTimes(0);
    expect(screen.queryByRole('tooltip')).not.toBe(null);
  });

  it('does not treat a synthetic child target as inactive when the native path differs', async () => {
    const onOpenChange = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(true);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({
        open,
        onOpenChange(nextOpen, details) {
          onOpenChange(nextOpen, details);
          setOpen(nextOpen);
        },
      });

      const hoverProps = useHoverTriggerInteraction(context.rootStore, {
        mouseOnly: true,
        restMs: 100,
        triggerElementRef,
      });

      return (
        <React.Fragment>
          <div data-testid="wrapper" {...hoverProps}>
            <button
              data-testid="trigger"
              ref={(node) => {
                refs.setReference(node);
                triggerElementRef.current = node;
                if (node) {
                  context.rootStore.context.triggerElements.set('trigger', node);
                }
              }}
            >
              <span data-testid="child" />
            </button>
          </div>
          <button
            data-testid="other-trigger"
            ref={(node) => {
              if (node) {
                context.rootStore.context.triggerElements.set('other-trigger', node);
              }
            }}
          />
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </React.Fragment>
      );
    }

    render(<App />);

    const wrapper = screen.getByTestId('wrapper');
    const trigger = screen.getByTestId('trigger');
    const otherTrigger = screen.getByTestId('other-trigger');
    const child = screen.getByTestId('child');

    fireEvent.pointerEnter(wrapper, { pointerType: 'mouse' });
    // Entering the active trigger clears `blockMouseMove`, so a misclassified move would reopen.
    fireEvent.mouseEnter(trigger);

    const event = new MouseEvent('mousemove', { bubbles: true });
    Object.defineProperties(event, {
      // Deliberately skew the native path so `getTarget(nativeEvent)` resolves to another
      // registered trigger while React's synthetic `event.target` remains `child`.
      composedPath: {
        configurable: true,
        value: () => [otherTrigger, wrapper],
      },
      movementX: {
        configurable: true,
        value: 10,
      },
      movementY: {
        configurable: true,
        value: 0,
      },
    });

    fireEvent(child, event);

    await flushMicrotasks();

    expect(onOpenChange).toHaveBeenCalledTimes(0);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('treats disabled child trigger as inactive in wrapper fallback mode', async () => {
    const onOpenChange = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(true);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({
        open,
        onOpenChange(nextOpen, details) {
          onOpenChange(nextOpen, details);
          setOpen(nextOpen);
        },
      });

      const hoverProps = useHoverTriggerInteraction(context.rootStore, {
        mouseOnly: true,
        restMs: 100,
        triggerElementRef,
      });

      return (
        <React.Fragment>
          <button
            data-testid="active-trigger"
            ref={(node) => {
              refs.setReference(node);
              triggerElementRef.current = node;
            }}
          />
          <div data-testid="inactive-wrapper" {...hoverProps}>
            <button
              data-testid="disabled-trigger"
              data-trigger-disabled
              ref={(node) => {
                if (node) {
                  context.rootStore.context.triggerElements.set('disabled-trigger', node);
                }
              }}
            />
          </div>
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </React.Fragment>
      );
    }

    render(<App />);

    const activeTrigger = screen.getByTestId('active-trigger');
    const wrapper = screen.getByTestId('inactive-wrapper');
    const disabledTrigger = screen.getByTestId('disabled-trigger');

    fireEvent.pointerEnter(activeTrigger, { pointerType: 'mouse' });
    fireEvent.mouseEnter(activeTrigger);
    fireEvent.pointerEnter(wrapper, { pointerType: 'mouse' });
    fireEvent.mouseMove(disabledTrigger, { movementX: 10, movementY: 0 });

    await flushMicrotasks();

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('tooltip')).not.toBe(null);
  });

  it('reopens immediately for same trigger in delegated wrapper mode during close transition', async () => {
    const onOpenChange = vi.fn();
    let closeFromHover: (() => void) | null = null;

    function App() {
      const [open, setOpen] = React.useState(true);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({
        open,
        onOpenChange(nextOpen, details) {
          onOpenChange(nextOpen, details);
          setOpen(nextOpen);
        },
      });

      closeFromHover = () => {
        context.rootStore.setOpen(
          false,
          createChangeEventDetails(REASONS.triggerHover, new MouseEvent('mouseleave')),
        );
      };

      // Simulate active close transition lifecycle while closed.
      (
        (context.rootStore as FloatingRootStore).state as {
          transitionStatus?: 'ending' | undefined;
        }
      ).transitionStatus = open ? undefined : 'ending';

      const hoverProps = useHoverTriggerInteraction(context.rootStore, {
        mouseOnly: true,
        delay: 500,
        triggerElementRef,
      });

      return (
        <React.Fragment>
          <div
            data-testid="wrapper"
            {...hoverProps}
            ref={(node) => {
              triggerElementRef.current = node;
            }}
          >
            <button
              data-testid="trigger"
              ref={(node) => {
                refs.setReference(node);
              }}
            />
          </div>
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </React.Fragment>
      );
    }

    render(<App />);

    const wrapper = screen.getByTestId('wrapper');
    await flushMicrotasks();

    await act(async () => {
      closeFromHover?.();
    });

    await flushMicrotasks();
    expect(screen.queryByRole('tooltip')).toBe(null);

    fireEvent.pointerEnter(wrapper, { pointerType: 'mouse' });
    fireEvent.mouseEnter(wrapper);

    await flushMicrotasks();

    // Close from hover + immediate reopen without waiting open delay.
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange.mock.calls[1][0]).toBe(true);
    expect(screen.queryByRole('tooltip')).not.toBe(null);
  });

  describe('hover semantics', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function App(props: HoverTriggerOptions) {
      const [open, setOpen] = React.useState(false);
      const triggerElementRef = React.useRef<Element | null>(null);
      const { refs, context } = useFloating({ open, onOpenChange: setOpen });
      const referenceProps = useHoverTriggerInteraction(context.rootStore, {
        triggerElementRef,
        ...props,
      });
      useHoverPopupInteraction(context.rootStore);

      return (
        <React.Fragment>
          <button
            {...referenceProps}
            ref={(node) => {
              refs.setReference(node);
              triggerElementRef.current = node;
            }}
          />
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </React.Fragment>
      );
    }

    it('opens on mouseenter', async () => {
      render(<App />);

      fireEvent.mouseEnter(screen.getByRole('button'));

      expect(screen.getByRole('tooltip')).toBeInTheDocument();
      await flushMicrotasks();
    });

    it('closes on mouseleave', () => {
      render(<App />);

      fireEvent.mouseEnter(screen.getByRole('button'));
      fireEvent.mouseLeave(screen.getByRole('button'));

      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('closes when the pointer moves onto the floating element with disableSafePolygon', async () => {
      render(<App disableSafePolygon />);

      fireEvent.mouseEnter(screen.getByRole('button'));
      await flushMicrotasks();

      fireEvent(
        screen.getByRole('button'),
        new MouseEvent('mouseleave', { relatedTarget: screen.getByRole('tooltip') }),
      );

      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    describe('prop: delay', () => {
      it('open', async () => {
        render(<App delay={500} />);

        fireEvent.mouseEnter(screen.getByRole('button'));

        await act(async () => {
          vi.advanceTimersByTime(499);
        });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

        await act(async () => {
          vi.advanceTimersByTime(1);
        });

        expect(screen.getByRole('tooltip')).toBeInTheDocument();
      });

      it.each([
        { name: 'during the delay', previousHover: false },
        { name: 'during the delay, after a hover too short to open it', previousHover: true },
      ])('still opens when the parent ignores a focus open $name', async ({ previousHover }) => {
        let store!: PopupInteractionStore;

        function ControlledApp() {
          const [open, setOpen] = React.useState(false);
          const triggerElementRef = React.useRef<Element | null>(null);
          const { refs, context } = useFloating({
            open,
            onOpenChange(nextOpen, details) {
              if (details.reason !== REASONS.triggerFocus) {
                setOpen(nextOpen);
              }
            },
          });
          store = context.rootStore;
          const hoverProps = useHoverTriggerInteraction(store, {
            delay: 500,
            closeDelay: 500,
            disableSafePolygon: true,
            triggerElementRef,
          });
          useHoverPopupInteraction(store);

          return (
            <React.Fragment>
              <button
                {...hoverProps}
                ref={(node) => {
                  refs.setReference(node);
                  triggerElementRef.current = node;
                }}
              />
              {open && <div role="tooltip" ref={refs.setFloating} />}
            </React.Fragment>
          );
        }

        render(<ControlledApp />);
        const trigger = screen.getByRole('button');
        if (previousHover) {
          fireEvent.mouseEnter(trigger);
          fireEvent.mouseLeave(trigger);
        }
        fireEvent.mouseEnter(trigger);
        await act(async () => {
          store.setOpen(
            true,
            createChangeEventDetails(REASONS.triggerFocus, new FocusEvent('focusin'), trigger),
          );
        });
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

        await act(async () => {
          vi.advanceTimersByTime(500);
        });
        expect(screen.getByRole('tooltip')).toBeInTheDocument();
      });

      it('close', async () => {
        render(<App closeDelay={500} />);

        fireEvent.mouseEnter(screen.getByRole('button'));
        fireEvent.mouseLeave(screen.getByRole('button'));

        await act(async () => {
          vi.advanceTimersByTime(499);
        });

        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        await act(async () => {
          vi.advanceTimersByTime(1);
        });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      });

      it('open with close 0', async () => {
        render(<App delay={500} />);

        fireEvent.mouseEnter(screen.getByRole('button'));

        await act(async () => {
          vi.advanceTimersByTime(499);
        });

        fireEvent.mouseLeave(screen.getByRole('button'));

        await act(async () => {
          vi.advanceTimersByTime(1);
        });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      });

      it('restMs + nullish open delay should respect restMs', async () => {
        render(<App restMs={100} closeDelay={100} />);

        fireEvent.mouseEnter(screen.getByRole('button'));

        await act(async () => {
          vi.advanceTimersByTime(99);
        });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      });
    });

    it('restMs', async () => {
      render(<App restMs={100} />);

      const button = screen.getByRole('button');

      const originalDispatchEvent = button.dispatchEvent;
      const spy = vi.spyOn(button, 'dispatchEvent').mockImplementation((event) => {
        // The smallest movement that isn't minor.
        Object.defineProperty(event, 'movementX', { value: 1 });
        Object.defineProperty(event, 'movementY', { value: 1 });
        return originalDispatchEvent.call(button, event);
      });

      fireEvent.mouseEnter(button);
      fireEvent.mouseMove(button);

      await act(async () => {
        vi.advanceTimersByTime(99);
      });

      fireEvent.mouseMove(button);

      await act(async () => {
        vi.advanceTimersByTime(1);
      });

      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      fireEvent.mouseMove(button);

      await act(async () => {
        vi.advanceTimersByTime(100);
      });

      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      spy.mockRestore();
    });

    it.each([
      { name: 'delay', options: { delay: 100 } },
      { name: 'restMs', options: { restMs: 100 } },
    ])('does not open when it is disabled during $name', async ({ options }) => {
      const { rerender } = render(<App {...options} />);
      const button = screen.getByRole('button');
      const hover = async () => {
        fireEvent.mouseEnter(button);
        fireEvent.mouseMove(button);
        await act(async () => {
          vi.advanceTimersByTime(99);
        });
      };

      await hover();
      rerender(<App {...options} enabled={false} />);
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      rerender(<App {...options} />);
      await hover();
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });

    it('restMs does not reset timer for minor mouse movement', async () => {
      render(<App restMs={100} />);

      const button = screen.getByRole('button');

      const originalDispatchEvent = button.dispatchEvent;
      const spy = vi.spyOn(button, 'dispatchEvent').mockImplementation((event) => {
        Object.defineProperty(event, 'movementX', { value: 1 });
        Object.defineProperty(event, 'movementY', { value: 0 });
        return originalDispatchEvent.call(button, event);
      });

      fireEvent.mouseEnter(button);
      fireEvent.mouseMove(button);

      await act(async () => {
        vi.advanceTimersByTime(99);
      });

      fireEvent.mouseMove(button);

      await act(async () => {
        vi.advanceTimersByTime(1);
      });

      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      spy.mockRestore();
    });

    it('restMs opens at once for a touch', async () => {
      render(<App restMs={100} />);
      const button = screen.getByRole('button');

      fireEvent.pointerEnter(button, { pointerType: 'touch' });
      fireEvent.mouseEnter(button);
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      fireEvent.mouseMove(button);
      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      await flushMicrotasks();
    });

    it.each([
      { name: 'opens after restMs while the trigger is enabled', enabled: true, open: true },
      { name: 'does not open when the trigger is disabled under the pointer', enabled: false },
    ])('$name', async ({ enabled, open = false }) => {
      const { rerender } = render(<App restMs={100} />);
      const button = screen.getByRole('button');
      fireEvent.mouseEnter(button);

      rerender(<App restMs={100} enabled={enabled} />);
      fireEvent.mouseMove(button);

      await act(async () => {
        vi.advanceTimersByTime(100);
      });

      expect(screen.queryByRole('tooltip') !== null).toBe(open);
    });

    it('restMs starts over when the pointer returns to the trigger', async () => {
      render(<App restMs={100} />);
      const button = screen.getByRole('button');

      const move = () => {
        const event = new MouseEvent('mousemove', { bubbles: true });
        Object.defineProperty(event, 'movementX', { value: 1 });
        Object.defineProperty(event, 'movementY', { value: 0 });

        fireEvent(button, event);
      };

      fireEvent.mouseEnter(button);
      move();

      await act(async () => {
        vi.advanceTimersByTime(50);
      });

      fireEvent.mouseLeave(button);
      fireEvent.mouseEnter(button);
      move();

      await act(async () => {
        vi.advanceTimersByTime(99);
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });

    it.each([
      { name: 'waits for the close delay for a mouse', pointerType: 'mouse', open: true },
      { name: 'closes without the close delay for a touch', pointerType: 'touch', open: false },
    ])('$name', async ({ pointerType, open }) => {
      render(<App closeDelay={100} />);
      const button = screen.getByRole('button');

      fireEvent.pointerEnter(button, { pointerType });
      fireEvent.mouseEnter(button);
      await flushMicrotasks();
      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      fireEvent.mouseLeave(button);
      await flushMicrotasks();

      expect(screen.queryByRole('tooltip') !== null).toBe(open);
    });

    it('stays open when a touch moves onto the floating element with disableSafePolygon', async () => {
      render(<App disableSafePolygon />);
      const button = screen.getByRole('button');

      fireEvent.pointerEnter(button, { pointerType: 'touch' });
      fireEvent.mouseEnter(button);
      await flushMicrotasks();

      fireEvent.mouseLeave(button, { relatedTarget: screen.getByRole('tooltip') });
      await flushMicrotasks();
      expect(screen.getByRole('tooltip')).toBeInTheDocument();

      fireEvent.mouseLeave(button, { relatedTarget: document.body });
      await flushMicrotasks();
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    describe('while the pointer travels to the popup', () => {
      async function leaveTowardPopup(props: HoverTriggerOptions) {
        const view = render(<App {...props} />);
        const button = screen.getByRole('button');

        fireEvent.mouseEnter(button);
        await flushMicrotasks();

        button.getBoundingClientRect = () => new DOMRect(0, 0, 100, 30);
        screen.getByRole('tooltip').getBoundingClientRect = () => new DOMRect(-50, 50, 200, 60);

        // Past the corner of the trigger, where the safe polygon gives the pointer 40ms to move on.
        fireEvent.mouseLeave(button, { clientX: 101, clientY: 30 });

        return view;
      }

      it('uses the latest close delay', async () => {
        const { rerender } = await leaveTowardPopup({ closeDelay: 0 });

        rerender(<App closeDelay={100} />);

        await act(async () => {
          vi.advanceTimersByTime(139);
        });
        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        await act(async () => {
          vi.advanceTimersByTime(1);
        });
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      });

      it.each([
        { name: 'closes while the trigger is enabled', enabled: true, open: false },
        { name: 'stays open once the trigger is disabled', enabled: false, open: true },
      ])('$name', async ({ enabled, open }) => {
        const { rerender } = await leaveTowardPopup({ enabled: true });

        rerender(<App enabled={enabled} />);
        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        await act(async () => {
          vi.advanceTimersByTime(40);
        });

        expect(screen.queryByRole('tooltip') !== null).toBe(open);
      });
    });

    it('reports the hover reason', async () => {
      const reasons: string[] = [];

      function ReasonApp() {
        const [open, setOpen] = React.useState(false);
        const triggerElementRef = React.useRef<Element | null>(null);
        const { refs, context } = useFloating({
          open,
          onOpenChange(nextOpen, details) {
            reasons.push(details.reason);
            setOpen(nextOpen);
          },
        });
        const referenceProps = useHoverTriggerInteraction(context.rootStore, {
          triggerElementRef,
        });

        return (
          <React.Fragment>
            <button
              {...referenceProps}
              ref={(node) => {
                refs.setReference(node);
                triggerElementRef.current = node;
              }}
            />
            {open && <div role="tooltip" ref={refs.setFloating} />}
          </React.Fragment>
        );
      }

      render(<ReasonApp />);
      const button = screen.getByRole('button');
      fireEvent.mouseEnter(button);
      await flushMicrotasks();
      fireEvent.mouseLeave(button);

      expect(reasons).toEqual([REASONS.triggerHover, REASONS.triggerHover]);
    });
  });
});
