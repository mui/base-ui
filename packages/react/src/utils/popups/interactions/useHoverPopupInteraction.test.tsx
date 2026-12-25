import { vi, expect, describe, it, beforeEach, afterEach, onTestFinished } from 'vitest';
import { act, fireEvent, flushMicrotasks, render, screen } from '@mui/internal-test-utils';
import * as React from 'react';
import { isJSDOM } from '#test-utils';
import { useFloating } from '../../../../test/floating-ui-tests/useFloating';
import { PopupTreeContext, PopupTreeNode } from '../tree/PopupTree';
import { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import { useHoverPopupInteraction } from './useHoverPopupInteraction';
import { useHoverTriggerInteraction } from './useHoverTriggerInteraction';

describe.skipIf(!isJSDOM)('useHoverPopupInteraction', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function App(props: {
    closeDelay?: number;
    disableSafePolygon?: boolean;
    nodeId?: string;
    popupEnabled?: boolean;
  }) {
    const [open, setOpen] = React.useState(false);
    const triggerElementRef = React.useRef<Element | null>(null);
    const { refs, context } = useFloating({ open, onOpenChange: setOpen, nodeId: props.nodeId });
    const referenceProps = useHoverTriggerInteraction(context.rootStore, {
      triggerElementRef,
      closeDelay: props.closeDelay,
      disableSafePolygon: props.disableSafePolygon,
    });

    useHoverPopupInteraction(context.rootStore, {
      closeDelay: props.closeDelay,
      enabled: props.popupEnabled,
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
    // Without the safe polygon, leaving the trigger always starts the close delay.
    render(<App closeDelay={500} disableSafePolygon />);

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

  it('closes after the close delay when the pointer enters a floating element that cannot be hovered', async () => {
    render(<App closeDelay={500} disableSafePolygon popupEnabled={false} />);

    const button = screen.getByRole('button');
    fireEvent.mouseEnter(button);
    await flushMicrotasks();

    const tooltip = screen.getByRole('tooltip');

    fireEvent.mouseLeave(button, { relatedTarget: tooltip });
    fireEvent.mouseEnter(tooltip);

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

  it('follows an open popup that moves to another tree', async () => {
    const otherTree = new PopupTreeRegistry();
    const childFloating = document.createElement('div');

    document.body.appendChild(childFloating);
    onTestFinished(() => childFloating.remove());

    otherTree.addNode({
      id: 'child',
      parentId: 'root',
      context: {
        open: false,
        elements: { floating: childFloating, domReference: null },
        rootStore: { context: {} },
      },
    });

    const renderIn = (tree: PopupTreeRegistry) => (
      <PopupTreeContext.Provider value={tree}>
        <App closeDelay={100} nodeId="root" />
      </PopupTreeContext.Provider>
    );

    const { rerender } = render(renderIn(new PopupTreeRegistry()));

    fireEvent.mouseEnter(screen.getByRole('button'));
    await flushMicrotasks();

    const tooltip = screen.getByRole('tooltip');
    fireEvent.mouseEnter(tooltip);

    rerender(renderIn(otherTree));
    fireEvent.mouseLeave(tooltip, { relatedTarget: childFloating });

    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole('tooltip')).toBeInTheDocument();

    fireEvent.mouseLeave(tooltip, { relatedTarget: document.body });

    await act(async () => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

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
  ])(
    'closes on leave after pressing $name inside an interactive ancestor with aria-haspopup',
    async ({ targetTestId }) => {
      function InlineApp() {
        const [open, setOpen] = React.useState(false);
        const triggerElementRef = React.useRef<Element | null>(null);
        const { refs, context } = useFloating({ open, onOpenChange: setOpen });
        const referenceProps = useHoverTriggerInteraction(context.rootStore, {
          triggerElementRef,
          closeDelay: 100,
        });
        useHoverPopupInteraction(context.rootStore, { closeDelay: 100 });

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
