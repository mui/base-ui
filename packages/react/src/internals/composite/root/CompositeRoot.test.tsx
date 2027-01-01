import { expect, vi, describe, it } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM } from '#test-utils';
import { DirectionProvider } from '../../../direction-provider';
import { CompositeItem } from '../item/CompositeItem';
import type { CompositeMetadata } from '../list/CompositeList';
import { useCompositeListItem } from '../list/useCompositeListItem';
import { CompositeRoot } from './CompositeRoot';
import { gridNavigation } from './gridNavigation';

const threeColsGrid = gridNavigation({ cols: 3 });

describe('Composite', () => {
  const { render } = createRenderer();
  const gridItems = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  function IndexedItem(props: {
    index: number;
    active?: boolean;
    disabled?: boolean;
    testId: string;
  }) {
    const { ref } = useCompositeListItem({ index: props.index });
    return (
      <div
        ref={ref}
        data-testid={props.testId}
        data-composite-item-active={props.active ? '' : undefined}
        aria-disabled={props.disabled || undefined}
      />
    );
  }

  function TestGridItems() {
    return (
      <React.Fragment>
        {gridItems.map((i) => (
          <CompositeItem key={i} data-testid={i}>
            {i}
          </CompositeItem>
        ))}
      </React.Fragment>
    );
  }

  describe('list', () => {
    it('does not add aria-orientation when orientation is set', async () => {
      const { container } = await render(
        <CompositeRoot orientation="horizontal">
          <CompositeItem>1</CompositeItem>
          <CompositeItem>2</CompositeItem>
        </CompositeRoot>,
      );

      expect(container.firstElementChild as HTMLElement).not.toHaveAttribute('aria-orientation');
    });

    it('controlled mode', async () => {
      function App() {
        const [highlightedIndex, setHighlightedIndex] = React.useState(0);
        return (
          <CompositeRoot
            highlightedIndex={highlightedIndex}
            onHighlightedIndexChange={setHighlightedIndex}
          >
            <CompositeItem data-testid="1">1</CompositeItem>
            <CompositeItem data-testid="2">2</CompositeItem>
            <CompositeItem data-testid="3">3</CompositeItem>
          </CompositeRoot>
        );
      }

      await render(<App />);

      const item1 = screen.getByTestId('1');
      const item2 = screen.getByTestId('2');
      const item3 = screen.getByTestId('3');

      act(() => item1.focus());

      expect(item1).toHaveAttribute('tabindex', '0');

      fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item2).toHaveAttribute('tabindex', '0');
      expect(item2).toHaveFocus();

      fireEvent.keyDown(item2, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item3).toHaveAttribute('tabindex', '0');
      expect(item3).toHaveFocus();

      fireEvent.keyDown(item3, { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(item2).toHaveAttribute('tabindex', '0');
      expect(item2).toHaveFocus();

      fireEvent.keyDown(item2, { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(item1).toHaveAttribute('tabindex', '0');
      expect(item1).toHaveFocus();
    });

    it('uncontrolled mode', async () => {
      await render(
        <CompositeRoot>
          <CompositeItem data-testid="1">1</CompositeItem>
          <CompositeItem data-testid="2">2</CompositeItem>
          <CompositeItem data-testid="3">3</CompositeItem>
        </CompositeRoot>,
      );

      const item1 = screen.getByTestId('1');
      const item2 = screen.getByTestId('2');
      const item3 = screen.getByTestId('3');

      act(() => item1.focus());

      fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item2).toHaveAttribute('tabindex', '0');
      expect(item2).toHaveFocus();

      fireEvent.keyDown(item2, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item3).toHaveAttribute('tabindex', '0');
      expect(item3).toHaveFocus();

      fireEvent.keyDown(item3, { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(item2).toHaveAttribute('tabindex', '0');
      expect(item2).toHaveFocus();

      fireEvent.keyDown(item2, { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(item1).toHaveAttribute('tabindex', '0');
      expect(item1).toHaveFocus();
    });

    it('uses an active item explicit index as the initial highlighted index', async () => {
      const onHighlightedIndexChange = vi.fn();

      await render(
        <CompositeRoot highlightedIndex={0} onHighlightedIndexChange={onHighlightedIndexChange}>
          <IndexedItem testId="two" index={2} active />
          <IndexedItem testId="zero" index={0} />
          <IndexedItem testId="one" index={1} />
        </CompositeRoot>,
        { strict: false },
      );

      expect(onHighlightedIndexChange).toHaveBeenCalledWith(2);
    });

    // Portaled children still bubble React events to the root, but they aren't part of it.
    it('ignores focus and arrow keys from children portaled outside the root', async () => {
      await render(
        <CompositeRoot>
          <CompositeItem data-testid="1">1</CompositeItem>
          <CompositeItem data-testid="2">2</CompositeItem>
          {ReactDOM.createPortal(<input data-testid="portaled" defaultValue="ab" />, document.body)}
        </CompositeRoot>,
      );

      const item2 = screen.getByTestId('2');
      const input = screen.getByTestId<HTMLInputElement>('portaled');
      input.setSelectionRange(2, 2);
      act(() => input.focus());

      expect(input.selectionStart).toBe(2);

      fireEvent.keyDown(input, { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(input).toHaveFocus();
      expect(item2).toHaveAttribute('tabindex', '-1');
    });

    it('keeps native input behavior when the native target differs from the synthetic target', async () => {
      await render(
        <CompositeRoot orientation="horizontal">
          <CompositeItem data-testid="1">1</CompositeItem>
          <div data-testid="host" />
          <CompositeItem data-testid="2">2</CompositeItem>
        </CompositeRoot>,
      );

      const item1 = screen.getByTestId('1');
      const item2 = screen.getByTestId('2');
      const host = screen.getByTestId('host');
      const input = document.createElement('input');

      input.type = 'text';
      input.value = 'abcd';
      input.setSelectionRange(2, 2);

      const focusEvent = new FocusEvent('focusin', { bubbles: true });
      Object.defineProperty(focusEvent, 'composedPath', {
        configurable: true,
        value: () => [input, host],
      });

      fireEvent(host, focusEvent);

      // Focusing a native input within a composite selects the whole value so
      // the first arrow key returns control to the textbox before moving focus.
      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe(4);

      act(() => item1.focus());

      input.setSelectionRange(1, 1);

      const keyDownEvent = new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(keyDownEvent, 'composedPath', {
        configurable: true,
        value: () => [input, host],
      });

      fireEvent(host, keyDownEvent);
      await flushMicrotasks();

      expect(item1).toHaveFocus();
      expect(item2).not.toHaveFocus();
    });

    it.each([
      { orientation: 'horizontal' as const, key: 'ArrowRight', prevented: true },
      { orientation: 'horizontal' as const, key: 'ArrowDown', prevented: false },
      { orientation: 'vertical' as const, key: 'ArrowDown', prevented: true },
      { orientation: 'vertical' as const, key: 'ArrowRight', prevented: false },
      { orientation: 'both' as const, key: 'ArrowRight', prevented: true },
      { orientation: 'both' as const, key: 'ArrowDown', prevented: true },
    ])(
      'sets default prevention to $prevented for $key with $orientation orientation',
      async ({ orientation, key, prevented }) => {
        await render(
          <CompositeRoot orientation={orientation}>
            <CompositeItem data-testid="1">1</CompositeItem>
            <CompositeItem data-testid="2">2</CompositeItem>
          </CompositeRoot>,
        );

        const item1 = screen.getByTestId('1');
        act(() => item1.focus());

        const allowed = fireEvent.keyDown(item1, { key });
        await flushMicrotasks();

        expect(allowed).toBe(!prevented);
      },
    );

    it.skipIf(isJSDOM)('updates the order of items', async () => {
      function App(props: { items: string[] }) {
        return (
          <CompositeRoot>
            {props.items.map((item) => (
              <CompositeItem key={item} data-testid={item}>
                {item}
              </CompositeItem>
            ))}
          </CompositeRoot>
        );
      }
      const { user, rerender } = await render(<App items={['1', '2', '3']} />);
      await rerender(<App items={['1', '3', '2']} />);

      const item1 = screen.getByTestId('1');
      const item3 = screen.getByTestId('3');

      act(() => item1.focus());
      await user.keyboard('{ArrowDown}');
      expect(item3).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'updates the order of items when their containers are reordered',
      async () => {
        function App(props: { groups: string[] }) {
          return (
            <CompositeRoot>
              {props.groups.map((group) => (
                <div key={group} role="group">
                  <CompositeItem data-testid={group}>{group}</CompositeItem>
                </div>
              ))}
            </CompositeRoot>
          );
        }
        // StrictMode masks the bug: it re-runs the item registration effects when
        // the containers move, which re-sorts the indices even without the fix.
        const { user, rerender } = await render(<App groups={['a', 'b', 'c']} />, {
          strict: false,
        });
        await rerender(<App groups={['b', 'a', 'c']} />);

        const itemA = screen.getByTestId('a');
        const itemB = screen.getByTestId('b');

        // The re-sort commits asynchronously (MutationObserver); once it does,
        // the roving tab stop (highlighted index 0) belongs to the first item in
        // the new DOM order.
        await waitFor(() => {
          expect(itemB).toHaveAttribute('tabindex', '0');
        });

        act(() => itemB.focus());
        await user.keyboard('{ArrowDown}');
        expect(itemA).toHaveFocus();
      },
    );

    it.skipIf(isJSDOM)(
      'scrolls the active item into view on mount when the root is not positioned',
      async () => {
        await render(
          <CompositeRoot
            data-testid="root"
            orientation="horizontal"
            style={{ overflowX: 'auto', width: 100, marginLeft: 400, border: '4px solid' }}
          >
            <div style={{ display: 'flex', position: 'relative', borderLeft: '6px solid' }}>
              {['1', '2', '3', '4', '5', '6'].map((item) => (
                <CompositeItem
                  key={item}
                  data-composite-item-active={item === '3' ? '' : undefined}
                  style={{ flexShrink: 0, width: 80 }}
                >
                  {item}
                </CompositeItem>
              ))}
            </div>
          </CompositeRoot>,
        );

        // The third item ends 246px into the content: the 6px wrapper border plus 3 × 80px.
        expect(screen.getByTestId('root').scrollLeft).toBe(146);
      },
    );

    describe('Home and End keys', () => {
      it('Home key moves focus to the first item', async () => {
        await render(
          <CompositeRoot enableHomeAndEndKeys>
            <CompositeItem data-testid="1">1</CompositeItem>
            <CompositeItem data-testid="2">2</CompositeItem>
            <CompositeItem data-testid="3">3</CompositeItem>
          </CompositeRoot>,
        );

        const item1 = screen.getByTestId('1');
        const item3 = screen.getByTestId('3');

        act(() => item3.focus());

        fireEvent.keyDown(item3, { key: 'Home' });
        await flushMicrotasks();

        expect(item1).toHaveAttribute('tabindex', '0');
        expect(item1).toHaveFocus();
      });

      it('End key moves focus to the last item', async () => {
        await render(
          <CompositeRoot enableHomeAndEndKeys>
            <CompositeItem data-testid="1">1</CompositeItem>
            <CompositeItem data-testid="2">2</CompositeItem>
            <CompositeItem data-testid="3">3</CompositeItem>
          </CompositeRoot>,
        );

        const item1 = screen.getByTestId('1');
        const item3 = screen.getByTestId('3');

        act(() => item1.focus());

        fireEvent.keyDown(item1, { key: 'End' });
        await flushMicrotasks();

        expect(item3).toHaveAttribute('tabindex', '0');
        expect(item3).toHaveFocus();
      });
    });

    it('calls onLoop and uses its return value', async () => {
      const onLoop = vi.fn(
        (
          _event: React.KeyboardEvent,
          _prevIndex: number,
          _nextIndex: number,
          _elementsRef: React.RefObject<Array<HTMLElement | null>>,
        ) => 1,
      );

      function App() {
        return (
          <CompositeRoot onLoop={onLoop}>
            <TestGridItems />
          </CompositeRoot>
        );
      }

      await render(<App />);

      act(() => screen.getByTestId('9').focus());

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(onLoop).toHaveBeenCalledOnce();

      const [event, prevIndex, nextIndex, elementsRef] = onLoop.mock.calls[0]!;
      expect(event.key).toBe('ArrowDown');
      expect(prevIndex).toBe(8);
      expect(nextIndex).toBe(0);
      expect(elementsRef.current[8]).toBe(screen.getByTestId('9'));
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('2')).toHaveFocus();
    });

    it('does not loop or call onLoop when loopFocus is disabled', async () => {
      const onLoop = vi.fn(
        (
          _event: React.KeyboardEvent,
          _prevIndex: number,
          nextIndex: number,
          _elementsRef: React.RefObject<Array<HTMLElement | null>>,
        ) => nextIndex,
      );

      await render(
        <CompositeRoot loopFocus={false} onLoop={onLoop}>
          <TestGridItems />
        </CompositeRoot>,
      );

      act(() => screen.getByTestId('9').focus());

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(onLoop).not.toHaveBeenCalled();
      expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('9')).toHaveFocus();
    });

    describe.skipIf(isJSDOM)('rtl', () => {
      it('horizontal orientation', async () => {
        await render(
          <div dir="rtl">
            <DirectionProvider direction="rtl">
              <CompositeRoot orientation="horizontal">
                <CompositeItem data-testid="1">1</CompositeItem>
                <CompositeItem data-testid="2">2</CompositeItem>
                <CompositeItem data-testid="3">3</CompositeItem>
              </CompositeRoot>
            </DirectionProvider>
          </div>,
        );

        const item1 = screen.getByTestId('1');
        const item2 = screen.getByTestId('2');
        const item3 = screen.getByTestId('3');

        act(() => item1.focus());

        fireEvent.keyDown(item1, { key: 'ArrowDown' });
        await flushMicrotasks();

        fireEvent.keyDown(item1, { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(item2).toHaveAttribute('tabindex', '0');
        expect(item2).toHaveFocus();

        fireEvent.keyDown(item2, { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(item3).toHaveAttribute('tabindex', '0');
        expect(item3).toHaveFocus();

        fireEvent.keyDown(item3, { key: 'ArrowRight' });
        await flushMicrotasks();

        expect(item2).toHaveAttribute('tabindex', '0');
        expect(item2).toHaveFocus();

        fireEvent.keyDown(item2, { key: 'ArrowRight' });
        await flushMicrotasks();

        expect(item1).toHaveAttribute('tabindex', '0');
        expect(item1).toHaveFocus();

        // loop backward
        fireEvent.keyDown(item1, { key: 'ArrowRight' });
        await flushMicrotasks();

        expect(item3).toHaveAttribute('tabindex', '0');
        expect(item3).toHaveFocus();
      });

      it('both horizontal and vertical orientation', async () => {
        await render(
          <div dir="rtl">
            <DirectionProvider direction="rtl">
              <CompositeRoot orientation="both">
                <CompositeItem data-testid="1">1</CompositeItem>
                <CompositeItem data-testid="2">2</CompositeItem>
                <CompositeItem data-testid="3">3</CompositeItem>
              </CompositeRoot>
            </DirectionProvider>
          </div>,
        );

        const item1 = screen.getByTestId('1');
        const item2 = screen.getByTestId('2');
        const item3 = screen.getByTestId('3');

        act(() => item1.focus());

        fireEvent.keyDown(item1, { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(item2).toHaveAttribute('tabindex', '0');
        expect(item2).toHaveFocus();

        fireEvent.keyDown(item2, { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(item3).toHaveAttribute('tabindex', '0');
        expect(item3).toHaveFocus();

        fireEvent.keyDown(item3, { key: 'ArrowRight' });
        await flushMicrotasks();

        expect(item2).toHaveAttribute('tabindex', '0');
        expect(item2).toHaveFocus();

        fireEvent.keyDown(item2, { key: 'ArrowRight' });
        await flushMicrotasks();

        expect(item1).toHaveAttribute('tabindex', '0');
        expect(item1).toHaveFocus();

        fireEvent.keyDown(item1, { key: 'ArrowDown' });
        await flushMicrotasks();

        expect(item2).toHaveAttribute('tabindex', '0');
        expect(item2).toHaveFocus();

        fireEvent.keyDown(item2, { key: 'ArrowDown' });
        await flushMicrotasks();

        expect(item3).toHaveAttribute('tabindex', '0');
        expect(item3).toHaveFocus();
      });
    });
  });

  describe('grid', () => {
    it('prevents default for grid navigation outside the configured orientation', async () => {
      await render(
        <CompositeRoot grid={threeColsGrid} orientation="horizontal">
          <TestGridItems />
        </CompositeRoot>,
      );

      const item1 = screen.getByTestId('1');
      act(() => item1.focus());

      const allowed = fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(allowed).toBe(false);
    });

    it('uniform 1x1 items', async () => {
      function App() {
        return (
          <CompositeRoot grid={threeColsGrid} enableHomeAndEndKeys>
            <TestGridItems />
          </CompositeRoot>
        );
      }

      await render(<App />);

      act(() => screen.getByTestId('1').focus());

      fireEvent.keyDown(screen.getByTestId('1'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('4')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('4'), { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(screen.getByTestId('5')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('5')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('5'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('8')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('8')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('8'), { key: 'ArrowLeft' });
      await flushMicrotasks();

      expect(screen.getByTestId('7')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('7')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('7'), { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('4')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('4'), { key: 'ArrowLeft' });
      await flushMicrotasks();

      expect(screen.getByTestId('6')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('6')).toHaveFocus();

      act(() => screen.getByTestId('9').focus());
      await flushMicrotasks();

      expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'Home' });
      await flushMicrotasks();

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');

      fireEvent.keyDown(screen.getByTestId('1'), { key: 'End' });
      await flushMicrotasks();

      expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');
    });

    it('calls onLoop while navigating through grid cells', async () => {
      const onLoop = vi.fn(
        (
          _event: React.KeyboardEvent,
          _prevIndex: number,
          _nextIndex: number,
          _elementsRef: React.RefObject<Array<HTMLElement | null>>,
        ) => 4,
      );

      function App() {
        return (
          <CompositeRoot grid={threeColsGrid} onLoop={onLoop}>
            <TestGridItems />
          </CompositeRoot>
        );
      }

      await render(<App />);

      act(() => screen.getByTestId('6').focus());

      fireEvent.keyDown(screen.getByTestId('6'), { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(onLoop).toHaveBeenCalledOnce();

      const [event, prevIndex, nextIndex, elementsRef] = onLoop.mock.calls[0]!;
      expect(event.key).toBe('ArrowRight');
      expect(prevIndex).toBe(5);
      expect(nextIndex).toBe(3);
      expect(elementsRef.current[5]).toBe(screen.getByTestId('6'));
      expect(screen.getByTestId('5')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('5')).toHaveFocus();
    });

    it('calls onLoop when looping vertically between rows', async () => {
      const onLoop = vi.fn(
        (
          _event: React.KeyboardEvent,
          _prevIndex: number,
          nextIndex: number,
          _elementsRef: React.RefObject<Array<HTMLElement | null>>,
        ) => nextIndex,
      );

      await render(
        <CompositeRoot grid={threeColsGrid} onLoop={onLoop}>
          <TestGridItems />
        </CompositeRoot>,
      );

      act(() => screen.getByTestId('9').focus());

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(onLoop).toHaveBeenCalledTimes(1);

      const [downEvent, downPrevIndex, downNextIndex] = onLoop.mock.calls[0]!;
      expect(downEvent.key).toBe('ArrowDown');
      expect(downPrevIndex).toBe(8);
      expect(downNextIndex).toBe(2);
      expect(screen.getByTestId('3')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('3'), { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(onLoop).toHaveBeenCalledTimes(2);

      const [upEvent, upPrevIndex, upNextIndex] = onLoop.mock.calls[1]!;
      expect(upEvent.key).toBe('ArrowUp');
      expect(upPrevIndex).toBe(2);
      expect(upNextIndex).toBe(8);
      expect(screen.getByTestId('9')).toHaveFocus();
    });

    it('stays on the current item when onLoop returns prevIndex', async () => {
      const onLoop = vi.fn(
        (
          _event: React.KeyboardEvent,
          prevIndex: number,
          _nextIndex: number,
          _elementsRef: React.RefObject<Array<HTMLElement | null>>,
        ) => prevIndex,
      );

      await render(
        <CompositeRoot grid={threeColsGrid} orientation="horizontal" onLoop={onLoop}>
          <TestGridItems />
        </CompositeRoot>,
      );

      act(() => screen.getByTestId('9').focus());

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(onLoop).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('9')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(onLoop).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('9')).toHaveFocus();
    });

    it('does not loop or call onLoop when loopFocus is disabled', async () => {
      const onLoop = vi.fn(
        (
          _event: React.KeyboardEvent,
          _prevIndex: number,
          nextIndex: number,
          _elementsRef: React.RefObject<Array<HTMLElement | null>>,
        ) => nextIndex,
      );

      await render(
        <CompositeRoot grid={threeColsGrid} loopFocus={false} onLoop={onLoop}>
          <TestGridItems />
        </CompositeRoot>,
      );

      act(() => screen.getByTestId('9').focus());

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('9')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('9'), { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(onLoop).not.toHaveBeenCalled();
      expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('9')).toHaveFocus();
    });

    it('skips disabled indices', async () => {
      function App() {
        return (
          <CompositeRoot grid={threeColsGrid} disabledIndices={[4]}>
            <TestGridItems />
          </CompositeRoot>
        );
      }

      await render(<App />);

      act(() => screen.getByTestId('2').focus());

      fireEvent.keyDown(screen.getByTestId('2'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('8')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('8')).toHaveFocus();
    });

    it('packs items into earlier gaps when dense', async () => {
      await render(
        <CompositeRoot
          grid={gridNavigation({
            cols: 2,
            dense: true,
            itemSizes: [
              { width: 1, height: 1 },
              { width: 2, height: 1 },
              { width: 1, height: 1 },
            ],
          })}
        >
          <CompositeItem data-testid="1">1</CompositeItem>
          <CompositeItem data-testid="2">2</CompositeItem>
          <CompositeItem data-testid="3">3</CompositeItem>
        </CompositeRoot>,
      );

      // Item 2 is too wide for the first row, so dense packing backfills
      // item 3 into the gap next to item 1. Without `dense`, that cell stays
      // empty and item 3 is placed below item 2.
      act(() => screen.getByTestId('1').focus());

      fireEvent.keyDown(screen.getByTestId('1'), { key: 'ArrowRight' });
      await flushMicrotasks();

      expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('3')).toHaveFocus();

      fireEvent.keyDown(screen.getByTestId('3'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('2')).toHaveFocus();
    });

    describe.skipIf(isJSDOM)('rtl', () => {
      it('horizontal orientation', async () => {
        await render(
          <div dir="rtl">
            <DirectionProvider direction="rtl">
              <CompositeRoot grid={threeColsGrid} orientation="horizontal" enableHomeAndEndKeys>
                <TestGridItems />
              </CompositeRoot>
            </DirectionProvider>
          </div>,
        );

        act(() => screen.getByTestId('1').focus());

        fireEvent.keyDown(screen.getByTestId('1'), { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('2')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('2'), { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('3')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('3'), { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('4')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('4'), { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(screen.getByTestId('5')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('5')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('5'), { key: 'Home' });
        await flushMicrotasks();

        expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');

        fireEvent.keyDown(screen.getByTestId('1'), { key: 'End' });
        await flushMicrotasks();

        expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');
      });

      it('both horizontal and vertical orientation', async () => {
        await render(
          <div dir="rtl">
            <DirectionProvider direction="rtl">
              <CompositeRoot grid={threeColsGrid} orientation="both" enableHomeAndEndKeys>
                <TestGridItems />
              </CompositeRoot>
            </DirectionProvider>
          </div>,
        );

        act(() => screen.getByTestId('1').focus());

        fireEvent.keyDown(screen.getByTestId('1'), { key: 'ArrowDown' });
        await flushMicrotasks();

        expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('4')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('4'), { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(screen.getByTestId('5')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('5')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('5'), { key: 'ArrowDown' });
        await flushMicrotasks();

        expect(screen.getByTestId('8')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('8')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('8'), { key: 'ArrowRight' });
        await flushMicrotasks();

        expect(screen.getByTestId('7')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('7')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('7'), { key: 'ArrowUp' });
        await flushMicrotasks();

        expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('4')).toHaveFocus();

        fireEvent.keyDown(screen.getByTestId('4'), { key: 'End' });
        await flushMicrotasks();

        expect(screen.getByTestId('9')).toHaveAttribute('tabindex', '0');

        fireEvent.keyDown(screen.getByTestId('9'), { key: 'Home' });
        await flushMicrotasks();

        expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');
      });

      it('uses the forward edge when navigating from a spanning item', async () => {
        await render(
          <div dir="rtl">
            <DirectionProvider direction="rtl">
              <CompositeRoot
                grid={gridNavigation({
                  cols: 3,
                  itemSizes: [
                    { width: 1, height: 1 },
                    { width: 2, height: 1 },
                    { width: 1, height: 1 },
                  ],
                })}
                orientation="both"
              >
                <CompositeItem data-testid="1">1</CompositeItem>
                <CompositeItem data-testid="2">2</CompositeItem>
                <CompositeItem data-testid="3">3</CompositeItem>
              </CompositeRoot>
            </DirectionProvider>
          </div>,
        );

        act(() => screen.getByTestId('2').focus());

        fireEvent.keyDown(screen.getByTestId('2'), { key: 'ArrowLeft' });
        await flushMicrotasks();

        expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');
        expect(screen.getByTestId('1')).toHaveFocus();
      });
    });
  });

  describe('prop: disabledIndices', () => {
    it('moves the initial tab stop to the first enabled item when the default item is disabled', async () => {
      await render(
        <CompositeRoot disabledIndices={[0]}>
          <CompositeItem data-testid="1" />
          <CompositeItem data-testid="2" />
          <CompositeItem data-testid="3" />
        </CompositeRoot>,
      );

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '-1');
    });

    it('keeps the initial tab stop when all items are disabled', async () => {
      await render(
        <CompositeRoot disabledIndices={[0, 1]}>
          <CompositeItem data-testid="1" />
          <CompositeItem data-testid="2" />
        </CompositeRoot>,
      );

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
    });

    it('disables navigating item when their index is included', async () => {
      function App() {
        const [highlightedIndex, setHighlightedIndex] = React.useState(0);
        return (
          <CompositeRoot
            highlightedIndex={highlightedIndex}
            onHighlightedIndexChange={setHighlightedIndex}
            disabledIndices={[1]}
          >
            <CompositeItem data-testid="1" />
            <CompositeItem data-testid="2" />
            <CompositeItem data-testid="3" />
          </CompositeRoot>
        );
      }

      await render(<App />);

      const item1 = screen.getByTestId('1');
      const item3 = screen.getByTestId('3');

      act(() => item1.focus());

      fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item3).toHaveAttribute('tabindex', '0');
      expect(item3).toHaveFocus();

      fireEvent.keyDown(item3, { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(item1).toHaveAttribute('tabindex', '0');
      expect(item1).toHaveFocus();
    });

    it('allows navigating items disabled in the DOM when their index is excluded', async () => {
      function App() {
        const [highlightedIndex, setHighlightedIndex] = React.useState(0);
        return (
          <CompositeRoot
            highlightedIndex={highlightedIndex}
            onHighlightedIndexChange={setHighlightedIndex}
            disabledIndices={[]}
          >
            <CompositeItem
              data-testid="1"
              // TS doesn't like the disabled attribute on non-interactive elements
              // but testing library refuses to focus disabled interactive elements
              // @ts-expect-error A span has no disabled prop; exercise focus on an aria-disabled non-interactive element.
              render={<span data-disabled aria-disabled="true" disabled />}
            />
            <CompositeItem
              data-testid="2"
              // @ts-expect-error A span has no disabled prop; exercise focus on an aria-disabled non-interactive element.
              render={<span data-disabled aria-disabled="true" disabled />}
            />
            <CompositeItem
              data-testid="3"
              // @ts-expect-error A span has no disabled prop; exercise focus on an aria-disabled non-interactive element.
              render={<span data-disabled aria-disabled="true" disabled />}
            />
          </CompositeRoot>
        );
      }

      await render(<App />);

      const item1 = screen.getByTestId('1');
      const item2 = screen.getByTestId('2');
      const item3 = screen.getByTestId('3');

      act(() => item1.focus());

      fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item2).toHaveAttribute('tabindex', '0');
      expect(item2).toHaveFocus();

      fireEvent.keyDown(item2, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item3).toHaveAttribute('tabindex', '0');
      expect(item3).toHaveFocus();

      fireEvent.keyDown(item3, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(item1).toHaveAttribute('tabindex', '0');
      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowUp' });
      await flushMicrotasks();

      expect(item3).toHaveAttribute('tabindex', '0');
      expect(item3).toHaveFocus();
    });
  });

  describe('tab stop', () => {
    function FocusedInMountEffect() {
      const second = React.useRef<HTMLButtonElement>(null);
      React.useEffect(() => {
        second.current?.focus();
      }, []);
      return (
        <React.Fragment>
          <button type="button">Before</button>
          <CompositeRoot>
            <CompositeItem tag="button">First</CompositeItem>
            <CompositeItem tag="button" refs={[second]}>
              Second
            </CompositeItem>
          </CompositeRoot>
        </React.Fragment>
      );
    }

    it.each([
      { name: 'in a mount effect', element: <FocusedInMountEffect /> },
      {
        name: 'with autoFocus',
        element: (
          <React.Fragment>
            <button type="button">Before</button>
            <CompositeRoot>
              <CompositeItem tag="button">First</CompositeItem>
              <CompositeItem render={<button type="button" autoFocus />}>Second</CompositeItem>
            </CompositeRoot>
          </React.Fragment>
        ),
      },
    ])('keeps the tab stop on an item focused $name', async ({ element }) => {
      const { user } = await render(element);

      const second = screen.getByRole('button', { name: 'Second' });
      expect(second).toHaveFocus();
      expect(second).toHaveAttribute('tabindex', '0');

      screen.getByRole('button', { name: 'Before' }).focus();
      await user.keyboard('[Tab]');
      expect(second).toHaveFocus();
    });

    it.each([
      { name: 'DOM state', disabledIndices: undefined },
      { name: 'initially empty indices', disabledIndices: [] },
    ])(
      'navigates from the autofocused item when the first item is disabled with $name',
      async ({ disabledIndices }) => {
        const { user } = await render(
          <CompositeRoot disabledIndices={disabledIndices}>
            <CompositeItem render={<button disabled />}>First</CompositeItem>
            <CompositeItem tag="button">Second</CompositeItem>
            <CompositeItem render={<button autoFocus />}>Third</CompositeItem>
          </CompositeRoot>,
          { strict: false },
        );
        expect(screen.getByText('Third')).toHaveFocus();
        expect(screen.getByText('Third').tabIndex).toBe(0);

        await user.keyboard('{ArrowLeft}');
        expect(screen.getByText('Second')).toHaveFocus();
      },
    );

    it('recovers when only one item re-renders after all items were disabled', async () => {
      const enable = React.createRef<() => void>();

      function Second() {
        const [disabled, setDisabled] = React.useState(true);
        React.useImperativeHandle(enable, () => () => setDisabled(false), []);
        return (
          <CompositeItem metadata={disabled} render={<button disabled={disabled} />}>
            Second
          </CompositeItem>
        );
      }

      const { user } = await render(
        <CompositeRoot>
          <CompositeItem render={<button disabled />}>First</CompositeItem>
          <Second />
        </CompositeRoot>,
      );
      expect(screen.getByText('Second')).toBeDisabled();
      expect(screen.getByText('Second').tabIndex).toBe(-1);

      await act(async () => enable.current?.());
      await user.tab();
      expect(screen.getByText('Second')).toHaveFocus();
    });

    it('moves the initial tab stop from a disabled active item to the first enabled item', async () => {
      await render(
        <CompositeRoot>
          <CompositeItem data-testid="1" aria-disabled="true" />
          <CompositeItem data-testid="2" aria-disabled="true" data-composite-item-active="" />
          <CompositeItem data-testid="3" />
        </CompositeRoot>,
      );

      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');
    });

    it('keeps the initial tab stop on a disabled active item when every item is disabled', async () => {
      await render(
        <CompositeRoot>
          <CompositeItem data-testid="1" aria-disabled="true" />
          <CompositeItem data-testid="2" aria-disabled="true" data-composite-item-active="" />
        </CompositeRoot>,
      );

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '0');
    });

    it.each([{ active: 'enabled' }, { active: 'disabled' }])(
      'resolves the initial tab stop by explicit index when the $active item is active',
      async ({ active }) => {
        const onHighlightedIndexChange = vi.fn();

        await render(
          <CompositeRoot highlightedIndex={0} onHighlightedIndexChange={onHighlightedIndexChange}>
            <IndexedItem testId="one" index={1} active={active === 'enabled'} />
            <IndexedItem testId="three" index={3} active={active === 'disabled'} disabled />
          </CompositeRoot>,
          { strict: false },
        );

        expect(onHighlightedIndexChange).toHaveBeenLastCalledWith(1);
      },
    );

    it('finds a focusable item for the initial tab stop when the root has no box', async () => {
      await render(
        <CompositeRoot style={{ display: 'contents' }}>
          <CompositeItem data-testid="1" aria-disabled="true" data-composite-item-active="" />
          <CompositeItem data-testid="2" style={{ display: 'none' }} />
          <CompositeItem data-testid="3" />
        </CompositeRoot>,
      );

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');
    });

    // jsdom does not compute visibility from ancestors.
    it.skipIf(isJSDOM)(
      'skips disabled and `hidden` items for the initial tab stop while an ancestor hides the composite',
      async () => {
        await render(
          <div hidden>
            <CompositeRoot>
              <CompositeItem data-testid="1" aria-disabled="true" data-composite-item-active="" />
              <CompositeItem data-testid="2" render={<div hidden />} />
              <CompositeItem data-testid="3" />
            </CompositeRoot>
          </div>,
        );

        expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '-1');
        expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
        expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');
      },
    );

    it('moves the tab stop to an item that mounts later with autoFocus', async () => {
      function App({ showSecond }: { showSecond: boolean }) {
        return (
          <React.Fragment>
            <button type="button">Before</button>
            <CompositeRoot>
              <CompositeItem tag="button">First</CompositeItem>
              {showSecond && (
                <CompositeItem render={<button type="button" autoFocus />}>Second</CompositeItem>
              )}
            </CompositeRoot>
          </React.Fragment>
        );
      }

      const { setProps, user } = await render(<App showSecond={false} />);
      expect(screen.getByRole('button', { name: 'First' })).toHaveAttribute('tabindex', '0');

      await setProps({ showSecond: true });

      const second = screen.getByRole('button', { name: 'Second' });
      expect(second).toHaveFocus();
      expect(second).toHaveAttribute('tabindex', '0');
      expect(screen.getByRole('button', { name: 'First' })).toHaveAttribute('tabindex', '-1');

      screen.getByRole('button', { name: 'Before' }).focus();
      await user.keyboard('[Tab]');
      expect(second).toHaveFocus();
    });
  });

  describe('item removal', () => {
    it('keeps the tab stop on the highlighted item when an earlier item is removed', async () => {
      function App({ showFirst }: { showFirst: boolean }) {
        return (
          <CompositeRoot>
            {showFirst && <CompositeItem data-testid="1" />}
            <CompositeItem data-testid="2" />
            <CompositeItem data-testid="3" />
            <CompositeItem data-testid="4" />
          </CompositeRoot>
        );
      }

      const { setProps } = await render(<App showFirst />);

      const item1 = screen.getByTestId('1');
      act(() => item1.focus());

      fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      fireEvent.keyDown(screen.getByTestId('2'), { key: 'ArrowDown' });
      await flushMicrotasks();

      const item3 = screen.getByTestId('3');
      expect(item3).toHaveAttribute('tabindex', '0');

      await setProps({ showFirst: false });

      expect(item3).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '-1');

      // navigation continues from the item that holds the tab stop
      fireEvent.keyDown(item3, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('4')).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'skips a hidden replacement when the highlighted item is removed inside closed details',
      async () => {
        function App({ showSecond }: { showSecond: boolean }) {
          return (
            <details open>
              <summary>Options</summary>
              <CompositeRoot>
                <CompositeItem tag="button">First</CompositeItem>
                {showSecond && <CompositeItem tag="button">Second</CompositeItem>}
                <CompositeItem render={<button style={{ visibility: 'hidden' }} />}>
                  Third
                </CompositeItem>
              </CompositeRoot>
            </details>
          );
        }
        const { setProps, user } = await render(<App showSecond />);
        await act(async () => screen.getByText('Second').focus());
        expect(screen.getByText('Second').tabIndex).toBe(0);
        const summary = screen.getByText('Options');
        await user.click(summary);
        expect(summary.parentElement).not.toHaveAttribute('open');
        await setProps({ showSecond: false });
        await user.click(summary);
        summary.focus();
        expect(screen.getByText('First').tabIndex).toBe(0);
        await user.tab();
        expect(screen.getByText('First')).toHaveFocus();
      },
    );

    it('moves the tab stop back into range when the highlighted item is removed', async () => {
      function App({ showLast }: { showLast: boolean }) {
        return (
          <CompositeRoot>
            <CompositeItem data-testid="1" />
            <CompositeItem data-testid="2" />
            {showLast && <CompositeItem data-testid="3" />}
          </CompositeRoot>
        );
      }

      const { setProps } = await render(<App showLast />);

      const item1 = screen.getByTestId('1');
      act(() => item1.focus());

      fireEvent.keyDown(item1, { key: 'ArrowDown' });
      await flushMicrotasks();

      fireEvent.keyDown(screen.getByTestId('2'), { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');

      await setProps({ showLast: false });

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
    });

    it('moves the tab stop to the active item when the highlighted item is removed', async () => {
      function App({ showLast }: { showLast: boolean }) {
        return (
          <CompositeRoot>
            <CompositeItem data-testid="1" />
            <CompositeItem data-testid="2" />
            <CompositeItem data-testid="3" data-composite-item-active="" />
            {showLast && <CompositeItem data-testid="4" />}
          </CompositeRoot>
        );
      }

      const { setProps } = await render(<App showLast />);

      const item3 = screen.getByTestId('3');
      expect(item3).toHaveAttribute('tabindex', '0');

      act(() => item3.focus());

      fireEvent.keyDown(item3, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');

      await setProps({ showLast: false });

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '-1');
      expect(item3).toHaveAttribute('tabindex', '0');
    });

    it('skips items that cannot hold the tab stop', async () => {
      function App({ showLast }: { showLast: boolean }) {
        return (
          <CompositeRoot>
            <CompositeItem data-testid="1" style={{ display: 'none' }} />
            <CompositeItem data-testid="2" aria-disabled="true" />
            <CompositeItem data-testid="3" />
            {showLast && <CompositeItem data-testid="4" />}
          </CompositeRoot>
        );
      }

      const { setProps } = await render(<App showLast />);

      const item3 = screen.getByTestId('3');
      expect(item3).toHaveAttribute('tabindex', '0');

      act(() => item3.focus());

      fireEvent.keyDown(item3, { key: 'ArrowDown' });
      await flushMicrotasks();

      expect(screen.getByTestId('4')).toHaveAttribute('tabindex', '0');

      await setProps({ showLast: false });

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
      expect(item3).toHaveAttribute('tabindex', '0');
    });

    it('keeps the tab stop in range when no item can hold it', async () => {
      function App({ showLast }: { showLast: boolean }) {
        return (
          <CompositeRoot>
            <CompositeItem data-testid="1" aria-disabled="true" />
            <CompositeItem data-testid="2" aria-disabled="true" />
            {showLast && <CompositeItem data-testid="3" />}
          </CompositeRoot>
        );
      }

      const { setProps } = await render(<App showLast />);

      expect(screen.getByTestId('3')).toHaveAttribute('tabindex', '0');

      await setProps({ showLast: false });

      expect(screen.getByTestId('1')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('2')).toHaveAttribute('tabindex', '-1');
    });
  });

  describe('prop: modifierKeys', () => {
    it('prevents arrow key navigation when any modifier key is pressed by default', async () => {
      await render(
        <CompositeRoot>
          <CompositeItem data-testid="1">1</CompositeItem>
          <CompositeItem data-testid="2">2</CompositeItem>
        </CompositeRoot>,
      );

      const item1 = screen.getByTestId('1');

      act(() => item1.focus());

      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();
      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', ctrlKey: true });
      await flushMicrotasks();
      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', altKey: true });
      await flushMicrotasks();
      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', metaKey: true });
      await flushMicrotasks();
      expect(item1).toHaveFocus();
    });

    it('specifies allowed modifier keys that do not prevent arrow key navigation when pressed', async () => {
      await render(
        <CompositeRoot modifierKeys={['Alt', 'Meta']}>
          <CompositeItem data-testid="1">1</CompositeItem>
          <CompositeItem data-testid="2">2</CompositeItem>
          <CompositeItem data-testid="3">3</CompositeItem>
        </CompositeRoot>,
      );

      const item1 = screen.getByTestId('1');
      const item2 = screen.getByTestId('2');
      const item3 = screen.getByTestId('3');

      act(() => item1.focus());

      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', shiftKey: true });
      await flushMicrotasks();
      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', ctrlKey: true });
      await flushMicrotasks();
      expect(item1).toHaveFocus();

      fireEvent.keyDown(item1, { key: 'ArrowDown', altKey: true });
      await flushMicrotasks();
      expect(item2).toHaveFocus();

      fireEvent.keyDown(item2, { key: 'ArrowDown', metaKey: true });
      await flushMicrotasks();
      expect(item3).toHaveFocus();
    });
  });
});

interface NestedItemMetadata {
  disabled: boolean;
  focusableWhenDisabled: boolean;
}

const FOCUSABLE_DISABLED: NestedItemMetadata = {
  disabled: true,
  focusableWhenDisabled: true,
};

const UNFOCUSABLE_DISABLED: NestedItemMetadata = {
  disabled: true,
  focusableWhenDisabled: false,
};

const NestedItem = React.forwardRef(function NestedItem(
  props: React.ComponentPropsWithoutRef<'button'>,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
) {
  return (
    <CompositeItem tag="button" metadata={UNFOCUSABLE_DISABLED} refs={[forwardedRef]} {...props} />
  );
});

function NestedItemsRoot() {
  const [itemMap, setItemMap] = React.useState(
    () => new Map<Node, CompositeMetadata<NestedItemMetadata>>(),
  );
  const disabledIndices = React.useMemo(() => {
    const output: number[] = [];

    itemMap.forEach((metadata) => {
      if (metadata.disabled && !metadata.focusableWhenDisabled) {
        output.push(metadata.index);
      }
    });

    return output;
  }, [itemMap]);

  return (
    <CompositeRoot
      orientation="horizontal"
      disabledIndices={disabledIndices}
      onMapChange={setItemMap}
    >
      <CompositeItem tag="button" metadata={FOCUSABLE_DISABLED} data-testid="first" />
      <CompositeItem
        tag="button"
        render={<NestedItem data-testid="second" />}
        metadata={FOCUSABLE_DISABLED}
      />
      <CompositeItem
        tag="button"
        render={<NestedItem data-testid="third" />}
        metadata={FOCUSABLE_DISABLED}
      />
    </CompositeRoot>
  );
}

const DynamicNestedItem = React.forwardRef(function DynamicNestedItem(
  props: React.ComponentPropsWithoutRef<'button'> & { revision: number },
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
) {
  const { revision, ...other } = props;
  // Only the inner registration data changes; the outer item's stays put.
  const metadata = React.useMemo(() => ({ ...UNFOCUSABLE_DISABLED, revision }), [revision]);

  return <CompositeItem tag="button" metadata={metadata} refs={[forwardedRef]} {...other} />;
});

function DynamicNestedRoot(props: { onMapChange: (map: Map<Node, any>) => void }) {
  const [revision, setRevision] = React.useState(0);

  return (
    <React.Fragment>
      <button type="button" onClick={() => setRevision((value) => value + 1)}>
        Update inner
      </button>
      <CompositeRoot orientation="horizontal" onMapChange={props.onMapChange}>
        <CompositeItem
          tag="button"
          render={<DynamicNestedItem data-testid="shared" revision={revision} />}
          metadata={FOCUSABLE_DISABLED}
        />
      </CompositeRoot>
    </React.Fragment>
  );
}

describe.each([false, true])('nested Composite items (strict: %s)', (strict) => {
  const { render } = createRenderer({ strict });

  it('keeps outer metadata and focus navigation when items share a DOM node', async () => {
    const { user } = await render(<NestedItemsRoot />);
    const first = screen.getByTestId('first');
    const second = screen.getByTestId('second');
    const third = screen.getByTestId('third');

    await user.tab();
    expect(first).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    await waitFor(() => {
      expect(second).toHaveFocus();
    });

    await user.keyboard('{ArrowRight}');
    await waitFor(() => {
      expect(third).toHaveFocus();
    });
  });

  it('keeps the outer registration when only the inner item updates', async () => {
    const onMapChange = vi.fn();
    const { user } = await render(<DynamicNestedRoot onMapChange={onMapChange} />);
    const shared = screen.getByTestId('shared');
    const publishedMetadata = () =>
      (onMapChange.mock.lastCall?.[0] as Map<Node, NestedItemMetadata>)?.get(shared);

    // Both items register the same node; the outer ref attaches last and owns the entry.
    expect(publishedMetadata()).toMatchObject({ focusableWhenDisabled: true });

    // Updating only the inner item must not hand it ownership. Registration precedence comes
    // from ref attachment order, so the inner item cannot republish on its own.
    await user.click(screen.getByRole('button', { name: 'Update inner' }));

    expect(publishedMetadata()).toMatchObject({ focusableWhenDisabled: true });
  });
});
