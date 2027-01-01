import * as React from 'react';
import { expect, vi, describe, beforeEach, it } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import {
  createRenderer,
  createDOMRect,
  isJSDOM,
  setElementClientHeight,
  setElementScrollState,
} from '#test-utils';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { Virtualizer } from './Virtualizer';

interface TestItem {
  id: number;
  label: string;
}

function createItems(count: number): TestItem[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    label: `Item ${index + 1}`,
  }));
}

/**
 * A listbox assembled from plain elements, standing in for an application that drops the
 * virtualizer into a list Base UI knows nothing about. Nothing here publishes a virtualization
 * host, so these tests exercise the `items` prop path end to end.
 */
function TestListbox(
  props: {
    items: TestItem[];
    activeIndex?: Virtualizer.ActiveIndex | null | undefined;
  } & Omit<Virtualizer.Props<TestItem>, 'children' | 'getItemKey' | 'items'>,
) {
  const { activeIndex, items, ...virtualizerProps } = props;
  const activeItemIndex = typeof activeIndex === 'object' ? activeIndex?.index : activeIndex;

  return (
    <Virtualizer<TestItem>
      activeIndex={activeIndex}
      getItemKey={(item) => item.id}
      items={items}
      role="listbox"
      {...virtualizerProps}
    >
      {(item, index, itemProps) => (
        <div
          {...itemProps}
          role="option"
          aria-selected={false}
          tabIndex={-1}
          style={{ height: 20 }}
        >
          {item.label}
          {index === activeItemIndex ? ' (active)' : ''}
        </div>
      )}
    </Virtualizer>
  );
}

describe('<Virtualizer /> standalone', () => {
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

  it('windows a collection passed through the items prop', async () => {
    await render(
      <TestListbox
        estimatedItemHeight={20}
        overscanPx={20}
        render={<div ref={setElementClientHeight(60)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    // Three rows cover the scrollport, and the engine keeps a buffer of at least fifteen estimated
    // rows around the window. At the top of the list, the half that would sit above the first row
    // goes below the window instead.
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(19));

    expect(screen.getByText('Item 5')).not.toBe(null);
    expect(screen.queryByText('Item 20')).toBe(null);
    expect(screen.getByTestId('virtualizer').style.getPropertyValue('--total-size')).toBe('2000px');
  });

  it('supplies accessibility metadata to the item renderer', async () => {
    await render(
      <TestListbox
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(60)} />}
        items={createItems(100)}
      />,
    );

    const firstOption = await screen.findByText('Item 1');

    expect(firstOption).toHaveAttribute('aria-posinset', '1');
    expect(firstOption).toHaveAttribute('aria-setsize', '100');
    expect(firstOption).toHaveAttribute('data-index', '0');
  });

  it('updates the metadata when the collection is filtered', async () => {
    const { setProps } = await render(
      <TestListbox
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(60)} />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');
    await setProps({ items: createItems(100).slice(0, 3) });

    await waitFor(() => expect(screen.getByText('Item 1')).toHaveAttribute('aria-setsize', '3'));
  });

  it('keeps the active item mounted outside the rendered window', async () => {
    await render(
      <TestListbox
        activeIndex={{ index: 50, scroll: false }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} />}
        items={createItems(100)}
      />,
    );

    const activeOption = await screen.findByText(/Item 51/);

    expect(activeOption.parentElement).toHaveStyle({ position: 'absolute' });
  });

  it('keeps DOM focus on the active item when it re-enters the rendered window', async () => {
    const { setProps } = await render(
      <TestListbox
        activeIndex={{ index: 60, scroll: false }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    const activeOption = await screen.findByText(/Item 61/);
    await act(async () => {
      activeOption.focus();
    });
    expect(document.activeElement).toBe(activeOption);

    // The activation now asks for the row to be scrolled in, so the retained proxy is replaced by
    // the real row. A list that moves DOM focus with a roving tabindex loses it here if the
    // element is remounted rather than reused.
    await setProps({ activeIndex: { index: 60 } });
    await waitFor(() => expect(screen.getByTestId('virtualizer').scrollTop).toBeGreaterThan(1000));

    // Guards against the assertion below passing vacuously: the row must genuinely have been
    // promoted out of the offscreen proxy and back into the laid-out window.
    expect(activeOption.parentElement).toHaveStyle({ display: 'flow-root' });
    expect(screen.getByText(/Item 61/)).toBe(activeOption);
    expect(document.activeElement).toBe(activeOption);
  });

  it('keeps DOM focus on the active item when it leaves the rendered window', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();
    await render(
      <TestListbox
        actionsRef={actionsRef}
        activeIndex={{ index: 0, scroll: false }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    const activeOption = await screen.findByText(/Item 1 /);
    await act(async () => {
      activeOption.focus();
    });
    expect(document.activeElement).toBe(activeOption);

    await act(async () => {
      actionsRef.current?.scrollToIndex(80, { align: 'start' });
    });
    await waitFor(() => expect(screen.getByTestId('virtualizer').scrollTop).toBe(1600));

    // The row is now outside the window and retained only as the offscreen focus proxy.
    expect(activeOption.parentElement).toHaveStyle({ position: 'absolute' });
    expect(screen.getByText(/Item 1 /)).toBe(activeOption);
    expect(document.activeElement).toBe(activeOption);
  });

  it('keeps a scrolled item clear of an inset the request carries', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();
    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={
          <div
            ref={setElementClientHeight(40)}
            data-testid="virtualizer"
            style={{ scrollPaddingTop: 50 }}
          />
        }
        items={createItems(100)}
      />,
    );
    const virtualizer = screen.getByTestId('virtualizer');

    // Without one, the scrollport's own `scroll-padding-top` is what the row rests below.
    await act(async () => {
      actionsRef.current?.scrollToIndex(80, { align: 'start' });
    });
    await waitFor(() => expect(virtualizer.scrollTop).toBe(1550));

    // The request's own inset takes its place, so an overlay whose height depends on the row
    // being scrolled to needs no style write before the call.
    await act(async () => {
      actionsRef.current?.scrollToIndex(80, { align: 'start', paddingStart: 10 });
    });
    await waitFor(() => expect(virtualizer.scrollTop).toBe(1590));

    // And the same at the end edge, which `align: 'end'` rests the row against.
    await act(async () => {
      actionsRef.current?.scrollToIndex(80, { align: 'end', paddingEnd: 12 });
    });
    await waitFor(() => expect(virtualizer.scrollTop).toBe(1592));
  });

  it('keeps an activated item clear of the inset the activation carries', async () => {
    const { setProps } = await render(
      <TestListbox
        activeIndex={{ index: 0, scroll: false }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );
    const virtualizer = screen.getByTestId('virtualizer');

    // The declarative path carries the inset with the index, so a consumer with a sticky overlay
    // never has to scroll by hand to leave room for it.
    await setProps({ activeIndex: { index: 60, align: 'start', paddingStart: 40 } });
    await waitFor(() => expect(virtualizer.scrollTop).toBe(1160));

    // A different inset alone is not a new activation, so nothing moves until the index changes.
    await setProps({ activeIndex: { index: 60, align: 'start', paddingStart: 10 } });
    await flushMicrotasks();
    expect(virtualizer.scrollTop).toBe(1160);

    await setProps({ activeIndex: { index: 70, align: 'start', paddingStart: 10 } });
    await waitFor(() => expect(virtualizer.scrollTop).toBe(1390));
  });

  it.skipIf(isJSDOM)(
    'scrolls the active item into view while virtualization is disabled',
    async () => {
      vi.restoreAllMocks();

      const { setProps } = await render(
        <TestListbox
          activeIndex={0}
          enabled={false}
          render={<div data-testid="virtualizer" style={{ height: 40 }} />}
          items={createItems(100)}
        />,
      );
      const virtualizer = screen.getByTestId('virtualizer');
      expect(virtualizer.scrollTop).toBe(0);

      // Nothing else scrolls a standalone list. The row is laid out natively, so it is brought
      // into view from where it is: below the scrollport, so it lands at the bottom edge.
      await setProps({ activeIndex: 60 });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(1180));

      // And an alignment is honored the same way it is while windowing.
      await setProps({ activeIndex: { index: 30, align: 'start' } });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(600));

      // A pointer highlight still leaves the viewport alone.
      await setProps({ activeIndex: { index: 90, scroll: false } });
      await flushMicrotasks();
      expect(virtualizer.scrollTop).toBe(600);
    },
  );

  it.skipIf(isJSDOM)(
    'scrolls to an index on request while virtualization is disabled',
    async () => {
      vi.restoreAllMocks();
      const actionsRef = React.createRef<Virtualizer.Actions>();

      await render(
        <TestListbox
          actionsRef={actionsRef}
          enabled={false}
          render={<div data-testid="virtualizer" style={{ height: 40 }} />}
          items={createItems(100)}
        />,
      );
      const virtualizer = screen.getByTestId('virtualizer');

      await act(async () => {
        actionsRef.current?.scrollToIndex(60, { align: 'start' });
      });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(1200));

      // The rows are laid out natively here, but the request's inset applies just the same.
      await act(async () => {
        actionsRef.current?.scrollToIndex(60, { align: 'start', paddingStart: 25 });
      });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(1175));
    },
  );

  it.skipIf(isJSDOM)(
    'scrolls the active item into view under a scaled ancestor while virtualization is disabled',
    async () => {
      vi.restoreAllMocks();

      // A popup mid entrance animation: rects are scaled, scroll offsets are not.
      function Test(props: { activeIndex: Virtualizer.ActiveIndex }) {
        return (
          <div style={{ transform: 'scale(0.5)', transformOrigin: '0 0' }}>
            <TestListbox
              activeIndex={props.activeIndex}
              enabled={false}
              render={<div data-testid="virtualizer" style={{ height: 40 }} />}
              items={createItems(100)}
            />
          </div>
        );
      }

      const { rerender } = await render(<Test activeIndex={0} />);
      const virtualizer = screen.getByTestId('virtualizer');

      await rerender(<Test activeIndex={60} />);
      await waitFor(() => expect(virtualizer.scrollTop).toBe(1180));

      await rerender(<Test activeIndex={{ index: 30, align: 'start' }} />);
      await waitFor(() => expect(virtualizer.scrollTop).toBe(600));
    },
  );

  it.skipIf(isJSDOM)(
    'scrolls the active item into view in a fractional-height scrollport while virtualization is disabled',
    async () => {
      vi.restoreAllMocks();

      // A popup sized by its positioner is rarely a whole number of pixels tall; that must not
      // read as a transform.
      const { setProps } = await render(
        <TestListbox
          activeIndex={0}
          enabled={false}
          render={<div data-testid="virtualizer" style={{ height: 40.4 }} />}
          items={createItems(100)}
        />,
      );
      const virtualizer = screen.getByTestId('virtualizer');

      await setProps({ activeIndex: 60 });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(1180));

      await setProps({ activeIndex: { index: 30, align: 'start' } });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(600));
    },
  );

  it.skipIf(isJSDOM)(
    'scrolls the active item into view in a padded, bordered content-box scrollport while virtualization is disabled',
    async () => {
      vi.restoreAllMocks();

      // Everything the content box leaves out has to be put back before the rect is compared
      // to it. (A horizontal scrollbar belongs to the same term; the test browser hides them.)
      const { setProps } = await render(
        <TestListbox
          activeIndex={0}
          enabled={false}
          render={
            <div
              data-testid="virtualizer"
              style={{ boxSizing: 'content-box', height: 40.4, padding: 5, border: '2px solid' }}
            />
          }
          items={createItems(100)}
        />,
      );
      const virtualizer = screen.getByTestId('virtualizer');

      // Rows start after the top padding: row 60 ends at 1225, in a 50px client height.
      await setProps({ activeIndex: 60 });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(1175));

      await setProps({ activeIndex: { index: 30, align: 'start' } });
      await waitFor(() => expect(virtualizer.scrollTop).toBe(605));
    },
  );

  it('scrolls the active item into view when it changes', async () => {
    const { setProps } = await render(
      <TestListbox
        activeIndex={0}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText(/Item 1 /);
    await setProps({ activeIndex: 60 });

    const virtualizer = screen.getByTestId('virtualizer');
    await waitFor(() => expect(virtualizer.scrollTop).toBeGreaterThan(1000));
    await waitFor(() => expect(screen.getByText(/Item 61/)).not.toBe(null));
  });

  it('does not scroll for an activation that opts out', async () => {
    const { setProps } = await render(
      <TestListbox
        activeIndex={{ index: 0, scroll: false }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText(/Item 1 /);
    await setProps({ activeIndex: { index: 60, scroll: false } });

    await screen.findByText(/Item 61/);
    expect(screen.getByTestId('virtualizer').scrollTop).toBe(0);
  });

  it('does not rescroll when an unchanged activation is passed as a new object', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();
    const { setProps } = await render(
      <TestListbox
        actionsRef={actionsRef}
        activeIndex={{ index: 60 }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    const virtualizer = screen.getByTestId('virtualizer');
    await waitFor(() => expect(virtualizer.scrollTop).toBeGreaterThan(1000));

    // Move the viewport elsewhere, then let an unrelated render pass an equal but fresh object.
    // Inline activations are recreated on every render, so identity must not count as a new one.
    await act(async () => {
      actionsRef.current?.scrollToIndex(0, { align: 'start' });
    });
    await waitFor(() => expect(virtualizer.scrollTop).toBe(0));

    await setProps({ activeIndex: { index: 60 } });
    await flushMicrotasks();

    expect(virtualizer.scrollTop).toBe(0);
  });

  it('honors the alignment carried by the activation', async () => {
    const { setProps } = await render(
      <TestListbox
        activeIndex={{ index: 0 }}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText(/Item 1 /);
    await setProps({ activeIndex: { index: 60, align: 'start' } });

    // `start` puts the row's own offset at the top, rather than the bottom edge `auto` would pick.
    await waitFor(() => expect(screen.getByTestId('virtualizer').scrollTop).toBe(1200));
  });

  it('exposes imperative scrolling through actionsRef', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();

    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');

    await act(async () => {
      actionsRef.current?.scrollToIndex(80, { align: 'start' });
    });

    await waitFor(() => expect(screen.getByTestId('virtualizer').scrollTop).toBe(1600));
    await waitFor(() => expect(screen.getByText('Item 81')).not.toBe(null));
  });

  it.skipIf(isJSDOM)('scrolls appended items from a descendant layout effect', async () => {
    vi.restoreAllMocks();
    const actionsRef = React.createRef<Virtualizer.Actions>();
    function FollowTail({ count }: { count: number }) {
      useIsoLayoutEffect(() => {
        if (count > 3) {
          actionsRef.current?.scrollToIndex(count - 1, { align: 'end' });
        }
      }, [count]);
      return null;
    }
    function Test() {
      const [items, setItems] = React.useState(() => createItems(3));
      return (
        <React.Fragment>
          <button onClick={() => setItems(createItems(6))}>append</button>
          <TestListbox
            items={items}
            enabled={false}
            actionsRef={actionsRef}
            trailing={<FollowTail count={items.length} />}
            render={<div data-testid="virtualizer" style={{ height: 40 }} />}
          />
        </React.Fragment>
      );
    }
    const { user } = await render(<Test />);
    await user.click(screen.getByRole('button', { name: 'append' }));
    expect(screen.getByTestId('virtualizer').scrollTop).toBe(80);
  });

  it('answers imperative calls for the committed collection while a transition is pending', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();
    // The shorter collection never finishes rendering: the committed 100-row list stays on screen.
    const pending = new Promise<void>(() => {});
    let scrollTop = 0;

    function Test() {
      const [items, setItems] = React.useState(() => createItems(100));
      return (
        <React.Fragment>
          <button
            type="button"
            onClick={() =>
              React.startTransition(() =>
                setItems(createItems(10).map((item) => ({ ...item, label: `Short ${item.id}` }))),
              )
            }
          >
            shrink
          </button>
          <React.Suspense fallback={null}>
            <Virtualizer<TestItem>
              actionsRef={actionsRef}
              estimatedItemHeight={20}
              getItemKey={(item) => item.id}
              items={items}
              overscanPx={0}
              render={
                <div
                  ref={setElementScrollState({
                    clientHeight: 40,
                    getScrollTop: () => scrollTop,
                    scrollTo(options) {
                      scrollTop = options.top ?? scrollTop;
                    },
                  })}
                  data-testid="virtualizer"
                />
              }
              role="listbox"
            >
              {(item, _, itemProps) => {
                if (item.label.startsWith('Short')) {
                  throw pending;
                }
                return (
                  <div {...itemProps} role="option" aria-selected={false} style={{ height: 20 }}>
                    {item.label}
                  </div>
                );
              }}
            </Virtualizer>
          </React.Suspense>
        </React.Fragment>
      );
    }

    const { user } = await render(<Test />);
    await screen.findByText('Item 1');

    await user.click(screen.getByRole('button', { name: 'shrink' }));
    // Still the committed collection: the transition is suspended, not shown.
    expect(screen.getByText('Item 1')).not.toBe(null);

    await act(async () => {
      actionsRef.current?.scrollToIndex(50, { align: 'start' });
    });

    expect(scrollTop).toBe(1000);
  });

  it('exposes item geometry through actionsRef, including outside the rendered window', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();

    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');

    // The point of the accessor: geometry for a row the window has never mounted.
    expect(screen.queryByText('Item 81')).toBe(null);
    expect(actionsRef.current?.getItemMetrics(80)).toEqual({ offset: 1600, size: 20 });
    expect(actionsRef.current?.getItemMetrics(0)).toEqual({ offset: 0, size: 20 });
    expect(actionsRef.current?.getItemMetrics(100)).toBe(null);
    expect(actionsRef.current?.getItemMetrics(-1)).toBe(null);
  });

  it.skipIf(isJSDOM)('remeasures the rows of the non-windowed layout', async () => {
    vi.restoreAllMocks();
    const actionsRef = React.createRef<Virtualizer.Actions>();

    // Rows are 30px tall against a 20px estimate: measured geometry differs from estimated.
    await render(
      <Virtualizer<TestItem>
        actionsRef={actionsRef}
        enabled={false}
        estimatedItemHeight={20}
        getItemKey={(item) => item.id}
        items={createItems(20)}
        render={<div data-testid="virtualizer" style={{ height: 40 }} />}
        role="listbox"
      >
        {(item, _, itemProps) => (
          <div {...itemProps} role="option" aria-selected={false} style={{ height: 30 }}>
            {item.label}
          </div>
        )}
      </Virtualizer>,
    );

    await waitFor(() => expect(actionsRef.current?.getItemMetrics(1)?.offset).toBe(30));

    // Clearing the cache must not leave the rows on their estimates: every one of them is laid
    // out and can be measured on the spot.
    await act(async () => {
      actionsRef.current?.remeasure();
    });
    expect(actionsRef.current?.getItemMetrics(1)).toEqual({ offset: 30, size: 30 });
    expect(actionsRef.current?.getItemMetrics(19)).toEqual({ offset: 570, size: 30 });
  });

  it('maps a scroll position back to the item at it', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();

    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');

    expect(actionsRef.current?.getIndexAtOffset(0)).toBe(0);
    expect(actionsRef.current?.getIndexAtOffset(19)).toBe(0);
    expect(actionsRef.current?.getIndexAtOffset(20)).toBe(1);
    expect(actionsRef.current?.getIndexAtOffset(1610)).toBe(80);

    // A scroll position cannot fall outside the collection, so both ends clamp.
    expect(actionsRef.current?.getIndexAtOffset(-100)).toBe(0);
    expect(actionsRef.current?.getIndexAtOffset(1_000_000)).toBe(99);
  });

  it('round-trips an index through its scroll position', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();

    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');

    for (const index of [0, 1, 37, 80, 99]) {
      const metrics = actionsRef.current?.getItemMetrics(index);
      expect(metrics).not.toBe(null);
      expect(actionsRef.current?.getIndexAtOffset(metrics!.offset)).toBe(index);
    }
  });

  it('reports geometry in scroll coordinates, offset by the scrollport padding', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();

    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        overscanPx={0}
        style={{ paddingTop: 10, paddingBottom: 0 }}
        render={<div ref={setElementClientHeight(40)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');

    // The engine counts rows alone; a consumer holds a `scrollTop`. The padding between the two
    // coordinate spaces is the component's to account for, not the caller's.
    await waitFor(() =>
      expect(actionsRef.current?.getItemMetrics(80)).toEqual({ offset: 1610, size: 20 }),
    );
    expect(actionsRef.current?.getIndexAtOffset(1610)).toBe(80);
    expect(actionsRef.current?.getIndexAtOffset(9)).toBe(0);
  });

  it.skipIf(isJSDOM)('follows scrollport padding that moves between its edges', async () => {
    vi.restoreAllMocks();

    const actionsRef = React.createRef<Virtualizer.Actions>();
    const items = createItems(100);

    function Test(props: { paddingTop: number; paddingBottom: number }) {
      return (
        <TestListbox
          actionsRef={actionsRef}
          estimatedItemHeight={20}
          overscanPx={0}
          style={{ boxSizing: 'border-box', height: 100, ...props }}
          items={items}
        />
      );
    }

    const { rerender } = await render(<Test paddingTop={16} paddingBottom={0} />);
    await screen.findByText('Item 1');
    await waitFor(() => expect(actionsRef.current?.getItemMetrics(0)?.offset).toBe(16));
    // The first size reports read the padding too; let them pass, so that only the change is left
    // to notice it.
    await act(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, 300);
        }),
    );

    await rerender(<Test paddingTop={0} paddingBottom={16} />);
    await waitFor(() => expect(actionsRef.current?.getItemMetrics(0)?.offset).toBe(0));
  });

  it('returns no geometry for an empty collection', async () => {
    const actionsRef = React.createRef<Virtualizer.Actions>();

    await render(
      <TestListbox
        actionsRef={actionsRef}
        estimatedItemHeight={20}
        render={<div ref={setElementClientHeight(60)} />}
        items={[]}
      />,
    );

    expect(actionsRef.current?.getIndexAtOffset(0)).toBe(null);
    expect(actionsRef.current?.getItemMetrics(0)).toBe(null);
  });

  it('renders every item when virtualization is disabled', async () => {
    await render(
      <TestListbox
        enabled={false}
        estimatedItemHeight={20}
        render={<div ref={setElementClientHeight(60)} />}
        items={createItems(30)}
      />,
    );

    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(30));
  });

  it('renders the empty state without a collection', async () => {
    await render(
      <TestListbox
        estimatedItemHeight={20}
        render={<div ref={setElementClientHeight(60)} data-testid="virtualizer" />}
        items={[]}
      />,
    );

    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByTestId('virtualizer')).toHaveAttribute('data-empty');
  });

  it('updates the rendered window when scrolled', async () => {
    await render(
      <TestListbox
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(60)} data-testid="virtualizer" />}
        items={createItems(100)}
      />,
    );

    await screen.findByText('Item 1');

    const virtualizer = screen.getByTestId('virtualizer');
    virtualizer.scrollTop = 400;
    fireEvent.scroll(virtualizer);

    await waitFor(() => expect(screen.getByText('Item 21')).not.toBe(null));
    expect(screen.queryByText('Item 1')).toBe(null);
  });

  it('preserves row identity when items are recreated', async () => {
    const { setProps } = await render(
      <TestListbox
        estimatedItemHeight={20}
        overscanPx={0}
        render={<div ref={setElementClientHeight(60)} />}
        items={createItems(100)}
      />,
    );

    const firstOption = await screen.findByText('Item 1');

    // `getItemKey` resolves the same keys, so recreating the item objects must update the mounted
    // rows in place rather than remount them.
    await setProps({ items: createItems(100) });

    await waitFor(() => expect(screen.getByText('Item 1')).toBe(firstOption));
  });
});
