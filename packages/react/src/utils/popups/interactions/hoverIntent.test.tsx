import { vi, expect, describe, it, beforeEach, afterEach, onTestFinished } from 'vitest';
import { act, fireEvent, flushMicrotasks, render, screen, waitFor } from '@mui/internal-test-utils';
import * as React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Popover } from '@base-ui/react/popover';
import { createRenderer, enterWithMouse, isJSDOM } from '#test-utils';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import { PopupTreeContext, PopupTreeNode } from '../tree/PopupTree';
import { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import { useHoverTriggerInteraction } from './useHoverTriggerInteraction';

describe.skipIf(!isJSDOM)('hoverIntent popup handlers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function App(props: { closeDelay?: number; nodeId?: string }) {
    const [open, setOpen] = React.useState(false);
    const triggerElementRef = React.useRef<Element | null>(null);
    const { refs, context } = useFloating({ open, onOpenChange: setOpen, nodeId: props.nodeId });
    const referenceProps = useHoverTriggerInteraction(context.rootStore, triggerElementRef, {
      closeDelay: props.closeDelay,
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

  it('closes after the close delay when the pointer leaves the floating element', async () => {
    render(<App closeDelay={100} />);

    const button = screen.getByRole('button');
    fireEvent.mouseEnter(button);
    await flushMicrotasks();

    const tooltip = screen.getByRole('tooltip');
    fireEvent(button, new MouseEvent('mouseleave', { relatedTarget: tooltip }));
    fireEvent.mouseEnter(tooltip);
    fireEvent.mouseLeave(tooltip);

    await act(async () => {
      vi.advanceTimersByTime(99);
    });

    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('keeps the popup open when the floating element is entered before closeDelay elapses', async () => {
    render(<App closeDelay={500} />);

    const button = screen.getByRole('button');
    fireEvent.mouseEnter(button);
    await flushMicrotasks();

    const tooltip = screen.getByRole('tooltip');
    fireEvent(button, new MouseEvent('mouseleave', { relatedTarget: tooltip }));

    await act(async () => {
      vi.advanceTimersByTime(499);
    });

    fireEvent.mouseEnter(tooltip);

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.mouseLeave(tooltip);

    await act(async () => {
      vi.advanceTimersByTime(499);
    });

    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it.each([
    { childState: 'open', childOpen: true },
    { childState: 'closed', childOpen: false },
  ])(
    'keeps the popup open when the pointer leaves it for the floating element of a $childState descendant',
    async ({ childOpen }) => {
      const tree = new PopupTreeRegistry();
      const childFloating = document.createElement('div');
      document.body.appendChild(childFloating);
      onTestFinished(() => childFloating.remove());
      tree.addNode({
        id: 'child',
        parentId: 'root',
        context: {
          open: childOpen,
          elements: { floating: childFloating, domReference: null },
          rootStore: { context: {} },
        },
      });

      render(
        <PopupTreeContext.Provider value={tree}>
          <App closeDelay={100} nodeId="root" />
        </PopupTreeContext.Provider>,
      );

      const button = screen.getByRole('button');
      fireEvent.mouseEnter(button);
      await flushMicrotasks();

      const tooltip = screen.getByRole('tooltip');
      fireEvent(button, new MouseEvent('mouseleave', { relatedTarget: tooltip }));
      fireEvent.mouseEnter(tooltip);
      fireEvent.mouseLeave(tooltip, { relatedTarget: childFloating });

      await act(async () => {
        vi.advanceTimersByTime(200);
      });

      expect(screen.getByRole('tooltip')).toBeInTheDocument();
    },
  );

  it.each([
    { name: 'stays open', childOpen: true },
    { name: 'closes', childOpen: false },
  ])(
    'uses the node it renders in for a popup without its own node, and $name on leave',
    async ({ childOpen }) => {
      const tree = new PopupTreeRegistry();
      tree.addNode({
        id: 'child',
        parentId: 'root',
        context: {
          open: childOpen,
          elements: { floating: null, domReference: null },
          rootStore: { context: {} },
        },
      });

      render(
        <PopupTreeContext.Provider value={tree}>
          <PopupTreeNode id="root">
            <App closeDelay={100} />
          </PopupTreeNode>
        </PopupTreeContext.Provider>,
      );

      const button = screen.getByRole('button');
      fireEvent.mouseEnter(button);
      await flushMicrotasks();

      const tooltip = screen.getByRole('tooltip');
      fireEvent(button, new MouseEvent('mouseleave', { relatedTarget: tooltip }));
      fireEvent.mouseEnter(tooltip);
      fireEvent.mouseLeave(tooltip, { relatedTarget: document.body });

      await act(async () => {
        vi.advanceTimersByTime(200);
      });

      expect(screen.queryByRole('tooltip') != null).toBe(childOpen);
    },
  );

  it.each([
    { name: 'non-interactive popup content', targetTestId: 'content' },
    { name: 'an ordinary button in the popup', targetTestId: 'action' },
    { name: 'a button in the popup with aria-haspopup="false"', targetTestId: 'no-popup' },
  ])(
    'closes on leave after pressing $name inside an interactive ancestor with aria-haspopup',
    async ({ targetTestId }) => {
      function InlineApp() {
        const [open, setOpen] = React.useState(false);
        const triggerElementRef = React.useRef<Element | null>(null);
        const { refs, context } = useFloating({ open, onOpenChange: setOpen });
        const referenceProps = useHoverTriggerInteraction(context.rootStore, triggerElementRef, {
          closeDelay: 100,
        });

        return (
          <div tabIndex={0} aria-haspopup="dialog">
            <button
              type="button"
              data-testid="trigger"
              {...referenceProps}
              ref={(node) => {
                refs.setReference(node);
                triggerElementRef.current = node;
              }}
            />
            {open && (
              <div role="tooltip" ref={refs.setFloating}>
                <span data-testid="content">content</span>
                <button type="button" data-testid="action">
                  action
                </button>
                <button type="button" data-testid="no-popup" aria-haspopup="false">
                  no popup
                </button>
              </div>
            )}
          </div>
        );
      }

      render(<InlineApp />);

      const button = screen.getByTestId('trigger');
      fireEvent.mouseEnter(button);
      await flushMicrotasks();

      const tooltip = screen.getByRole('tooltip');
      fireEvent(button, new MouseEvent('mouseleave', { relatedTarget: tooltip }));
      fireEvent.mouseEnter(tooltip);
      fireEvent.pointerDown(screen.getByTestId(targetTestId));
      fireEvent.mouseLeave(tooltip);

      await act(async () => {
        vi.advanceTimersByTime(100);
      });

      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    },
  );
});

describe('hoverIntent triggers', () => {
  const { render: renderAsync } = createRenderer();

  // Each trigger leaves for the page, whose events the safe polygon also needs to close.
  function leaveWithMouse(element: HTMLElement) {
    fireEvent.mouseLeave(element, { relatedTarget: document.body });
    fireEvent.mouseMove(document.body, { clientX: 500, clientY: 500 });
  }

  describe.each([
    { name: 'Menu', Parts: Menu as unknown as typeof Popover },
    { name: 'Popover', Parts: Popover },
  ])('of a $name', ({ Parts }) => {
    function Test(props: {
      onOpenChange?: Popover.Root.Props['onOpenChange'];
      trigger?: Partial<Popover.Trigger.Props>;
      second?: Partial<Popover.Trigger.Props>;
      sideOffset?: number;
    }) {
      return (
        <Parts.Root modal={false} onOpenChange={props.onOpenChange}>
          <Parts.Trigger data-testid="first" openOnHover delay={0} {...props.trigger} />
          {props.second && (
            <Parts.Trigger data-testid="second" openOnHover delay={0} {...props.second} />
          )}
          <Parts.Portal>
            <Parts.Positioner sideOffset={props.sideOffset}>
              <Parts.Popup data-testid="popup" style={{ width: 100, height: 50 }} />
            </Parts.Positioner>
          </Parts.Portal>
        </Parts.Root>
      );
    }

    it('closes on leave when the trigger renders another element once open', async () => {
      await renderAsync(
        <Test
          trigger={{
            render: (triggerProps, state) => (
              <button type="button" {...triggerProps} key={String(state.open)} />
            ),
          }}
        />,
      );
      const closedTrigger = screen.getByTestId('first');
      enterWithMouse(closedTrigger);
      await waitFor(() => {
        expect(screen.queryByTestId('popup')).not.toBe(null);
      });
      expect(screen.getByTestId('first')).not.toBe(closedTrigger);

      enterWithMouse(screen.getByTestId('first'));
      leaveWithMouse(screen.getByTestId('first'));

      await waitFor(() => {
        expect(screen.queryByTestId('popup')).toBe(null);
      });
      expect(document.body.style.pointerEvents).toBe('');
    });

    it.skipIf(isJSDOM)(
      'closes on leave after a switch to another trigger is canceled',
      async () => {
        const onOpenChange = vi.fn<NonNullable<Popover.Root.Props['onOpenChange']>>(
          (open, eventDetails) => {
            if (open && eventDetails.trigger === screen.getByTestId('second')) {
              eventDetails.cancel();
            }
          },
        );
        // The second trigger is on the way from the first to the popup.
        const box = { position: 'fixed', left: 0, width: 100, height: 30 } as const;
        await renderAsync(
          <Test
            onOpenChange={onOpenChange}
            trigger={{ style: { ...box, top: 0 } }}
            second={{ style: { ...box, top: 60 } }}
            sideOffset={120}
          />,
        );
        const first = screen.getByTestId('first');
        const second = screen.getByTestId('second');
        enterWithMouse(first);
        await waitFor(() => {
          expect(screen.queryByTestId('popup')).not.toBe(null);
        });
        await waitFor(() => {
          expect(screen.getByTestId('popup').getBoundingClientRect().top).toBe(150);
        });

        fireEvent.mouseLeave(first, { relatedTarget: document.body, clientX: 50, clientY: 30 });
        fireEvent.pointerEnter(second, { pointerType: 'mouse' });
        fireEvent.mouseEnter(second, { clientX: 50, clientY: 60 });
        expect(onOpenChange).toHaveBeenCalledTimes(2);
        expect(onOpenChange.mock.lastCall?.[1].isCanceled).toBe(true);
        expect(first).toHaveAttribute('data-popup-open');
        leaveWithMouse(second);

        await waitFor(() => {
          expect(screen.queryByTestId('popup')).toBe(null);
        });
      },
    );
  });

  it.each([
    { name: 'is disabled', second: { disabled: true } },
    { name: 'stops opening on hover', second: { openOnHover: false } },
    { name: 'unmounts', second: undefined },
  ])('keeps the page blocked for the open trigger when another trigger $name', async (testCase) => {
    function Test(props: { second?: Partial<Menu.Trigger.Props> | undefined }) {
      return (
        <Menu.Root modal={false}>
          <Menu.Trigger data-testid="first" openOnHover delay={0} />
          {props.second && <Menu.Trigger openOnHover delay={0} {...props.second} />}
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup data-testid="popup" />
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }

    const { rerender } = await renderAsync(<Test second={{}} />);
    enterWithMouse(screen.getByTestId('first'));
    await waitFor(() => {
      expect(document.body.style.pointerEvents).toBe('none');
    });

    await rerender(<Test second={testCase.second} />);

    expect(document.body.style.pointerEvents).toBe('none');
  });
});
