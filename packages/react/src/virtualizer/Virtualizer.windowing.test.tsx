import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { expect, vi, describe, beforeEach, it } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import {
  createRenderer,
  isJSDOM,
  createDOMRect,
  mockResizeObserver,
  setElementClientHeight,
  setElementScrollState,
  TestListItem,
  TestVirtualizedList,
  createVirtualizerItems as createItems,
  renderVirtualizerItem as renderItem,
  renderVirtualizerItemOf as renderItemOf,
  wait,
  waitSingleFrame,
} from '#test-utils';
import type { VirtualizerTestItem as TestItem } from '#test-utils';
import type { VirtualizerHandle } from './host';
import type { Virtualizer } from './Virtualizer';

describe('<Virtualizer /> windowing', () => {
  const { render } = createRenderer();

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function mockRect(
      this: HTMLElement,
    ) {
      if (this.hasAttribute('data-row-index')) {
        return createDOMRect({ height: 20, width: 200 });
      }

      return createDOMRect({ height: 60, width: 200 });
    });
  });

  it('windows component-specific row content', async () => {
    const items = createItems(100);

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={20}
        render={<div ref={setElementClientHeight(60)} data-testid="virtualizer" role="list" />}
        items={items}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    // Three rows cover the scrollport, and the engine keeps a buffer of at least fifteen estimated
    // rows around the window. At the top of the list, the half that would sit above the first row
    // goes below the window instead.
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(19));

    expect(screen.getByText('Item 5')).not.toBe(null);
    expect(screen.queryByText('Item 20')).toBe(null);

    const virtualizer = screen.getByTestId('virtualizer');
    expect(virtualizer).toHaveStyle({ overflow: 'auto' });
    expect(virtualizer.style.getPropertyValue('--total-size')).toBe('2000px');
  });

  it('treats an omitted windowingSuspended the same as a published false', async () => {
    // A list that never mounts its whole collection — Select, or any list outside this package —
    // leaves the field off entirely. Omitting it must not read as a suspension.
    async function measureWindow(windowingSuspended: boolean | undefined) {
      const { unmount } = await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={20}
          render={<div ref={setElementClientHeight(60)} data-testid="virtualizer" role="list" />}
          items={createItems(100)}
          windowingSuspended={windowingSuspended}
        >
          {renderItem}
        </TestVirtualizedList>,
      );

      await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0));

      const virtualizer = screen.getByTestId('virtualizer');
      const result = {
        rowCount: screen.getAllByRole('listitem').length,
        totalSize: virtualizer.style.getPropertyValue('--total-size'),
      };

      unmount();
      return result;
    }

    const omitted = await measureWindow(undefined);
    const published = await measureWindow(false);

    expect(omitted).toEqual(published);
    // Both window the collection rather than mounting all 100 rows.
    expect(omitted.rowCount).toBeLessThan(100);
  });

  it('retains a pinned row outside the rendered window', async () => {
    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        pinnedRowIndex={50}
        render={<div ref={setElementClientHeight(40)} />}
        items={createItems(100)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    const pinnedRow = await screen.findByText('Item 51');

    expect(pinnedRow.parentElement).toHaveStyle({
      position: 'absolute',
    });
    expect(pinnedRow.parentElement?.style.insetInlineStart).toBe('-10000px');
  });

  it('renders a pinned row at the half-open bottom boundary', async () => {
    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        pinnedRowIndex={3}
        render={<div ref={setElementClientHeight(40)} />}
        items={createItems(100)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    expect(await screen.findByText('Item 4')).not.toBe(null);
  });

  it('does not rerender rows retained between virtual windows', async () => {
    const renderItemSpy = vi.fn(renderItem);

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(60)} data-testid="virtualizer" />}
        items={createItems(100)}
      >
        {renderItemSpy}
      </TestVirtualizedList>,
    );

    await screen.findByText('Item 2');
    const initiallyRenderedIndexes = new Set(renderItemSpy.mock.calls.map(([, index]) => index));
    const initialRenderCount = renderItemSpy.mock.calls.filter(([, index]) => index === 1).length;

    const virtualizer = screen.getByTestId('virtualizer');
    virtualizer.scrollTop = 20;
    fireEvent.scroll(virtualizer);

    await waitFor(() =>
      expect(
        renderItemSpy.mock.calls.some(([, index]) => !initiallyRenderedIndexes.has(index)),
      ).toBe(true),
    );
    expect(renderItemSpy.mock.calls.filter(([, index]) => index === 1)).toHaveLength(
      initialRenderCount,
    );
    expect(virtualizer.scrollTop).toBe(20);
  });

  it.skipIf(isJSDOM)('resolves calculated scroll padding against the scrollport', async () => {
    vi.restoreAllMocks();

    const scrollTo = vi.fn();
    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        render={
          <div
            ref={(element) => {
              if (element) {
                Object.defineProperty(element, 'scrollTo', {
                  configurable: true,
                  value: scrollTo,
                });
              }
            }}
            style={{ height: 100, scrollPaddingBottom: 'calc(20% + 5px)', width: 200 }}
          />
        }
        items={createItems(20)}
        scrollToRowIndex={17}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    await waitFor(() =>
      expect(scrollTo).toHaveBeenLastCalledWith({
        behavior: 'instant',
        top: 285,
      }),
    );
  });

  // A padded scrollport is 100px tall with 10px of block padding, holding 20 rows of 20px.
  describe.skipIf(isJSDOM)('scrollport padding', () => {
    function renderPaddedList(scrollToRowIndex?: number) {
      return render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={
            <div
              data-testid="virtualizer"
              style={{ boxSizing: 'border-box', height: 100, paddingBlock: 10, width: 200 }}
            />
          }
          items={createItems(20)}
          scrollToRowIndex={scrollToRowIndex}
        >
          {renderItem}
        </TestVirtualizedList>,
      );
    }

    it('starts the rows below the padding and counts it in the total size', async () => {
      vi.restoreAllMocks();

      await renderPaddedList();

      const virtualizer = screen.getByTestId('virtualizer');
      const firstRow = await screen.findByText('Item 1');

      await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('420px'));
      expect(
        firstRow.getBoundingClientRect().top - virtualizer.getBoundingClientRect().top,
      ).toBeCloseTo(10, 1);
      expect(virtualizer.scrollHeight).toBe(420);
    });

    it('picks up a padding change that leaves the content box alone', async () => {
      vi.restoreAllMocks();

      // Under `content-box` sizing a fixed height keeps the content box, which is what the engine
      // observes, the same size whatever the padding does.
      function Test(props: { padding: number }) {
        return (
          <TestVirtualizedList
            estimatedItemHeight={20}
            overscanPx={0}
            render={
              <div
                data-testid="virtualizer"
                style={{
                  boxSizing: 'content-box',
                  height: 80,
                  paddingBlock: props.padding,
                  width: 200,
                }}
              />
            }
            items={createItems(20)}
          >
            {renderItem}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test padding={0} />);
      const virtualizer = screen.getByTestId('virtualizer');
      await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('400px'));

      await rerender(<Test padding={10} />);
      await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('420px'));
      const firstRow = screen.getByText('Item 1');
      await waitFor(() =>
        expect(
          firstRow.getBoundingClientRect().top - virtualizer.getBoundingClientRect().top,
        ).toBeCloseTo(10, 1),
      );
    });

    it('picks up a padding change made outside React', async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={
            <div
              data-testid="virtualizer"
              style={{ boxSizing: 'content-box', height: 80, width: 200 }}
            />
          }
          items={createItems(20)}
        >
          {renderItem}
        </TestVirtualizedList>,
      );
      const virtualizer = screen.getByTestId('virtualizer');
      await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('400px'));

      // A stylesheet or a class toggle React never renders: only the box tells.
      virtualizer.style.paddingBlock = '10px';

      await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('420px'));
    });

    it('keeps the last row above the end padding at the maximum scroll position', async () => {
      vi.restoreAllMocks();

      await renderPaddedList();

      const virtualizer = screen.getByTestId('virtualizer');
      await screen.findByText('Item 1');

      virtualizer.scrollTop = virtualizer.scrollHeight;
      fireEvent.scroll(virtualizer);

      await waitFor(() => expect(virtualizer.scrollTop).toBe(320));

      const lastRow = await screen.findByText('Item 20');
      await waitFor(() =>
        expect(
          virtualizer.getBoundingClientRect().bottom - lastRow.getBoundingClientRect().bottom,
        ).toBeCloseTo(10, 1),
      );
    });

    it('paints rows inside the padding while scrolling', async () => {
      vi.restoreAllMocks();

      await renderPaddedList();

      const virtualizer = screen.getByTestId('virtualizer');
      await screen.findByText('Item 1');

      // Item 11 spans 200-220, so it reaches 5px into the 10px start padding.
      virtualizer.scrollTop = 205;
      fireEvent.scroll(virtualizer);

      await waitFor(() => {
        const rect = virtualizer.getBoundingClientRect();
        const paintedInPadding = document.elementFromPoint(rect.left + 5, rect.top + 7);
        expect(paintedInPadding?.closest('[role="listitem"]')).toHaveTextContent('Item 11');
      });
    });

    it('scrolls a row into view against the padded geometry', async () => {
      vi.restoreAllMocks();

      await renderPaddedList(17);

      const virtualizer = screen.getByTestId('virtualizer');
      await waitFor(() => expect(virtualizer.scrollTop).toBe(270));
    });
  });

  it.skipIf(isJSDOM)(
    'anchors the scroll position when an adaptive estimate updates rows above the viewport',
    async () => {
      vi.restoreAllMocks();

      const iframe = document.createElement('iframe');
      document.body.appendChild(iframe);
      const iframeDocument = iframe.contentDocument;
      if (!iframeDocument) {
        throw new Error('Expected iframe document.');
      }
      const portalContainer = iframeDocument.createElement('div');
      iframeDocument.body.appendChild(portalContainer);

      try {
        await render(
          <React.Fragment>
            {ReactDOM.createPortal(
              <TestVirtualizedList
                estimatedItemHeight={20}
                overscanPx={0}
                render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
                items={createItems(300)}
              >
                {renderMixedItem}
              </TestVirtualizedList>,
              portalContainer,
            )}
          </React.Fragment>,
        );

        const virtualizer = iframeDocument.querySelector<HTMLElement>(
          '[data-testid="virtualizer"]',
        );
        if (!virtualizer) {
          throw new Error('Expected virtualizer.');
        }

        // The initial short rows match the estimate, so the virtual total starts near 300 × 20.
        await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));

        // Tall rows later in the collection refine the estimate after scrolling stops. Updating the
        // unmeasured rows above this viewport moves the same logical anchor much farther down.
        const scrollTarget = 2000;
        virtualizer.scrollTop = scrollTarget;
        fireEvent.scroll(virtualizer);

        await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThan(15000));
        expect(virtualizer.scrollTop).toBeGreaterThan(scrollTarget);
      } finally {
        iframe.remove();
      }
    },
  );

  // Reduced repro for the app-level finding: with the estimate below the measured height,
  // arrowing past the fold parked the highlighted row entirely below the scrollport and never
  // self-corrected. Measuring the destination row is not enough to settle a scroll request —
  // the rows above it are still estimated, and measuring those later moves the destination.
  it.skipIf(isJSDOM)(
    'corrects a scrolled row that later geometry pushes out of the scrollport',
    async () => {
      vi.restoreAllMocks();
      const items = createItems(200);

      function Test(props: { scrollToRowIndex?: number | undefined }) {
        return (
          <TestVirtualizedList
            estimatedItemHeight={32}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 251, width: 200 }} />}
            items={items}
            scrollToRowIndex={props.scrollToRowIndex}
          >
            {renderItemOf(54)}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test />);
      const virtualizer = screen.getByTestId('virtualizer');

      // One row at a time, the way arrow-key navigation advances the highlight.
      for (let index = 0; index <= 12; index += 1) {
        // eslint-disable-next-line no-await-in-loop
        await rerender(<Test scrollToRowIndex={index} />);
      }

      // The estimate is refreshed once scrolling goes idle, which rewrites every unmeasured row
      // and moves the destination. The request must survive that and re-align against it.
      const getRowRect = () =>
        (virtualizer.querySelector('[data-row-index="12"]') as HTMLElement).getBoundingClientRect();
      await waitFor(() =>
        expect(virtualizer.querySelector('[data-row-index="12"]')).not.toBe(null),
      );
      await waitFor(() =>
        expect(getRowRect().bottom).toBeLessThanOrEqual(
          virtualizer.getBoundingClientRect().bottom + 1,
        ),
      );
      await waitFor(() =>
        expect(getRowRect().top).toBeGreaterThanOrEqual(
          virtualizer.getBoundingClientRect().top - 1,
        ),
      );
    },
  );

  it.skipIf(isJSDOM)('refines a static estimate with the measured row average', async () => {
    vi.restoreAllMocks();

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
        items={createItems(200)}
      >
        {renderTallItem}
      </TestVirtualizedList>,
    );

    const virtualizer = screen.getByTestId('virtualizer');

    // Once the initial window measures 60px rows, the running average replaces the 20px
    // estimate for all unmeasured rows, converging the total from 200 × 20 = 4000px to
    // 200 × 60 = 12000px without scrolling through the list.
    await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(11900));
    expect(virtualizer.scrollHeight).toBeLessThanOrEqual(12100);
  });

  it.skipIf(isJSDOM)(
    'retains the refined estimate when a filtered collection expands around an offscreen target',
    async () => {
      vi.restoreAllMocks();
      const items = createItems(200);
      const filteredItems = [items[100]];

      function Test(props: { filtered?: boolean; scrollToRowIndex?: number }) {
        return (
          <TestVirtualizedList
            estimatedItemHeight={20}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
            items={props.filtered ? filteredItems : items}
            scrollToRowIndex={props.scrollToRowIndex}
          >
            {renderTallItem}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test />);
      const virtualizer = screen.getByTestId('virtualizer');

      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(11900));

      await rerender(<Test filtered />);
      await rerender(<Test scrollToRowIndex={100} />);

      // Filtering must not throw away the estimate learned from the same logical collection.
      // Otherwise reopening at a distant selected item first paints the low estimated position,
      // then visibly jumps when the running average is learned again.
      expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(11900);
    },
  );

  it.skipIf(isJSDOM)(
    'resets the refined estimate when a replacement collection partially overlaps',
    async () => {
      vi.restoreAllMocks();
      const initialItems = createItems(200).map((item, index) => ({
        label: `Tall ${item.label}`,
        key: index,
      }));
      // Only the first row keeps its identity, so the replacement partially overlaps.
      const replacementItems = createItems(200).map((item, index) => ({
        label: `Short ${item.label}`,
        key: index === 0 ? 0 : index + 1000,
      }));

      function renderVariableItem(item: TestItem) {
        return (
          <TestListItem style={{ height: item.label.startsWith('Tall') ? 60 : 20 }}>
            {item.label}
          </TestListItem>
        );
      }

      function Test(props: { replaced?: boolean }) {
        return (
          <TestVirtualizedList
            estimatedItemHeight={20}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
            items={props.replaced ? replacementItems : initialItems}
          >
            {renderVariableItem}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test />);
      const virtualizer = screen.getByTestId('virtualizer');

      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(11900));

      await rerender(<Test replaced />);

      await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThanOrEqual(4100));
      expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(3900);
    },
  );

  it.skipIf(isJSDOM)('keeps the measured heights while an ancestor is hidden', async () => {
    vi.restoreAllMocks();

    function Test(props: { hidden: boolean }) {
      return (
        <div hidden={props.hidden}>
          <TestVirtualizedList
            estimatedItemHeight={20}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
            items={createItems(200)}
          >
            {renderTallItem}
          </TestVirtualizedList>
        </div>
      );
    }

    const { rerender } = await render(<Test hidden={false} />);
    const virtualizer = screen.getByTestId('virtualizer');
    const getTotalSize = () => virtualizer.style.getPropertyValue('--total-size');
    await waitFor(() => expect(getTotalSize()).toBe('12000px'));

    await rerender(<Test hidden />);
    // The rows report a height of zero, and the estimate is refined once scrolling is idle.
    await act(() => wait(300));
    expect(getTotalSize()).toBe('12000px');

    await rerender(<Test hidden={false} />);
    await act(() => wait(300));
    expect(getTotalSize()).toBe('12000px');
  });

  it.skipIf(isJSDOM)('does not seed the estimate with transient mount measurements', async () => {
    vi.restoreAllMocks();
    const items = createItems(200);

    function Test(props: { rowHeight: number }) {
      return (
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={items}
        >
          {(item) => <TestListItem style={{ height: props.rowHeight }}>{item.label}</TestListItem>}
        </TestVirtualizedList>
      );
    }

    const { rerender } = await render(<Test rowHeight={100} />);
    const virtualizer = screen.getByTestId('virtualizer');

    // The first low estimate mounts more rows than the settled window. Some of these transient
    // measurements remain cached after the range contracts.
    await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThan(4000));
    await rerender(<Test rowHeight={40} />);

    // Only the settled rendered range seeds the collection-wide estimate. Stale 100px entries
    // from rows that already unmounted must not keep the total above 200 × 40 = 8000px.
    await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(7900));
    expect(virtualizer.scrollHeight).toBeLessThanOrEqual(8100);
  });

  it.skipIf(isJSDOM)('defers refining the estimate until a scroll gesture ends', async () => {
    vi.restoreAllMocks();

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
        items={createItems(300)}
      >
        {renderMixedItem}
      </TestVirtualizedList>,
    );

    const virtualizer = screen.getByTestId('virtualizer');

    // The first window only contains 20px rows, which match the estimate, so the total stays at
    // the estimated 300 × 20 = 6000px.
    await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));
    const initialScrollHeight = virtualizer.scrollHeight;

    // Scroll into the region of 100px rows, keeping the gesture alive for longer than the idle
    // window. Refreshing the estimate here would rewrite all 300 rows and move the scrollbar
    // geometry out from under the pointer.
    await act(async () => {
      for (let step = 0; step < 8; step += 1) {
        virtualizer.scrollTop = 2000 + step * 20;
        fireEvent.scroll(virtualizer);
        // eslint-disable-next-line no-await-in-loop
        await new Promise((resolve) => {
          setTimeout(resolve, 40);
        });
      }
    });

    // Newly measured rows still replace their own estimates, so the total moves a little.
    const scrollHeightDuringGesture = virtualizer.scrollHeight;
    expect(scrollHeightDuringGesture).toBeLessThan(initialScrollHeight * 2.5);

    // Once scrolling stops, the average of the measured rows is applied to the whole collection.
    await waitFor(() =>
      expect(virtualizer.scrollHeight).toBeGreaterThan(scrollHeightDuringGesture * 1.5),
    );
  });

  it.skipIf(isJSDOM)(
    'suspends estimate refinement during a scrollbar drag until release',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(300)}
        >
          {renderMixedItem}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');

      await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));
      const initialScrollHeight = virtualizer.scrollHeight;

      // A native scrollbar drag: scroll bursts with a held mouse button and no wheel events.
      // The pauses exceed the scroll-idle window, which on its own would release the deferred
      // refinement mid-drag and move the scrollbar geometry under the pointer.
      fireEvent.mouseDown(virtualizer);
      for (let step = 0; step < 3; step += 1) {
        virtualizer.scrollTop = 2000 + step * 40;
        fireEvent.scroll(virtualizer);
        // eslint-disable-next-line no-await-in-loop
        await act(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, 250);
            }),
        );
      }

      // Newly mounted rows are measured, but their real heights are committed together after the
      // drag so the native scrollbar range stays fixed under the pointer.
      expect(Math.abs(virtualizer.scrollHeight - initialScrollHeight)).toBeLessThanOrEqual(1);

      // Releasing the button ends the drag and applies the deferred refinement.
      fireEvent.mouseUp(virtualizer);
      await waitFor(() =>
        expect(virtualizer.scrollHeight).toBeGreaterThan(initialScrollHeight * 2.5),
      );
    },
  );

  it.skipIf(isJSDOM)(
    'freezes the window where it stands while a scrollbar drag outruns it',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(500)}
        >
          {(item: TestItem) => <TestListItem style={{ height: 20 }}>{item.label}</TestListItem>}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');
      await screen.findByText('Item 1');
      const scrollerRect = virtualizer.getBoundingClientRect();
      const rowAtCenter = () =>
        document
          .elementFromPoint(scrollerRect.left + 10, scrollerRect.top + 50)
          ?.closest('[data-row-index]');

      // A native scrollbar drag: scroll bursts with a held mouse button and no wheel events.
      fireEvent.mouseDown(virtualizer);
      virtualizer.scrollTop = 2000;
      fireEvent.scroll(virtualizer);
      const row = rowAtCenter()!;
      expect(row).toHaveTextContent('Item 103');
      const rowTop = row.getBoundingClientRect().top;

      // The drag moves the scrollport past the window's buffers before the scroll event reaches
      // the page, which is what the compositor paints meanwhile: the window stays where it stood,
      // rather than stuck at the scrollport's edge by rows that were never on screen.
      virtualizer.scrollTop = 4000;
      expect(rowAtCenter()).toBe(row);
      expect(row.getBoundingClientRect().top).toBeCloseTo(rowTop, 0);

      // The scroll event puts the rows where they belong.
      fireEvent.scroll(virtualizer);
      expect(rowAtCenter()).toHaveTextContent('Item 203');

      // Once released, native scrolling moves the rows within the window again.
      fireEvent.mouseUp(virtualizer);
      // The window thaws in the frame after release.
      await act(async () => {
        await waitSingleFrame();
      });
      const centerRow = rowAtCenter()!;
      const centerRowTop = centerRow.getBoundingClientRect().top;
      virtualizer.scrollTop += 40;
      expect(centerRow.getBoundingClientRect().top).toBeCloseTo(centerRowTop - 40, 0);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps geometry frozen when re-dragging through rows demoted by an estimate refresh',
    async () => {
      vi.restoreAllMocks();

      // Three height bands: the middle band is measured mid-drag and later demoted, and its real
      // height must differ from the average the collection settles on, so a stale remeasurement
      // produces an observable geometry change.
      const renderBandedItem = (item: TestItem, index: number) => {
        let height = 20;
        if (index >= 50) {
          height = index < 100 ? 100 : 40;
        }
        return <TestListItem style={{ height }}>{item.label}</TestListItem>;
      };

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(300)}
        >
          {renderBandedItem}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');
      await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));
      const initialScrollHeight = virtualizer.scrollHeight;

      // First drag: measure the 100px band around one window, then move past it so those rows
      // unmount before release. Their deferred heights commit on release, and the estimate
      // refresh that follows demotes them: they are not part of the settled sample, which the
      // 40px band around the release position dominates.
      fireEvent.mouseDown(virtualizer);
      virtualizer.scrollTop = 1500;
      fireEvent.scroll(virtualizer);
      await act(
        () =>
          new Promise((resolve) => {
            setTimeout(resolve, 100);
          }),
      );
      virtualizer.scrollTop = 3500;
      fireEvent.scroll(virtualizer);
      await act(
        () =>
          new Promise((resolve) => {
            setTimeout(resolve, 100);
          }),
      );
      fireEvent.mouseUp(virtualizer);

      await waitFor(() =>
        expect(virtualizer.scrollHeight).toBeGreaterThan(initialScrollHeight + 1000),
      );
      // Let the post-release estimate refresh, including its demotions, settle.
      await act(
        () =>
          new Promise((resolve) => {
            setTimeout(resolve, 400);
          }),
      );

      // Second drag: sweep back through the demoted band. Remeasuring those rows mid-drag must
      // defer like any first measurement instead of committing and moving the scrollbar range.
      const settledScrollHeight = virtualizer.scrollHeight;
      fireEvent.mouseDown(virtualizer);
      for (const row of [60, 72, 84]) {
        virtualizer.scrollTop = Math.round((settledScrollHeight / 300) * row);
        fireEvent.scroll(virtualizer);
        // eslint-disable-next-line no-await-in-loop
        await act(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, 120);
            }),
        );
      }
      await act(
        () =>
          new Promise((resolve) => {
            setTimeout(resolve, 150);
          }),
      );

      expect(Math.abs(virtualizer.scrollHeight - settledScrollHeight)).toBeLessThanOrEqual(1);

      fireEvent.mouseUp(virtualizer);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the viewport pinned to the bottom when the final rows change the total size',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(300)}
        >
          {renderMixedItem}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');

      await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));
      const initialScrollHeight = virtualizer.scrollHeight;

      fireEvent.mouseDown(virtualizer);
      virtualizer.scrollTop = virtualizer.scrollHeight;
      fireEvent.scroll(virtualizer);

      await screen.findByText('Item 300');
      expect(Math.abs(virtualizer.scrollHeight - initialScrollHeight)).toBeLessThanOrEqual(1);

      fireEvent.mouseUp(virtualizer);
      await waitFor(() =>
        expect(virtualizer.scrollHeight).toBeGreaterThan(initialScrollHeight + 100),
      );
      await waitFor(() =>
        expect(
          Math.abs(virtualizer.scrollTop - (virtualizer.scrollHeight - virtualizer.clientHeight)),
        ).toBeLessThanOrEqual(1),
      );
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the final row flush with the scrollport while a scrollbar drag holds the bottom',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(300)}
        >
          {renderMixedItem}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');

      await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));

      // A native scrollbar drag pinned at the very bottom: the browser maps the thumb to the
      // maximum position of the frozen estimate-based geometry.
      fireEvent.mouseDown(virtualizer);
      virtualizer.scrollTop = virtualizer.scrollHeight;
      fireEvent.scroll(virtualizer);

      await screen.findByText('Item 300');

      // Real tail rows are taller than their frozen estimates. Without bottom anchoring the
      // final row would extend past the scrollport and appear clipped while the button is held.
      await waitFor(() =>
        expect(
          Math.abs(
            screen.getByText('Item 300').getBoundingClientRect().bottom -
              virtualizer.getBoundingClientRect().bottom,
          ),
        ).toBeLessThanOrEqual(1),
      );

      fireEvent.mouseUp(virtualizer);

      // Committing the deferred measurements after release must keep the bottom edge flush.
      await waitFor(() =>
        expect(
          Math.abs(
            screen.getByText('Item 300').getBoundingClientRect().bottom -
              virtualizer.getBoundingClientRect().bottom,
          ),
        ).toBeLessThanOrEqual(1),
      );
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the scrollport covered while post-release geometry rewrites re-pin the bottom',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(300)}
        >
          {renderMixedItem}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');
      await waitFor(() => expect(virtualizer.scrollHeight).toBeLessThan(6500));
      const initialScrollHeight = virtualizer.scrollHeight;

      // A native scrollbar drag to the very bottom: a scroll burst with a held mouse button.
      fireEvent.mouseDown(virtualizer);
      virtualizer.scrollTop = virtualizer.scrollHeight;
      fireEvent.scroll(virtualizer);
      await screen.findByText('Item 300');

      // Release commits the deferred drag measurements and the estimate refresh follows; both
      // rewrite the virtual geometry and re-pin the viewport to a new maximum scroll position.
      // Watch every DOM state committed along the way: none may leave part of the scrollport
      // without rows, which the user would see as the list blinking out for a frame.
      const uncoveredStates: string[] = [];
      const observer = new MutationObserver(() => {
        const scrollerRect = virtualizer.getBoundingClientRect();
        let coveredTop = Number.POSITIVE_INFINITY;
        let coveredBottom = Number.NEGATIVE_INFINITY;
        for (const rowElement of virtualizer.querySelectorAll<HTMLElement>('[data-row-index]')) {
          if (rowElement.style.position === 'absolute') {
            continue;
          }
          const rect = rowElement.getBoundingClientRect();
          if (rect.height > 0) {
            coveredTop = Math.min(coveredTop, rect.top);
            coveredBottom = Math.max(coveredBottom, rect.bottom);
          }
        }
        if (coveredTop > scrollerRect.top + 1 || coveredBottom < scrollerRect.bottom - 1) {
          uncoveredStates.push(
            `covered [${coveredTop.toFixed(1)}, ${coveredBottom.toFixed(1)}] of ` +
              `[${scrollerRect.top.toFixed(1)}, ${scrollerRect.bottom.toFixed(1)}] ` +
              `at scrollTop ${virtualizer.scrollTop.toFixed(1)}`,
          );
        }
      });
      observer.observe(virtualizer, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['style'],
      });

      try {
        fireEvent.mouseUp(virtualizer);

        await waitFor(() =>
          expect(virtualizer.scrollHeight).toBeGreaterThan(initialScrollHeight + 100),
        );
        // Let any follow-up estimate refresh and its own re-pin settle as well.
        await act(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, 400);
            }),
        );
      } finally {
        observer.disconnect();
      }

      expect(uncoveredStates).toEqual([]);
      expect(
        Math.abs(virtualizer.scrollTop - (virtualizer.scrollHeight - virtualizer.clientHeight)),
      ).toBeLessThanOrEqual(1);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the heights measured while scrolling across an estimate refresh',
    async () => {
      vi.restoreAllMocks();
      const apiRef = React.createRef<VirtualizerHandle>();

      const renderItem = (item: TestItem, index: number) => (
        <TestListItem style={{ height: 20 + (index % 4) * 10 }}>{item.label}</TestListItem>
      );

      await render(
        <TestVirtualizedList
          apiRef={apiRef}
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(400)}
        >
          {renderItem}
        </TestVirtualizedList>,
      );
      const virtualizer = screen.getByTestId('virtualizer');
      await screen.findByText('Item 1');
      const wait = (ms: number) =>
        act(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, ms);
            }),
        );
      await wait(400);

      // Scroll down in steps much shorter than the rendered window, so every row on the way is
      // mounted and measured, though none of it while the list is at rest. The window has to be
      // laid out before the next step, or the rows only it holds are never measured.
      for (let step = 1; step <= 40; step += 1) {
        virtualizer.scrollTop = step * 100;
        fireEvent.scroll(virtualizer);
        // eslint-disable-next-line no-await-in-loop
        await act(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
            }),
        );
      }
      // The settle pass and the estimate refresh that the settled window calls for. The refresh
      // re-estimates the rows never measured; the ones measured on the way down keep their
      // heights, so an item with only measured rows above it keeps its place.
      await wait(1500);
      const metricsAtRest = apiRef.current?.getItemMetrics(50);
      // The fifty rows above it are 20, 30, 40 and 50 pixels tall in turn, none of them estimated.
      expect(metricsAtRest).toEqual({ offset: 1730, size: 40 });

      // Back into rows measured on the way down: mounting them again measures nothing new.
      virtualizer.scrollTop = 2000;
      fireEvent.scroll(virtualizer);
      await wait(600);

      expect(apiRef.current?.getItemMetrics(50)).toEqual(metricsAtRest);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the content still when the settled window mounts unmeasured rows above it',
    async () => {
      vi.restoreAllMocks();

      // The first rows seed a short estimate, and a block of tall rows sits above the
      // destination, so the rows mounted above it later are all taller than estimated.
      const renderItem = (item: TestItem, index: number) => (
        <TestListItem style={{ height: index >= 250 && index < 300 ? 60 : 20 }}>
          {item.label}
        </TestListItem>
      );

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(1000)}
        >
          {renderItem}
        </TestVirtualizedList>,
      );
      const virtualizer = screen.getByTestId('virtualizer');
      await screen.findByText('Item 1');

      // Jump past the tall rows in one scroll: the whole buffer goes below the viewport, so none
      // of the rows above the destination are mounted or measured.
      virtualizer.scrollTop = 300 * 20;
      fireEvent.scroll(virtualizer);
      await screen.findByText('Item 301');

      const getRowTop = (label: string) => {
        const element = screen.queryByText(label)?.closest<HTMLElement>('[data-row-index]');
        return element == null || element.style.position === 'absolute'
          ? null
          : element.getBoundingClientRect().top;
      };
      await act(async () => {
        await new Promise((resolve) => {
          requestAnimationFrame(resolve);
        });
      });
      const trackedTop = getRowTop('Item 301');
      expect(trackedTop).not.toBe(null);

      // The engine rebalances its buffer a second after the last scroll, mounting the tall rows
      // above the viewport. Watch every frame until well after that and their measurement.
      const disturbances: string[] = [];
      let watching = true;
      const watchFrame = () => {
        if (!watching) {
          return;
        }
        const top = getRowTop('Item 301');
        if (top === null) {
          disturbances.push('Item 301 left the window');
        } else if (Math.abs(top - trackedTop!) > 2) {
          disturbances.push(`Item 301 moved from ${trackedTop!.toFixed(1)} to ${top.toFixed(1)}`);
        }
        requestAnimationFrame(watchFrame);
      };
      requestAnimationFrame(watchFrame);
      try {
        await act(
          () =>
            new Promise((resolve) => {
              setTimeout(resolve, 1600);
            }),
        );
      } finally {
        watching = false;
      }

      expect(disturbances).toEqual([]);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the content anchored when an estimate refresh shrinks the total above the bottom',
    async () => {
      vi.restoreAllMocks();
      const reactGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

      // Tall rows up front seed a high estimate; the short remainder keeps lowering the average
      // as it is measured, so each refresh shrinks the virtual total. A refresh moves every
      // unmeasured row, so the collection is long enough for a small change in the average to
      // shrink the total by more than the distance to the bottom.
      const renderShrinkingItem = (item: TestItem, index: number) => (
        <TestListItem style={{ height: index < 10 ? 100 : 20 }}>{item.label}</TestListItem>
      );

      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
          items={createItems(3000)}
        >
          {renderShrinkingItem}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');
      // The tall rows seed the estimate: wait for it to reach well past the static `3000 × 20`.
      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThan(120000));

      // Scrollbar-drag to the very bottom, release, and let the first refresh settle pinned.
      fireEvent.mouseDown(virtualizer);
      virtualizer.scrollTop = virtualizer.scrollHeight;
      fireEvent.scroll(virtualizer);
      await screen.findByText('Item 3000');
      fireEvent.mouseUp(virtualizer);

      // From here on the list runs on its own: the drag's release, the measurements, and the
      // refreshes all land on later frames. React 18 holds back every update scheduled inside an
      // `act()` scope until the scope ends, so waiting inside one would commit a whole wait's
      // worth of work at once, and nothing in between could be observed. Scroll events are
      // dispatched directly, since `fireEvent` wraps them in `act()`.
      reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
      try {
        await wait(600);

        // Scroll up past the rows measured at the bottom: the engine's buffer spans fifteen rows at
        // the seeded estimate, so settling there measured several dozen of the short rows. The rows
        // this scroll mounts are new samples, so the next idle refresh shrinks the total below the
        // current scroll position and the browser clamps `scrollTop`.
        virtualizer.scrollTop -= 2000;
        virtualizer.dispatchEvent(new Event('scroll'));

        const getTopVisibleRow = () => {
          const scrollerRect = virtualizer.getBoundingClientRect();
          let topRow: { index: number; offset: number } | null = null;
          for (const rowElement of virtualizer.querySelectorAll<HTMLElement>('[data-row-index]')) {
            if (rowElement.style.position === 'absolute') {
              continue;
            }
            const rect = rowElement.getBoundingClientRect();
            if (
              rect.height > 0 &&
              rect.bottom > scrollerRect.top &&
              rect.top < scrollerRect.bottom
            ) {
              if (topRow === null || rect.top < topRow.offset) {
                topRow = { index: Number(rowElement.dataset.rowIndex), offset: rect.top };
              }
            }
          }
          return topRow;
        };

        // The rows for the new position are placed by their estimates, and reach the viewport
        // once they are measured.
        const tracked = await waitFor(() => {
          const row = getTopVisibleRow();
          expect(row).not.toBe(null);
          return row!;
        });
        const trackedElement = virtualizer.querySelector<HTMLElement>(
          `[data-row-index="${tracked.index}"]`,
        );
        expect(trackedElement).not.toBe(null);

        // Watch every committed state until the refresh settles, not just painted frames: the row
        // the user is looking at must stay mounted, as the same element, and must not move on
        // screen even though the geometry rewrite clamps the scroll position. A window committed
        // for a stale position and corrected before the paint would still remount the row, losing
        // its focus and any state inside it.
        const disturbances: string[] = [];
        const observer = new MutationObserver(() => {
          const element = virtualizer.querySelector<HTMLElement>(
            `[data-row-index="${tracked.index}"]`,
          );
          if (element === null || element.style.position === 'absolute') {
            disturbances.push(`row ${tracked.index} left the window`);
            return;
          }
          if (element !== trackedElement) {
            disturbances.push(`row ${tracked.index} was remounted`);
            return;
          }
          const offset = element.getBoundingClientRect().top;
          if (Math.abs(offset - tracked.offset) > 2) {
            disturbances.push(
              `row ${tracked.index} moved from ${tracked.offset.toFixed(1)} to ${offset.toFixed(1)}`,
            );
          }
        });
        observer.observe(virtualizer, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ['style'],
        });

        const scrollHeightBeforeRefresh = virtualizer.scrollHeight;
        try {
          // The refresh fires after the idle window; wait long enough for it and its follow-ups.
          await waitFor(() =>
            expect(virtualizer.scrollHeight).toBeLessThan(scrollHeightBeforeRefresh - 500),
          );
          await wait(400);
        } finally {
          observer.disconnect();
        }

        expect(disturbances).toEqual([]);
      } finally {
        reactGlobals.IS_REACT_ACT_ENVIRONMENT = true;
      }
    },
  );

  it('scrolls to an index with the requested alignment', async () => {
    const apiRef = React.createRef<VirtualizerHandle>();
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
    let scrollTop = 0;

    await render(
      <TestVirtualizedList
        apiRef={apiRef}
        estimatedItemHeight={20}
        overscanPx={0}
        pinnedRowIndex={50}
        render={
          <div
            ref={(element) => {
              if (!element) {
                return;
              }

              Object.defineProperty(element, 'clientHeight', {
                configurable: true,
                value: 100,
              });
              Object.defineProperty(element, 'scrollTop', {
                configurable: true,
                get: () => scrollTop,
              });
              Object.defineProperty(element, 'scrollTo', {
                configurable: true,
                value: (options: ScrollToOptions) => {
                  scrollTop = options.top ?? scrollTop;
                  scrollTo(options);
                },
              });
            }}
            data-testid="virtualizer"
          />
        }
        items={createItems(100)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    const target = screen.getByText('Item 51').parentElement;
    expect(target).toHaveStyle({ position: 'absolute' });

    await act(async () => apiRef.current?.scrollToIndex(50, { align: 'start' }));
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', top: 1000 });
    // The native scroll event arrives a task later, if at all here; the engine is handed the
    // written position before then, so the window follows the write rather than leaving the
    // viewport to the initial rows.
    expect(target).not.toHaveStyle({ position: 'absolute' });
    expect(screen.getByText('Item 51').parentElement).toBe(target);

    await act(async () => apiRef.current?.scrollToIndex(50, { align: 'center' }));
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', top: 960 });

    await act(async () => apiRef.current?.scrollToIndex(50, { align: 'end' }));
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', top: 920 });

    scrollTop = 0;
    await act(async () => apiRef.current?.scrollToIndex(50));
    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', top: 920 });
  });

  it('renders a requested position once the scroll element accepts it', async () => {
    const apiRef = React.createRef<VirtualizerHandle>();
    const scrollTo = vi.fn<(options: ScrollToOptions) => void>();
    let acceptsScroll = false;
    let scrollTop = 0;

    await render(
      <TestVirtualizedList
        apiRef={apiRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={
          <div
            ref={(element) => {
              if (!element) {
                return;
              }

              Object.defineProperty(element, 'clientHeight', {
                configurable: true,
                value: 100,
              });
              Object.defineProperty(element, 'scrollTop', {
                configurable: true,
                get: () => scrollTop,
              });
              Object.defineProperty(element, 'scrollTo', {
                configurable: true,
                value: (options: ScrollToOptions) => {
                  scrollTo(options);
                  // A scrollport without scrollable overflow clamps the write back to the top.
                  if (acceptsScroll) {
                    scrollTop = options.top ?? 0;
                  }
                },
              });
            }}
            data-testid="virtualizer"
          />
        }
        items={createItems(100)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    await act(async () => apiRef.current?.scrollToIndex(50, { align: 'start' }));

    expect(scrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', top: 1000 });
    // The scrollport rejected the write, so the rows stay where they are: a newly opened popup
    // gains its scrollable overflow only on the frame after the one that mounts it.
    expect(screen.queryByText('Item 51')).toBe(null);

    // Once the scrollport can accept it, the retry lands the position and the window follows.
    acceptsScroll = true;
    await waitFor(() => expect(scrollTop).toBe(1000));
    await waitFor(() =>
      expect(screen.getByText('Item 51').parentElement).not.toHaveStyle({ position: 'absolute' }),
    );
  });
  it('exposes imperative scrolling by logical item index', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();
    const handleScrollTo = vi.fn();

    await render(
      <TestVirtualizedList
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={
          <div
            ref={setElementScrollState({
              clientHeight: 60,
              getScrollTop: () => 0,
              scrollTo: handleScrollTo,
            })}
          />
        }
        items={createItems(100)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    act(() => actionsRef.current?.scrollToIndex(50, { align: 'end' }));

    expect(handleScrollTo).toHaveBeenLastCalledWith({ behavior: 'instant', top: 960 });
  });

  it.skipIf(!isJSDOM)('updates estimated size when the prop changes', async () => {
    function Test(props: { estimatedItemHeight: number }) {
      return (
        <TestVirtualizedList
          estimatedItemHeight={props.estimatedItemHeight}
          render={<div ref={setElementClientHeight(20)} data-testid="virtualizer" />}
          items={createItems(3)}
        >
          {(item: TestItem) => <TestListItem>{item.label}</TestListItem>}
        </TestVirtualizedList>
      );
    }

    const { rerender } = await render(<Test estimatedItemHeight={20} />);
    const virtualizer = screen.getByTestId('virtualizer');

    await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('60px'));

    await rerender(<Test estimatedItemHeight={40} />);

    await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('120px'));
  });

  it.skipIf(isJSDOM)('uses real browser geometry to measure and window rows', async () => {
    vi.restoreAllMocks();

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div data-testid="virtualizer" style={{ height: 60, width: 200 }} />}
        items={createItems(100)}
      >
        {(item: TestItem) => (
          <TestListItem style={{ display: 'block', height: 20 }}>{item.label}</TestListItem>
        )}
      </TestVirtualizedList>,
    );

    const virtualizer = screen.getByTestId('virtualizer');
    await waitFor(() => expect(virtualizer.style.getPropertyValue('--total-size')).toBe('2000px'));
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeLessThan(100));

    virtualizer.scrollTop = 200;
    fireEvent.scroll(virtualizer);

    await waitFor(() => expect(screen.queryByText('Item 1')).toBe(null));
    expect(screen.getByText('Item 11')).not.toBe(null);
  });

  it.skipIf(isJSDOM)('supports a max-height constraint without an explicit height', async () => {
    vi.restoreAllMocks();

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        render={<div data-testid="virtualizer" style={{ maxHeight: 60, width: 200 }} />}
        items={createItems(100)}
      >
        {(item: TestItem) => (
          <TestListItem style={{ display: 'block', height: 20 }}>{item.label}</TestListItem>
        )}
      </TestVirtualizedList>,
    );

    const virtualizer = screen.getByTestId('virtualizer');
    await waitFor(() => expect(virtualizer.clientHeight).toBe(60));
    expect(screen.getAllByRole('listitem').length).toBeLessThan(100);
  });

  it.skipIf(isJSDOM)(
    'keeps the viewport covered before scroll events update the window',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={32}
          overscanPx={64}
          render={<div data-testid="virtualizer" style={{ height: 360, width: 200 }} />}
          items={createItems(1000)}
        >
          {(item: TestItem) => (
            <TestListItem style={{ display: 'block', height: 32 }}>{item.label}</TestListItem>
          )}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');
      await waitFor(() =>
        expect(virtualizer.style.getPropertyValue('--total-size')).toBe('32000px'),
      );
      await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeLessThan(1000));

      virtualizer.scrollTop = 128;

      const viewportRect = virtualizer.getBoundingClientRect();
      const initiallyRenderedItems = screen.getAllByRole('listitem');
      const lastInitiallyRenderedItem = initiallyRenderedItems.at(-1) as HTMLElement;
      expect(lastInitiallyRenderedItem.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(
        viewportRect.bottom,
      );

      fireEvent.scroll(virtualizer);
      await waitFor(() => expect(screen.queryByText('Item 1')).toBe(null));
      // A window: the rows covering the scrollport and the engine's buffer of fifteen rows.
      expect(screen.getAllByRole('listitem').length).toBeLessThan(40);

      virtualizer.scrollTop = 0;

      const firstDownwardItem = screen.getAllByRole('listitem')[0];
      expect(firstDownwardItem.getBoundingClientRect().top).toBeLessThanOrEqual(viewportRect.top);
    },
  );

  it.skipIf(isJSDOM)(
    'keeps the viewport covered when measured rows are shorter than their estimate',
    async () => {
      vi.restoreAllMocks();

      await render(
        <TestVirtualizedList
          estimatedItemHeight={100}
          overscanPx={0}
          render={<div data-testid="virtualizer" style={{ height: 60, width: 200 }} />}
          items={createItems(100)}
        >
          {(item: TestItem) => (
            <TestListItem style={{ display: 'block', height: 10 }}>{item.label}</TestListItem>
          )}
        </TestVirtualizedList>,
      );

      const virtualizer = screen.getByTestId('virtualizer');
      const viewportRect = virtualizer.getBoundingClientRect();
      await waitFor(() =>
        expect(virtualizer.style.getPropertyValue('--total-size')).toBe('1000px'),
      );
      await waitFor(() => {
        const renderedItems = screen.getAllByRole('listitem');
        const lastRenderedItem = renderedItems.at(-1) as HTMLElement;
        expect(lastRenderedItem.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(
          viewportRect.bottom + 10,
        );
      });

      virtualizer.scrollTop = 1;
      fireEvent.scroll(virtualizer);
      virtualizer.scrollTop = 20;
      fireEvent.scroll(virtualizer);

      const renderedItems = screen.getAllByRole('listitem');
      const lastRenderedItem = renderedItems.at(-1) as HTMLElement;
      expect(lastRenderedItem.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(
        viewportRect.bottom,
      );
    },
  );

  it('updates the rendered items when scrolled', async () => {
    let scrollTop = 0;

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        render={
          <div
            ref={setElementScrollState({
              clientHeight: 60,
              getScrollTop: () => scrollTop,
              scrollTo: vi.fn(),
            })}
            data-testid="virtualizer"
          />
        }
        items={createItems(100)}
      >
        {(item: TestItem) => (
          // The rows are laid out for real in a browser, and their observers report that height,
          // not the mocked rectangle: declare the height the rest of the test assumes.
          <TestListItem style={{ height: 20 }}>{item.label}</TestListItem>
        )}
      </TestVirtualizedList>,
    );

    const virtualizer = screen.getByTestId('virtualizer');
    scrollTop = 200;
    fireEvent.scroll(virtualizer);

    await waitFor(() => expect(screen.queryByText('Item 1')).toBe(null));
    expect(screen.getByText('Item 11')).not.toBe(null);
  });

  it.skipIf(isJSDOM)(
    'corrects keyboard scrolling after the highlighted row is measured',
    async () => {
      const resizeObserver = mockResizeObserver();
      let scrollTop = 0;
      const handleScrollTo = vi.fn((options: ScrollToOptions) => {
        scrollTop = options.top ?? scrollTop;
      });
      const items = createItems(100);

      // Re-rendered with a fresh collection array each time: array identity may change without the
      // logical destination changing, and the pending correction has to survive that.
      function Test(props: { pass: number }) {
        return (
          <TestVirtualizedList
            data-pass={props.pass}
            estimatedItemHeight={() => 20}
            overscanPx={0}
            scrollToRowIndex={99}
            render={
              <div
                ref={setElementScrollState({
                  clientHeight: 60,
                  getScrollTop: () => scrollTop,
                  scrollTo: handleScrollTo,
                })}
                data-testid="virtualizer"
              />
            }
            items={[...items]}
          >
            {(item: TestItem) => <TestListItem style={{ height: 100 }}>{item.label}</TestListItem>}
          </TestVirtualizedList>
        );
      }

      try {
        const { rerender } = await render(<Test pass={1} />);
        const virtualizer = screen.getByTestId('virtualizer');

        await waitFor(() => expect(handleScrollTo).toHaveBeenCalled());
        const estimatedScrollTop = handleScrollTo.mock.lastCall?.[0].top ?? 0;

        fireEvent.scroll(virtualizer);

        const getActiveRow = () => virtualizer.querySelector<HTMLElement>('[data-row-index="99"]');
        await waitFor(() => expect(getActiveRow()).not.toHaveStyle({ position: 'absolute' }));
        expect(getActiveRow()).toHaveTextContent('Item 100');

        await rerender(<Test pass={2} />);
        handleScrollTo.mockClear();

        await act(async () => resizeObserver.notify(getActiveRow() as HTMLElement, 100));

        await waitFor(() => expect(handleScrollTo).toHaveBeenCalled());
        const correctedScrollTop = handleScrollTo.mock.lastCall?.[0].top ?? 0;
        expect(correctedScrollTop).toBeGreaterThan(estimatedScrollTop);
      } finally {
        resizeObserver.restore();
      }
    },
  );

  it('scrolls the highlighted item into view', async () => {
    let scrollTop = 0;
    const handleScrollTo = vi.fn((options: ScrollToOptions) => {
      scrollTop = options.top ?? scrollTop;
    });

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={20}
        scrollToRowIndex={2}
        render={
          <div
            ref={setElementScrollState({
              clientHeight: 40,
              getScrollTop: () => scrollTop,
              scrollTo: handleScrollTo,
            })}
          />
        }
        items={createItems(10)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    await waitFor(() =>
      expect(handleScrollTo).toHaveBeenLastCalledWith({
        behavior: 'instant',
        top: 20,
      }),
    );
    expect(scrollTop).toBe(20);
  });

  it('uses computed CSS scroll padding when scrolling the highlighted item', async () => {
    let scrollTop = 0;
    const handleScrollTo = vi.fn((options: ScrollToOptions) => {
      scrollTop = options.top ?? scrollTop;
    });

    await render(
      <TestVirtualizedList
        estimatedItemHeight={20}
        overscanPx={0}
        scrollToRowIndex={2}
        style={{ scrollPaddingBottom: 8, scrollPaddingTop: 8 }}
        render={
          <div
            ref={setElementScrollState({
              clientHeight: 40,
              getScrollTop: () => scrollTop,
              scrollTo: handleScrollTo,
            })}
          />
        }
        items={createItems(10)}
      >
        {renderItem}
      </TestVirtualizedList>,
    );

    await waitFor(() =>
      expect(handleScrollTo).toHaveBeenLastCalledWith({
        behavior: 'instant',
        top: 28,
      }),
    );
    expect(scrollTop).toBe(28);
  });

  it('aligns an oversized highlighted item with the start of the viewport', async () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function mockRect(
      this: HTMLElement,
    ) {
      if (this.hasAttribute('data-row-index')) {
        return createDOMRect({ height: 80, width: 200 });
      }

      return createDOMRect({ height: 40, width: 200 });
    });

    let scrollTop = 0;
    const handleScrollTo = vi.fn((options: ScrollToOptions) => {
      scrollTop = options.top ?? scrollTop;
    });

    await render(
      <TestVirtualizedList
        estimatedItemHeight={80}
        overscanPx={0}
        scrollToRowIndex={0}
        render={
          <div
            ref={setElementScrollState({
              clientHeight: 40,
              getScrollTop: () => scrollTop,
              scrollTo: handleScrollTo,
            })}
          />
        }
        items={createItems(3)}
      >
        {renderItemOf(80)}
      </TestVirtualizedList>,
    );

    await waitFor(() => expect(handleScrollTo).toHaveBeenCalled());
    expect(scrollTop).toBe(0);
  });

  it('passes the item and filtered index to estimatedItemHeight', async () => {
    const estimatedItemHeight = vi.fn((item: string, index: number) => item.length + index + 10);

    await render(
      <TestVirtualizedList<string>
        estimatedItemHeight={estimatedItemHeight}
        items={['a', 'longer']}
      >
        {(item) => <TestListItem>{item}</TestListItem>}
      </TestVirtualizedList>,
    );

    await waitFor(() => expect(estimatedItemHeight).toHaveBeenCalledWith('a', 0));
    expect(estimatedItemHeight).toHaveBeenCalledWith('longer', 1);
  });

  it('does not expose totalSize as a data attribute', async () => {
    await render(
      <TestVirtualizedList estimatedItemHeight={20} data-testid="virtualizer" items={[]}>
        {renderItem}
      </TestVirtualizedList>,
    );

    const virtualizer = screen.getByTestId('virtualizer');
    expect(virtualizer).toHaveAttribute('data-empty');
    expect(virtualizer).not.toHaveAttribute('data-totalsize');
  });

  it('warns when the virtualizer is not height-constrained', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      await render(
        <TestVirtualizedList
          estimatedItemHeight={20}
          render={<div ref={setElementClientHeight(2000)} />}
          items={createItems(100)}
        >
          {(item: TestItem) => <TestListItem>{item.label}</TestListItem>}
        </TestVirtualizedList>,
      );

      await waitFor(() =>
        expect(
          warnSpy.mock.calls.some(([message]) =>
            String(message).includes('must have a constrained height or maximum height'),
          ),
        ).toBe(true),
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  describe.skipIf(isJSDOM)('actionsRef: remeasure', () => {
    it('applies a changed estimate callback once remeasure announces it', async () => {
      vi.restoreAllMocks();
      const items = createItems(100);
      const actionsRef = React.createRef<Virtualizer.Actions>();

      function Test(props: { estimatedItemHeight: number }) {
        return (
          <TestVirtualizedList
            actionsRef={actionsRef}
            estimatedItemHeight={() => props.estimatedItemHeight}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 60, width: 200 }} />}
            items={items}
          >
            {(item: TestItem) => (
              <TestListItem style={{ display: 'block', height: 20 }}>{item.label}</TestListItem>
            )}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test estimatedItemHeight={20} />);
      const virtualizer = screen.getByTestId('virtualizer');

      // Every item is 20px tall and estimated at 20px, measured or not.
      await waitFor(() => expect(virtualizer.scrollHeight).toBe(2000));

      // The estimate is derived per collection, so a callback returning something else is not by
      // itself a change the virtualizer goes looking for.
      await rerender(<Test estimatedItemHeight={40} />);
      expect(virtualizer.scrollHeight).toBe(2000);

      await act(async () => {
        actionsRef.current?.remeasure();
      });

      // The handful of mounted items measure 20px; the rest now carry the 40px estimate.
      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThan(3500));
      expect(virtualizer.scrollHeight).toBeLessThanOrEqual(4000);
    });

    it('applies changed per-index estimates once remeasure announces them', async () => {
      vi.restoreAllMocks();
      const items = createItems(100);
      const actionsRef = React.createRef<Virtualizer.Actions>();

      function Test(props: { laterItemHeight: number }) {
        return (
          <TestVirtualizedList
            actionsRef={actionsRef}
            estimatedItemHeight={(_, index) => (index === 0 ? 20 : props.laterItemHeight)}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 60, width: 200 }} />}
            items={items}
          >
            {(item: TestItem) => (
              <TestListItem style={{ display: 'block', height: 20 }}>{item.label}</TestListItem>
            )}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test laterItemHeight={20} />);
      const virtualizer = screen.getByTestId('virtualizer');

      await waitFor(() => expect(virtualizer.scrollHeight).toBe(2000));

      await rerender(<Test laterItemHeight={40} />);
      await act(async () => {
        actionsRef.current?.remeasure();
      });

      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThan(3500));
      expect(virtualizer.scrollHeight).toBeLessThanOrEqual(4000);
    });

    it('re-measures items against the layout they are in now', async () => {
      vi.restoreAllMocks();
      const items = createItems(200);
      const actionsRef = React.createRef<Virtualizer.Actions>();

      function Test(props: { itemHeight: number }) {
        return (
          <TestVirtualizedList
            actionsRef={actionsRef}
            estimatedItemHeight={20}
            overscanPx={0}
            render={<div data-testid="virtualizer" style={{ height: 120, width: 200 }} />}
            items={items}
          >
            {(item: TestItem) => (
              <TestListItem style={{ display: 'block', height: props.itemHeight }}>
                {item.label}
              </TestListItem>
            )}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test itemHeight={60} />);
      const virtualizer = screen.getByTestId('virtualizer');

      // The running average learns 60px from the mounted rows and applies it to the rest.
      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(11900));

      // Scroll away from the top, so the items that measured 60px are no longer mounted and only
      // their cached heights describe them.
      virtualizer.scrollTop = 3000;
      fireEvent.scroll(virtualizer);
      await waitFor(() => expect(virtualizer.scrollTop).toBe(3000));

      await rerender(<Test itemHeight={30} />);

      await act(async () => {
        actionsRef.current?.remeasure();
      });

      // Every cached 60px is discarded, so the total converges on the layout in force now.
      await waitFor(() => expect(virtualizer.scrollHeight).toBeGreaterThanOrEqual(5900), {
        timeout: 3000,
      });
      expect(virtualizer.scrollHeight).toBeLessThanOrEqual(6100);
      // And the viewport stayed where the user left it, which is what remounting to drop the
      // caches would have lost.
      expect(virtualizer.scrollTop).toBeGreaterThan(0);
    });
  });

  describe('prop: enabled', () => {
    it('renders all items when disabled', async () => {
      await render(
        <TestVirtualizedList
          enabled={false}
          estimatedItemHeight={20}
          render={<div ref={setElementClientHeight(40)} />}
          items={createItems(20)}
        >
          {(item: TestItem) => <TestListItem>{item.label}</TestListItem>}
        </TestVirtualizedList>,
      );

      await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(20));
    });

    it('updates the rendered items when enabled changes', async () => {
      function Test(props: { enabled: boolean }) {
        return (
          <TestVirtualizedList
            enabled={props.enabled}
            estimatedItemHeight={20}
            overscanPx={0}
            render={<div ref={setElementClientHeight(40)} />}
            items={createItems(20)}
          >
            {(item: TestItem) => <TestListItem>{item.label}</TestListItem>}
          </TestVirtualizedList>
        );
      }

      const { rerender } = await render(<Test enabled />);

      await waitFor(() => expect(screen.queryByText('Item 20')).toBe(null));

      await rerender(<Test enabled={false} />);
      await waitFor(() => expect(screen.getByText('Item 20')).not.toBe(null));

      await rerender(<Test enabled />);
      await waitFor(() => expect(screen.queryByText('Item 20')).toBe(null));
    });
  });
});

function renderTallItem(item: TestItem) {
  return <TestListItem style={{ height: 60 }}>{item.label}</TestListItem>;
}

/** Short rows up front and tall rows later, so the measured average changes while scrolling. */
function renderMixedItem(item: TestItem, index: number) {
  return <TestListItem style={{ height: index < 50 ? 20 : 100 }}>{item.label}</TestListItem>;
}
