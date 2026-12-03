import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';
import type { TreeItemTransaction } from '../store/types';

type Transaction = TreeItemTransaction<Tree.DefaultItem>;

interface ShelfGroup {
  label: string;
  items: Tree.DefaultItem[];
}

function createShelfItems(groups: readonly ShelfGroup[]) {
  return Tree.createItems(groups, {
    getId: (item) => item.id,
    getLabel: (item) => item.label,
    getChildren: (item) => item.children,
    setChildren: (item, children) => ({ ...item, children }),
  });
}

/** Puts the top-level items back in their groups, which keep as many as they had. */
function regroup(groups: readonly ShelfGroup[], items: readonly Tree.DefaultItem[]): ShelfGroup[] {
  let start = 0;
  return groups.map((group) => {
    const end = start + group.items.length;
    const next = { ...group, items: items.slice(start, end) };
    start = end;
    return next;
  });
}

const GROCERIES: ShelfGroup[] = [
  {
    label: 'Fresh',
    items: [
      {
        id: 'fruit',
        label: 'Fruit',
        children: [
          { id: 'apple', label: 'Apple' },
          { id: 'banana', label: 'Banana' },
        ],
      },
      { id: 'vegetables', label: 'Vegetables' },
    ],
  },
  {
    label: 'Bakery',
    items: [
      { id: 'bread', label: 'Bread' },
      { id: 'bagels', label: 'Bagels' },
    ],
  },
];

const toItem = (label: string): Tree.DefaultItem => ({ id: label.toLowerCase(), label });
const PANTRY = ['Almond', 'Cashew', 'Hazelnut', 'Pecan', 'Walnut', 'Chia', 'Flax', 'Sesame'].map(
  toItem,
);
const NUT_COUNT = 5;

/** The pantry in two groups, split before the item at `split`. */
function splitPantry(split: number): ShelfGroup[] {
  return [
    { label: 'Nuts', items: PANTRY.slice(0, split) },
    { label: 'Seeds', items: PANTRY.slice(split) },
  ];
}

const PANTRY_GROUPS = splitPantry(NUT_COUNT);

describeTree('<Tree.Group />', ({ renderElement, renderToString, parts, controls }) => {
  function TreeItems(props: { items: readonly Tree.DefaultItem[] }) {
    return props.items.map((item) => (
      <React.Fragment key={item.id}>
        <parts.Item itemId={item.id} data-testid={item.id}>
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
    const [groups, setGroups] = React.useState(GROCERIES);
    const items = React.useMemo(() => createShelfItems(groups), [groups]);
    return (
      <parts.Root
        items={items}
        defaultExpandedItems={['fruit']}
        actionsRef={actionsRef}
        onItemsChange={(nextItems) => {
          onItemsChange?.(nextItems);
          setGroups((current) => regroup(current, nextItems));
        }}
      >
        <parts.List aria-label="Groceries">
          {groups.map((group) => (
            <Tree.Group
              key={group.label}
              items={copyItems ? group.items.slice() : group.items}
              data-testid={group.label}
            >
              {(showBakeryLabel || group.label !== 'Bakery') && (
                <Tree.GroupLabel>{group.label}</Tree.GroupLabel>
              )}
              <TreeItems items={group.items} />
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

  it.skipIf(controls)('describes each of its items with its label', async () => {
    const { getItemByLabel, setProps } = await renderElement(<GroupedTree />);
    expect(getItemByLabel('Apple')).toHaveAccessibleDescription('Fresh');
    expect(getItemByLabel('Bread')).toHaveAccessibleDescription('Bakery');

    await setProps({ showBakeryLabel: false });
    expect(getItemByLabel('Bread')).not.toHaveAttribute('aria-describedby');
  });

  it.skipIf(!controls)('does not describe its rows, which its label row precedes', async () => {
    const { getItemByLabel } = await renderElement(<GroupedTree />);
    expect(getItemByLabel('Bread')).not.toHaveAttribute('aria-describedby');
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
      <parts.Root items={GROCERIES.flatMap((group) => group.items)}>
        <parts.List aria-label="Groceries">
          {GROCERIES.map((group) => (
            <Tree.Group key={group.label} items={group.items}>
              <Tree.GroupLabel>{group.label}</Tree.GroupLabel>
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

  it('throws in the function child of the list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      renderElement(
        <parts.Root items={createShelfItems(GROCERIES)}>
          <parts.List>
            {(item: Tree.DefaultItem) => (
              <Tree.Group>
                <parts.Item itemId={item.id}>{item.label}</parts.Item>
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
    function PantryRows(props: { groups: readonly ShelfGroup[]; rows: readonly number[] }) {
      Tree.useVisibleItems();
      return props.groups.map((group, index) => (
        <Tree.Group key={group.label} items={group.items} data-testid={group.label}>
          <TreeItems items={group.items.slice(0, props.rows[index])} />
        </Tree.Group>
      ));
    }

    function PantryTree(props: { split?: number; rows?: readonly number[]; filter?: string }) {
      const { split = NUT_COUNT, rows = [2, 2], filter } = props;
      const groups = React.useMemo(() => splitPantry(split), [split]);
      const items = React.useMemo(() => createShelfItems(groups), [groups]);
      const tree = (
        <parts.Root items={items}>
          <parts.List aria-label="Pantry">
            <PantryRows groups={groups} rows={rows} />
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
      return PANTRY_GROUPS.map((group) => {
        const groupRows = rows.filter((row) => group.items.some((item) => item.id === row.id));
        return groupRows.length === 0 ? null : (
          <Tree.Group key={group.label} items={group.items} data-testid={group.label}>
            {groupRows.map((item) => (
              <parts.Item key={item.id} itemId={item.id}>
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
          items={createShelfItems(PANTRY_GROUPS)}
          onItemHighlighted={(itemId, eventDetails) => {
            onItemHighlighted?.(itemId, eventDetails);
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
      const onSelectedItemsChange = vi.fn();
      const view = await renderElement(
        <WindowedPantryTree multiple onSelectedItemsChange={onSelectedItemsChange} />,
      );
      expect(view.getAllTreeItemIds()).toEqual(['almond', 'cashew', 'hazelnut']);
      act(() => view.getItemRoot('almond').focus());

      fireEvent.keyDown(view.getItemRoot('almond'), { key: 'a', ctrlKey: true });

      expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
      expect(onSelectedItemsChange.mock.lastCall![0]).toEqual(PANTRY.map((item) => item.id));
    });
  });

  describe('applyTransaction()', () => {
    it.each([
      {
        name: 'adding a top-level item',
        run: (transaction: Transaction) =>
          transaction.add({ id: 'rye', label: 'Rye' }, { parentId: null, index: 0 }),
      },
      {
        name: 'moving a top-level item',
        run: (transaction: Transaction) => transaction.move('bread', { parentId: null, index: 0 }),
      },
      {
        name: 'removing a top-level item',
        run: (transaction: Transaction) => transaction.remove('bread'),
      },
      {
        name: 'moving a nested item to the top level',
        run: (transaction: Transaction) => transaction.move('apple', { parentId: null }),
      },
      {
        name: 'moving a top-level item into another',
        run: (transaction: Transaction) => transaction.move('vegetables', { parentId: 'fruit' }),
      },
    ])('rejects $name', async ({ run }) => {
      const actionsRef = React.createRef<Tree.Root.Actions<Tree.DefaultItem>>();
      const onItemsChange = vi.fn();
      await renderElement(<GroupedTree actionsRef={actionsRef} onItemsChange={onItemsChange} />);

      await expect(actionsRef.current!.applyTransaction(run)).rejects.toThrow(
        /can't add, move, or remove the top-level items of a grouped/,
      );
      expect(onItemsChange).not.toHaveBeenCalled();
      expect(actionsRef.current!.getChildIds(null)).toEqual([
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
          transaction.add({ id: 'cherry', label: 'Cherry' }, { parentId: 'fruit' });
        }),
      );

      expect(actionsRef.current!.getChildIds('fruit')).toEqual(['banana', 'cherry']);
      expect(getItemByLabel('Cherry')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Banana')).toHaveAttribute('aria-posinset', '1');
      expect(getItemByLabel('Bread')).toHaveAttribute('aria-setsize', '2');
    });
  });
});
