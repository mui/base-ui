import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { screen, act, fireEvent, waitFor, within } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, waitSingleFrame } from '#test-utils';
import { Tree } from '..';

const { render } = createRenderer();

// Measuring the rows and scrolling the list require browser layout.
describe.skipIf(isJSDOM)('<Tree.List /> keyboard scroll-into-view', () => {
  const ROW_HEIGHT = 28;
  const VIEWPORT_HEIGHT = 200;

  interface Item {
    value: string;
    label: string;
  }

  // 100 rows at 28px = 2800px of content vs a 200px viewport, so only ~7 rows
  // fit and keyboard navigation must scroll the container to keep focus visible.
  const ITEMS: Item[] = Array.from({ length: 100 }, (_, i) => ({
    value: `item${i}`,
    label: `Item ${i}`,
  }));

  function renderSizedItem(item: Item) {
    return (
      <Tree.Item
        key={item.value}
        value={item.value}
        style={{
          height: ROW_HEIGHT,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          margin: 0,
          padding: 0,
          border: 0,
        }}
      >
        {item.label}
      </Tree.Item>
    );
  }

  function focusedRow(): HTMLElement {
    return document.activeElement as HTMLElement;
  }

  // Let the focus observer's scroll settle inside `act` so the fail-on-console
  // act guard stays satisfied.
  async function settle(frames = 2) {
    await act(async () => {
      for (let i = 0; i < frames; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await waitSingleFrame();
      }
    });
  }

  async function press(key: string) {
    fireEvent.keyDown(focusedRow(), { key });
    await settle();
  }

  async function renderTree(items = ITEMS) {
    const view = await render(
      <Tree.Root items={items}>
        <Tree.List
          data-testid="list"
          style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
        >
          {renderSizedItem}
        </Tree.List>
      </Tree.Root>,
    );
    const scroller = screen.getByTestId('list');
    return { ...view, scroller };
  }

  function rowIsWithinViewport(row: HTMLElement, scroller: HTMLElement) {
    const rowRect = row.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    return rowRect.top >= scrollerRect.top - 1 && rowRect.bottom <= scrollerRect.bottom + 1;
  }

  it('reveals the focused row when the list becomes scrollable after mount', async () => {
    await render(
      <Tree.Root items={ITEMS}>
        <Tree.List style={{ height: VIEWPORT_HEIGHT }}>{renderSizedItem}</Tree.List>
      </Tree.Root>,
    );
    const list = screen.getByRole('tree');
    list.style.overflow = 'auto';
    act(() => screen.getByRole('treeitem', { name: 'Item 0' }).focus());
    expect(list.scrollTop).toBe(0);
    await press('End');
    expect(focusedRow().dataset.itemValue).toBe('item99');
    expect(rowIsWithinViewport(focusedRow(), list)).toBe(true);
  });

  it('pins focus to the bottom edge on End and back to the top on Home', async () => {
    const { scroller } = await renderTree();
    await settle();

    await act(async () => {
      (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
    });

    await press('End');
    expect(focusedRow().dataset.itemValue).toBe('item99');
    expect(scroller.scrollTop).toBeGreaterThan(0);
    expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true);

    await press('Home');
    expect(focusedRow().dataset.itemValue).toBe('item0');
    expect(scroller.scrollTop).toBe(0);
    expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true);
  });

  // Seven whole rows fit in the list. The second page ends at the edge of the tree.
  it.each([
    { name: 'PageDown', start: 0, next: 7, edge: 9 },
    { name: 'PageUp', start: 9, next: 2, edge: 0 },
  ])(
    'moves focus by one page with $name and stops at the edge',
    async ({ name, start, next, edge }) => {
      const { user, scroller } = await renderTree(ITEMS.slice(0, 10));
      const rows = within(scroller).getAllByRole('treeitem');
      act(() => rows[start].focus());
      expect(rowIsWithinViewport(rows[next], scroller)).toBe(false);

      await user.keyboard(`{${name}}`);
      expect(rows[next]).toHaveFocus();
      expect(rowIsWithinViewport(rows[next], scroller)).toBe(true);

      await user.keyboard(`{${name}}`);
      expect(rows[edge]).toHaveFocus();
      expect(rowIsWithinViewport(rows[edge], scroller)).toBe(true);
    },
  );

  it('shows the start of a row taller than the list when focus moves to it', async () => {
    await render(
      <Tree.Root items={ITEMS.slice(0, 3)}>
        <Tree.List
          data-testid="list"
          style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
        >
          {(item: Item) => (
            <Tree.Item
              value={item.value}
              style={{
                height: item.value === 'item1' ? 3 * VIEWPORT_HEIGHT : ROW_HEIGHT,
                boxSizing: 'border-box',
                margin: 0,
                padding: 0,
                border: 0,
              }}
            >
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    const scroller = screen.getByTestId('list');
    act(() => screen.getByRole('treeitem', { name: 'Item 0' }).focus());

    await press('ArrowDown');

    const tallRow = screen.getByRole('treeitem', { name: 'Item 1' });
    expect(tallRow).toHaveFocus();
    expect(tallRow.getBoundingClientRect().top).toBeCloseTo(
      scroller.getBoundingClientRect().top,
      0,
    );
  });

  it('keeps the focused row visible while navigating back up with ArrowUp', async () => {
    const { scroller } = await renderTree();
    await settle();

    await act(async () => {
      (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
    });

    await press('End');
    const scrollTopAtBottom = scroller.scrollTop;

    let index = 99;
    for (let i = 0; i < 30; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await press('ArrowUp');
      index -= 1;
      expect(focusedRow().dataset.itemValue).toBe(`item${index}`);
      expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true);
    }

    expect(scroller.scrollTop).toBeLessThan(scrollTopAtBottom);
  });

  it('keeps the focused row inside the scrollport of a bordered list with a horizontal scrollbar', async () => {
    await render(
      <Tree.Root items={ITEMS}>
        <Tree.List
          data-testid="list"
          style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto', border: '12px solid' }}
        >
          {(item: Item) => (
            <Tree.Item
              key={item.value}
              value={item.value}
              style={{ height: ROW_HEIGHT, width: 480, boxSizing: 'border-box', margin: 0 }}
            >
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    const scroller = screen.getByTestId('list');
    await settle();
    await act(async () => {
      (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
    });

    for (let i = 0; i < 10; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await press('ArrowDown');
    }

    const scrollportBottom =
      scroller.getBoundingClientRect().top + scroller.clientTop + scroller.clientHeight;
    expect(focusedRow().getBoundingClientRect().bottom).toBeLessThanOrEqual(scrollportBottom + 1);
  });

  it('keeps the focused row inside the scrollport of a scaled list', async () => {
    await render(
      <div style={{ transform: 'scale(0.5)', transformOrigin: 'top left' }}>
        <Tree.Root items={ITEMS}>
          <Tree.List
            data-testid="list"
            style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
          >
            {renderSizedItem}
          </Tree.List>
        </Tree.Root>
      </div>,
    );
    const scroller = screen.getByTestId('list');
    await settle();
    await act(async () => {
      (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
    });

    for (let i = 0; i < 10; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await press('ArrowDown');
    }

    const rowRect = focusedRow().getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    expect(rowRect.top).toBeGreaterThanOrEqual(scrollerRect.top - 1);
    expect(rowRect.bottom).toBeLessThanOrEqual(scrollerRect.bottom + 1);
    // Scrolled just enough: the row sits at the bottom edge.
    expect(scrollerRect.bottom - rowRect.bottom).toBeLessThan(ROW_HEIGHT / 2);
  });

  it("keeps the row's scroll margin, scaled with it, inside the scrollport of a scaled list", async () => {
    const SCALE = 0.5;
    const SCROLL_MARGIN = 40;
    await render(
      <div style={{ transform: `scale(${SCALE})`, transformOrigin: 'top left' }}>
        <Tree.Root items={ITEMS}>
          <Tree.List
            data-testid="list"
            style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
          >
            {(item: Item) => (
              <Tree.Item
                value={item.value}
                style={{ height: ROW_HEIGHT, margin: 0, scrollMarginBottom: SCROLL_MARGIN }}
              >
                {item.label}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </div>,
    );
    const scroller = screen.getByTestId('list');
    await settle();
    await act(async () => {
      (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
    });

    for (let i = 0; i < 10; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await press('ArrowDown');
    }

    const gap =
      scroller.getBoundingClientRect().bottom - focusedRow().getBoundingClientRect().bottom;
    expect(Math.abs(gap - SCROLL_MARGIN * SCALE)).toBeLessThan(1);
  });

  // The scroll container is a plain `overflow: auto` list — not positioned, so
  // it isn't the rows' `offsetParent`. When the whole tree sits far down the
  // page, a row's `offsetParent`-relative offset is its page offset, which the
  // focus scroll must NOT confuse for its offset within the container. Before
  // the fix this jumped the list to the bottom the first time a row was focused.
  describe('when the container is unpositioned and far down the page', () => {
    async function renderTreeFarDownThePage() {
      const view = await render(
        <React.Fragment>
          <div style={{ height: 1500 }} />
          <Tree.Root items={ITEMS}>
            <Tree.List
              data-testid="list"
              style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
            >
              {renderSizedItem}
            </Tree.List>
          </Tree.Root>
        </React.Fragment>,
      );
      const scroller = screen.getByTestId('list');
      return { ...view, scroller };
    }

    it('does not scroll when focusing a row that is already visible at the top', async () => {
      const { scroller } = await renderTreeFarDownThePage();
      await settle();

      expect(scroller.scrollTop).toBe(0);

      await act(async () => {
        (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
      });
      await settle();

      expect(scroller.scrollTop).toBe(0);
      expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true);
    });

    it('still scrolls the container (not the page) to follow keyboard navigation', async () => {
      const { scroller } = await renderTreeFarDownThePage();
      await settle();

      await act(async () => {
        (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
      });
      await settle();
      const pageScrollY = window.scrollY;

      for (let i = 0; i < 30; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await press('ArrowDown');
      }

      expect(focusedRow().dataset.itemValue).toBe('item30');
      expect(scroller.scrollTop).toBeGreaterThan(0);
      expect(window.scrollY).toBe(pageScrollY);
      expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true);
    });
  });

  it('scrolls the page when the list runs past the bottom of the window', async () => {
    const offset = window.innerHeight - 2 * ROW_HEIGHT;
    try {
      await render(
        <div style={{ paddingTop: offset, paddingBottom: window.innerHeight }}>
          <Tree.Root items={ITEMS}>
            <Tree.List style={{ height: 600, width: 240, overflow: 'auto' }}>
              {renderSizedItem}
            </Tree.List>
          </Tree.Root>
        </div>,
      );
      // Earlier tests leave the page scrolled.
      window.scrollTo(0, 0);
      await settle();

      await act(async () => {
        (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
      });
      expect(window.scrollY).toBe(0);

      for (let i = 0; i < 5; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await press('ArrowDown');
      }

      expect(focusedRow().dataset.itemValue).toBe('item5');
      expect(focusedRow().getBoundingClientRect().bottom).toBeLessThanOrEqual(
        window.innerHeight + 1,
      );
    } finally {
      window.scrollTo(0, 0);
    }
  });

  it('does not scroll the page when the scrolled list already shows the focused row', async () => {
    try {
      await render(
        <div style={{ paddingBottom: 4 * window.innerHeight }}>
          <Tree.Root items={ITEMS}>
            <Tree.List
              data-testid="list"
              style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
            >
              {renderSizedItem}
            </Tree.List>
          </Tree.Root>
        </div>,
      );
      const scroller = screen.getByTestId('list');
      window.scrollTo(0, 0);
      await settle();

      await act(async () => {
        (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
      });
      expect(window.scrollY).toBe(0);

      await press('End');

      expect(focusedRow().dataset.itemValue).toBe('item99');
      expect(scroller.scrollTop).toBeGreaterThan(0);
      expect(window.scrollY).toBe(0);
      expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true);
    } finally {
      window.scrollTo(0, 0);
    }
  });

  it('keeps the page position when the list scrolls the focused row into view on a scrolled page', async () => {
    const offset = 2 * window.innerHeight;
    try {
      await render(
        <div style={{ paddingTop: offset, paddingBottom: 4 * window.innerHeight }}>
          <Tree.Root items={ITEMS}>
            <Tree.List
              data-testid="list"
              style={{ height: VIEWPORT_HEIGHT, width: 240, overflow: 'auto' }}
            >
              {renderSizedItem}
            </Tree.List>
          </Tree.Root>
        </div>,
      );
      const scroller = screen.getByTestId('list');
      const pageScroll = offset - 100;
      window.scrollTo(0, pageScroll);
      await settle();

      await act(async () => {
        (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
      });
      expect(window.scrollY).toBe(pageScroll);

      await press('End');

      expect(focusedRow().dataset.itemValue).toBe('item99');
      expect(scroller.scrollTop).toBeGreaterThan(0);
      expect(window.scrollY).toBe(pageScroll);
      expect(focusedRow().getBoundingClientRect().bottom).toBeLessThanOrEqual(
        window.innerHeight + 1,
      );
    } finally {
      window.scrollTo(0, 0);
    }
  });

  it('does not scroll the page while a smooth list scroll brings the focused row into view', async () => {
    try {
      await render(
        <div style={{ paddingBottom: 4 * window.innerHeight }}>
          <Tree.Root items={ITEMS}>
            <Tree.List
              data-testid="list"
              style={{
                height: VIEWPORT_HEIGHT,
                width: 240,
                overflow: 'auto',
                scrollBehavior: 'smooth',
              }}
            >
              {renderSizedItem}
            </Tree.List>
          </Tree.Root>
        </div>,
      );
      const scroller = screen.getByTestId('list');
      window.scrollTo(0, 0);
      await settle();

      await act(async () => {
        (screen.getByText('Item 0').closest('[role="treeitem"]') as HTMLElement).focus();
      });
      expect(window.scrollY).toBe(0);

      await press('End');

      expect(focusedRow().dataset.itemValue).toBe('item99');
      expect(window.scrollY).toBe(0);
      await waitFor(() => expect(rowIsWithinViewport(focusedRow(), scroller)).toBe(true));
      expect(window.scrollY).toBe(0);
    } finally {
      window.scrollTo(0, 0);
    }
  });
});

describe('<Tree.List /> state', () => {
  interface Item {
    value: string;
    label: string;
  }

  function List() {
    const renderItem = (item: Item) => <Tree.Item value={item.value}></Tree.Item>;
    return <Tree.List data-testid="list">{renderItem}</Tree.List>;
  }

  it('is disabled with the tree', async () => {
    const { setProps } = await render(
      <Tree.Root items={[{ value: 'a', label: 'A' }]} disabled>
        <List />
      </Tree.Root>,
    );

    expect(screen.getByTestId('list')).toHaveAttribute('data-disabled');
    expect(screen.getByTestId('list')).not.toHaveAttribute('data-empty');

    await setProps({ disabled: false });
    expect(screen.getByTestId('list')).not.toHaveAttribute('data-disabled');
  });
});

describe('<Tree.List /> prop: children', () => {
  const ITEMS: Tree.DefaultItem[] = [
    {
      value: 'fruits',
      label: 'Fruits',
      children: [
        { value: 'apple', label: 'Apple' },
        { value: 'banana', label: 'Banana' },
      ],
    },
    { value: 'vegetables', label: 'Vegetables' },
  ];

  function TreeItems({ items }: { items: readonly Tree.DefaultItem[] }) {
    return items.map((item) => (
      <React.Fragment key={item.value}>
        <Tree.Item value={item.value}>
          <Tree.ItemExpansionTrigger />
          {item.label}
        </Tree.Item>
        {item.children && <TreeItems items={item.children} />}
      </React.Fragment>
    ));
  }

  function getRenderedItemIds(container: HTMLElement = document.body) {
    return within(container)
      .getAllByRole('treeitem')
      .map((item) => item.dataset.itemValue);
  }

  it('renders the plain children of an item only while it is expanded', async () => {
    const { user } = await render(
      <Tree.Root items={ITEMS}>
        <Tree.List>
          <TreeItems items={ITEMS} />
        </Tree.List>
      </Tree.Root>,
    );
    expect(getRenderedItemIds()).toEqual(['fruits', 'vegetables']);

    await act(async () => {
      screen.getByRole('treeitem', { name: 'Fruits' }).focus();
    });
    await user.keyboard('{ArrowRight}');
    expect(getRenderedItemIds()).toEqual(['fruits', 'apple', 'banana', 'vegetables']);

    await user.keyboard('{ArrowLeft}');
    expect(getRenderedItemIds()).toEqual(['fruits', 'vegetables']);
  });

  it('moves focus with the keyboard through the plain children of an item it expands', async () => {
    const { user } = await render(
      <Tree.Root items={ITEMS}>
        <Tree.List>
          <TreeItems items={ITEMS} />
        </Tree.List>
      </Tree.Root>,
    );
    await act(async () => {
      screen.getByRole('treeitem', { name: 'Fruits' }).focus();
    });

    await user.keyboard('{ArrowRight}');
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('treeitem', { name: 'Apple' }));
  });

  it('renders nothing for the plain children that the filter hides', async () => {
    await render(
      <Tree.FilterProvider value="ban">
        <Tree.Root items={ITEMS}>
          <Tree.List>
            <TreeItems items={ITEMS} />
          </Tree.List>
        </Tree.Root>
      </Tree.FilterProvider>,
    );
    expect(getRenderedItemIds()).toEqual(['fruits', 'banana']);
  });

  it('reports an item in view that the plain children do not render', async () => {
    const { user } = await render(
      <Tree.Root items={ITEMS}>
        <Tree.List>
          <TreeItems items={ITEMS.map(({ children, ...item }) => item)} />
        </Tree.List>
      </Tree.Root>,
    );

    await expect(() =>
      user.click(screen.getByRole('button', { name: 'Expand Fruits' })),
    ).toErrorDev('The item "apple" is in view, but the children of <Tree.List> don\'t render it');
  });

  it('hides the collapsed plain children of a tree nested in a row of a function child', async () => {
    await render(
      <Tree.Root items={[{ value: 'outer', label: 'Outer' }]}>
        <Tree.List>
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value}>
              {item.label}
              <Tree.Root items={ITEMS}>
                <Tree.List data-testid="nested">
                  <TreeItems items={ITEMS} />
                </Tree.List>
              </Tree.Root>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    expect(getRenderedItemIds(screen.getByTestId('nested'))).toEqual(['fruits', 'vegetables']);
  });

  it('hides the collapsed plain rows of a tree with Tree.ActionProvider nested in a row of a function child', async () => {
    await render(
      <Tree.Root items={[{ value: 'outer', label: 'Outer' }]}>
        <Tree.List>
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value}>
              {item.label}
              <Tree.ActionProvider>
                <Tree.Root
                  items={[
                    {
                      value: 'fruits',
                      label: 'Fruits',
                      children: [{ value: 'apple', label: 'Apple' }],
                    },
                    { value: 'vegetables', label: 'Vegetables' },
                  ]}
                >
                  <Tree.List data-testid="nested">
                    {['fruits', 'apple', 'vegetables'].map((id) => (
                      <Tree.Item key={id} value={id}>
                        <Tree.Summary>{id}</Tree.Summary>
                      </Tree.Item>
                    ))}
                  </Tree.List>
                </Tree.Root>
              </Tree.ActionProvider>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    expect(
      Array.from(
        screen.getByTestId('nested').querySelectorAll<HTMLElement>('[role="row"]'),
        (row) => row.dataset.itemValue,
      ),
    ).toEqual(['fruits', 'vegetables']);
  });
});
