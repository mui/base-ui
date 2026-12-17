import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';
import type { TreeItemTransaction } from '../store/types';

type Transaction = TreeItemTransaction<Tree.DefaultItem>;

function groupGroceries(items: readonly Tree.DefaultItem[]) {
  return Tree.createItems(items).groupBy((item) =>
    item.value === 'fruit' || item.value === 'vegetables' ? 'Fresh' : 'Bakery',
  );
}

const GROCERIES: Tree.DefaultItem[] = [
  {
    value: 'fruit',
    label: 'Fruit',
    children: [
      { value: 'apple', label: 'Apple' },
      { value: 'banana', label: 'Banana' },
    ],
  },
  { value: 'vegetables', label: 'Vegetables' },
  { value: 'bread', label: 'Bread' },
  { value: 'bagels', label: 'Bagels' },
];

const toItem = (label: string): Tree.DefaultItem => ({ value: label.toLowerCase(), label });
const PANTRY = ['Almond', 'Cashew', 'Hazelnut', 'Pecan', 'Walnut', 'Chia', 'Flax', 'Sesame'].map(
  toItem,
);
const NUT_COUNT = 5;

/** The pantry in two groups, split before the item at `split`. */
function splitPantry(split: number) {
  const nuts = new Set(PANTRY.slice(0, split));
  return Tree.createItems(PANTRY).groupBy((item) => (nuts.has(item) ? 'Nuts' : 'Seeds'));
}

const GROUPED_PANTRY = splitPantry(NUT_COUNT);

describeTree('<Tree.Group />', ({ renderElement, renderToString, parts }) => {
  function TreeItems(props: { items: readonly Tree.DefaultItem[] }) {
    return props.items.map((item) => (
      <React.Fragment key={item.value}>
        <parts.Item value={item.value} data-testid={item.value}>
          {item.label}
        </parts.Item>
        {item.children && <TreeItems items={item.children} />}
      </React.Fragment>
    ));
  }

  function GroupedTree(props: {
    showBakeryLabel?: boolean;
    /** Passes each group a copy of its items. */
    copyItems?: boolean;
    actionsRef?: React.RefObject<Tree.Root.Actions<Tree.DefaultItem> | null>;
    onItemsChange?: (items: Tree.DefaultItem[]) => void;
  }) {
    const { showBakeryLabel = true, copyItems = false, actionsRef, onItemsChange } = props;
    const [groceries, setGroceries] = React.useState(GROCERIES);
    const items = React.useMemo(() => groupGroceries(groceries), [groceries]);
    return (
      <parts.Root
        items={items}
        defaultExpandedValue={['fruit']}
        actionsRef={actionsRef}
        onItemsChange={(nextItems) => {
          onItemsChange?.(nextItems);
          setGroceries(nextItems);
        }}
      >
        <parts.List aria-label="Groceries">
          {items.groups.map((group) => (
            <Tree.Group
              key={group.reactKey}
              items={copyItems ? group.items.slice() : group.items}
              data-testid={group.key}
            >
              {(showBakeryLabel || group.key !== 'Bakery') && (
                <Tree.GroupLabel>{group.key}</Tree.GroupLabel>
              )}
              <Tree.Collection>
                {(item: Tree.DefaultItem) => (
                  <parts.Item value={item.value} data-testid={item.value}>
                    {item.label}
                  </parts.Item>
                )}
              </Tree.Collection>
            </Tree.Group>
          ))}
        </parts.List>
      </parts.Root>
    );
  }

  function FilteredTree(props: { value: string; copyItems?: boolean }) {
    return (
      <Tree.FilterProvider value={props.value}>
        <GroupedTree copyItems={props.copyItems} />
      </Tree.FilterProvider>
    );
  }

  it('is named by its label and holds its items', async () => {
    const { getGroupByLabel, getItemByLabel } = await renderElement(<GroupedTree />);

    const bakery = getGroupByLabel('Bakery');
    expect(bakery).toContainElement(getItemByLabel('Bread'));
    expect(bakery).not.toContainElement(getItemByLabel('Fruit'));
  });

  it('removes the association when the label unmounts', async () => {
    const { setProps } = await renderElement(<GroupedTree />);
    expect(screen.getByTestId('Bakery')).toHaveAttribute('aria-labelledby');

    await setProps({ showBakeryLabel: false });
    expect(screen.getByTestId('Bakery')).not.toHaveAttribute('aria-labelledby');
  });

  it('counts the positions of the top-level items among the items of their group', async () => {
    const { getItemByLabel } = await renderElement(<GroupedTree />);

    expect(getItemByLabel('Bread')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bread')).toHaveAttribute('aria-setsize', '2');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '2');
    expect(getItemByLabel('Vegetables')).toHaveAttribute('aria-posinset', '2');
    expect(getItemByLabel('Vegetables')).toHaveAttribute('aria-setsize', '2');
    // Nested items count among their siblings.
    expect(getItemByLabel('Banana')).toHaveAttribute('aria-posinset', '2');
    expect(getItemByLabel('Banana')).toHaveAttribute('aria-setsize', '2');
    expect(getItemByLabel('Banana')).toHaveAttribute('aria-level', '2');
  });

  it('renders expanded descendants in their group and removes them on collapse', async () => {
    const { getItemByLabel, getGroupByLabel, user } = await renderElement(<GroupedTree />);
    const fruit = getItemByLabel('Fruit');
    const fresh = getGroupByLabel('Fresh');
    expect(fresh).toContainElement(getItemByLabel('Apple'));

    await act(async () => fruit.focus());
    await user.keyboard('{ArrowLeft}');
    expect(screen.queryByTestId('apple')).toBeNull();

    await user.keyboard('{ArrowRight}');
    expect(fresh).toContainElement(getItemByLabel('Apple'));
  });

  it('lets the arrow keys move between groups', async () => {
    const { getItemByLabel, user } = await renderElement(<GroupedTree />);

    await act(async () => getItemByLabel('Vegetables').focus());
    await user.keyboard('{ArrowDown}');
    expect(getItemByLabel('Bread')).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(getItemByLabel('Vegetables')).toHaveFocus();
  });

  it('hides while the filter hides all its items', async () => {
    const { setProps } = await renderElement(<FilteredTree value="" />);
    expect(screen.getByTestId('Fresh')).not.toHaveAttribute('hidden');

    await setProps({ value: 'bagel' });
    expect(screen.getByTestId('Fresh')).toHaveAttribute('hidden');
    expect(screen.getByTestId('Bakery')).not.toHaveAttribute('hidden');

    await setProps({ value: '' });
    expect(screen.getByTestId('Fresh')).not.toHaveAttribute('hidden');
  });

  it('finds its group from a copy of its items', async () => {
    const { setProps } = await renderElement(<FilteredTree value="" copyItems />);
    expect(screen.getByTestId('Fresh')).not.toHaveAttribute('hidden');

    await setProps({ value: 'bagel' });
    expect(screen.getByTestId('Fresh')).toHaveAttribute('hidden');
  });

  it('counts the positions among the items of the group the filter shows', async () => {
    // Matches Banana, which keeps Fruit, and Bagels.
    const { getItemByLabel } = await renderElement(<FilteredTree value="ba" />);

    expect(getItemByLabel('Fruit')).toHaveAttribute('aria-setsize', '1');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '1');
  });

  it('counts the positions across the tree and warns without grouped items', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { getItemByLabel } = await renderElement(
      <parts.Root items={GROCERIES}>
        <parts.List aria-label="Groceries">
          {groupGroceries(GROCERIES).groups.map((group) => (
            <Tree.Group key={group.reactKey} items={group.items}>
              <Tree.GroupLabel>{group.key}</Tree.GroupLabel>
              <TreeItems items={group.items} />
            </Tree.Group>
          ))}
        </parts.List>
      </parts.Root>,
    );

    expect(getItemByLabel('Bread')).toHaveAttribute('aria-posinset', '3');
    expect(getItemByLabel('Bread')).toHaveAttribute('aria-setsize', '4');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(
      /\.Group> is rendered, but the items of <\w+\.Root> aren't grouped/,
    );
  });

  it('requires the group items when rendering a collection', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      renderElement(
        <parts.Root items={groupGroceries(GROCERIES)}>
          <parts.List>
            <Tree.Group>
              <Tree.Collection>{(item: Tree.DefaultItem) => item.label}</Tree.Collection>
            </Tree.Group>
          </parts.List>
        </parts.Root>,
      ),
    ).rejects.toThrow(/items=\{group.items\}/);
  });

  it('throws in the function child of the list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      renderElement(
        <parts.Root items={groupGroceries(GROCERIES)}>
          <parts.List>
            {(item: Tree.DefaultItem) => (
              <Tree.Group>
                <parts.Item value={item.value}>{item.label}</parts.Item>
              </Tree.Group>
            )}
          </parts.List>
        </parts.Root>,
      ),
    ).rejects.toThrow(/\.Group> cannot be placed in the function child of </);
  });

  describe('with only some rows rendered', () => {
    // Renders the first `rows` rows of each group. Like a virtualized list, it calls
    // `useVisibleItems` as it renders some rows.
    function PantryRows(props: {
      groups: readonly Tree.ItemGroup<Tree.DefaultItem, string>[];
      rows: readonly number[];
    }) {
      Tree.useVisibleItems();
      return props.groups.map((group, index) => (
        <Tree.Group key={group.reactKey} items={group.items} data-testid={group.key}>
          <TreeItems items={group.items.slice(0, props.rows[index])} />
        </Tree.Group>
      ));
    }

    function PantryTree(props: { split?: number; rows?: readonly number[]; filter?: string }) {
      const { split = NUT_COUNT, rows = [2, 2], filter } = props;
      const items = React.useMemo(() => splitPantry(split), [split]);
      const tree = (
        <parts.Root items={items}>
          <parts.List aria-label="Pantry">
            <PantryRows groups={items.groups} rows={rows} />
          </parts.List>
        </parts.Root>
      );
      return filter === undefined ? (
        tree
      ) : (
        <Tree.FilterProvider value={filter}>{tree}</Tree.FilterProvider>
      );
    }

    it('counts the positions among all the items of the group', async () => {
      const { getItemByLabel, getAllTreeItemIds } = await renderElement(<PantryTree />);
      expect(getAllTreeItemIds()).toEqual(['almond', 'cashew', 'chia', 'flax']);

      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-setsize', '5');
      expect(getItemByLabel('Flax')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Flax')).toHaveAttribute('aria-setsize', '3');
    });

    it('renders the positions on the server', () => {
      renderToString(<PantryTree />);

      expect(screen.getByTestId('cashew')).toHaveAttribute('aria-posinset', '2');
      expect(screen.getByTestId('cashew')).toHaveAttribute('aria-setsize', '5');
      expect(screen.getByTestId('flax')).toHaveAttribute('aria-posinset', '2');
      expect(screen.getByTestId('flax')).toHaveAttribute('aria-setsize', '3');
    });

    it('counts the positions again when the groups change', async () => {
      const { getItemByLabel, setProps } = await renderElement(<PantryTree />);
      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-setsize', '5');

      // Pecan and Walnut move to the second group, which renders them first.
      await setProps({ split: 3 });

      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-setsize', '3');
      expect(getItemByLabel('Walnut')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Walnut')).toHaveAttribute('aria-setsize', '5');
    });

    it('hides while the filter hides all its items, whether its rows render or not', async () => {
      // The nuts render none of their rows.
      const { setProps } = await renderElement(<PantryTree rows={[0, 2]} filter="" />);
      expect(screen.getByTestId('Nuts')).not.toHaveAttribute('hidden');

      await setProps({ filter: 'chia' });
      expect(screen.getByTestId('Nuts')).toHaveAttribute('hidden');
      expect(screen.getByTestId('Seeds')).not.toHaveAttribute('hidden');

      await setProps({ filter: 'cashew' });
      expect(screen.getByTestId('Nuts')).not.toHaveAttribute('hidden');
      expect(screen.getByTestId('Seeds')).toHaveAttribute('hidden');
    });
  });

  describe('in a virtualized tree', () => {
    /** How many rows the window renders. */
    const WINDOW_SIZE = 3;

    // Renders the rows of the items in view from `start`, in the groups they belong to. A
    // group without a row in the window doesn't render.
    function WindowedRows(props: { start: number }) {
      const visibleItems = Tree.useVisibleItems<Tree.DefaultItem>();
      const rows = visibleItems.slice(props.start, props.start + WINDOW_SIZE);
      return GROUPED_PANTRY.groups.map((group) => {
        const groupRows = rows.filter((row) =>
          group.items.some((item) => item.value === row.value),
        );
        return groupRows.length === 0 ? null : (
          <Tree.Group key={group.reactKey} items={group.items} data-testid={group.key}>
            {groupRows.map((item) => (
              <parts.Item key={item.value} value={item.value}>
                {item.label}
              </parts.Item>
            ))}
          </Tree.Group>
        );
      });
    }

    function WindowedPantryTree(
      props: Partial<Tree.Root.Props<Tree.DefaultItem, boolean>> & { initialStart?: number },
    ) {
      const { initialStart = 0, onItemHighlighted, ...other } = props;
      const [start, setStart] = React.useState(initialStart);
      return (
        <parts.Root
          items={GROUPED_PANTRY}
          onItemHighlighted={(itemValue, eventDetails) => {
            onItemHighlighted?.(itemValue, eventDetails);
            // Brings the index into the window, as a virtualizer's `scrollToIndex()` does.
            const index = eventDetails.index;
            if (eventDetails.reason !== 'pointer' && index !== -1) {
              setStart((current) => Math.min(index, Math.max(current, index - WINDOW_SIZE + 1)));
            }
          }}
          {...other}
        >
          <parts.List aria-label="Pantry">
            <WindowedRows start={start} />
          </parts.List>
        </parts.Root>
      );
    }

    it('counts the positions of a group while the next one is not rendered', async () => {
      const { getAllTreeItemIds, getItemByLabel } = await renderElement(<WindowedPantryTree />);
      expect(getAllTreeItemIds()).toEqual(['almond', 'cashew', 'hazelnut']);
      expect(screen.queryByTestId('Seeds')).toBe(null);

      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-setsize', '5');
    });

    it('moves with ArrowDown from the last item of a group to the first item of the next', async () => {
      const onItemHighlighted = vi.fn();
      const view = await renderElement(
        <WindowedPantryTree initialStart={2} onItemHighlighted={onItemHighlighted} />,
      );
      expect(view.getAllTreeItemIds()).toEqual(['hazelnut', 'pecan', 'walnut']);
      act(() => view.getItemRoot('walnut').focus());
      onItemHighlighted.mockClear();

      fireEvent.keyDown(view.getItemRoot('walnut'), { key: 'ArrowDown' });

      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(onItemHighlighted.mock.lastCall).toEqual([
        'chia',
        expect.objectContaining({ reason: 'keyboard', index: 5 }),
      ]);
      expect(view.getItemRoot('chia')).toHaveFocus();
      expect(view.getItemByLabel('Chia')).toHaveAttribute('aria-posinset', '1');
      expect(view.getItemByLabel('Chia')).toHaveAttribute('aria-setsize', '3');
    });

    it('selects the items of every group with Ctrl+A, rendered or not', async () => {
      const onSelectedValueChange = vi.fn();
      const view = await renderElement(
        <WindowedPantryTree multiple onSelectedValueChange={onSelectedValueChange} />,
      );
      expect(view.getAllTreeItemIds()).toEqual(['almond', 'cashew', 'hazelnut']);
      act(() => view.getItemRoot('almond').focus());

      fireEvent.keyDown(view.getItemRoot('almond'), { key: 'a', ctrlKey: true });

      expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
      expect(onSelectedValueChange.mock.lastCall![0]).toEqual(PANTRY.map((item) => item.value));
    });
  });

  describe('applyTransaction()', () => {
    it.each([
      {
        name: 'adding a top-level item',
        run: (transaction: Transaction) =>
          transaction.add({ value: 'rye', label: 'Rye' }, { parentValue: null, index: 0 }),
      },
      {
        name: 'moving a top-level item',
        run: (transaction: Transaction) =>
          transaction.move('bread', { parentValue: null, index: 0 }),
      },
      {
        name: 'removing a top-level item',
        run: (transaction: Transaction) => transaction.remove('bread'),
      },
      {
        name: 'moving a nested item to the top level',
        run: (transaction: Transaction) => transaction.move('apple', { parentValue: null }),
      },
      {
        name: 'moving a top-level item into another',
        run: (transaction: Transaction) => transaction.move('vegetables', { parentValue: 'fruit' }),
      },
    ])('rejects $name', async ({ run }) => {
      const actionsRef = React.createRef<Tree.Root.Actions<Tree.DefaultItem>>();
      const onItemsChange = vi.fn();
      await renderElement(<GroupedTree actionsRef={actionsRef} onItemsChange={onItemsChange} />);

      await expect(actionsRef.current!.applyTransaction(run)).rejects.toThrow(
        /can't add, move, or remove the top-level items of a grouped/,
      );
      expect(onItemsChange).not.toHaveBeenCalled();
      expect(actionsRef.current!.getChildValues(null)).toEqual([
        'fruit',
        'vegetables',
        'bread',
        'bagels',
      ]);
    });

    it('applies the changes inside an item', async () => {
      const actionsRef = React.createRef<Tree.Root.Actions<Tree.DefaultItem>>();
      const { getItemByLabel } = await renderElement(<GroupedTree actionsRef={actionsRef} />);
      expect(getItemByLabel('Banana')).toHaveAttribute('aria-posinset', '2');

      await act(() =>
        actionsRef.current!.applyTransaction((transaction) => {
          transaction.remove('apple');
          transaction.add({ value: 'cherry', label: 'Cherry' }, { parentValue: 'fruit' });
        }),
      );

      expect(actionsRef.current!.getChildValues('fruit')).toEqual(['banana', 'cherry']);
      expect(getItemByLabel('Cherry')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Banana')).toHaveAttribute('aria-posinset', '1');
      expect(getItemByLabel('Bread')).toHaveAttribute('aria-setsize', '2');
    });
  });
});
