import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import { TreeStoreTap } from '#test-utils/TreeStoreTap';
import { Tree } from '..';
import type { TreeStore } from '../store/TreeStore';

const FRESH: Tree.DefaultItem[] = [
  {
    id: 'fruit',
    label: 'Fruit',
    children: [
      { id: 'apple', label: 'Apple' },
      { id: 'banana', label: 'Banana' },
    ],
  },
  { id: 'vegetables', label: 'Vegetables' },
];
const BAKERY: Tree.DefaultItem[] = [
  { id: 'bread', label: 'Bread' },
  { id: 'bagels', label: 'Bagels' },
];

const toItem = (label: string): Tree.DefaultItem => ({ id: label.toLowerCase(), label });
const NUTS = ['Almond', 'Cashew', 'Hazelnut', 'Pecan', 'Walnut'].map(toItem);
const SEEDS = ['Chia', 'Flax', 'Sesame'].map(toItem);
const PANTRY = [...NUTS, ...SEEDS];

// `TreeGrid.Group` and `TreeGrid.GroupLabel` are the same parts.
describeTree('<Tree.Group />', ({ renderElement, renderToString, parts }) => {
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
    bakery?: Tree.DefaultItem[];
    ungrouped?: Tree.DefaultItem[];
    showLabel?: boolean;
  }) {
    const { bakery = BAKERY, ungrouped = [], showLabel = true } = props;
    return (
      <parts.Root items={[...ungrouped, ...FRESH, ...bakery]} defaultExpandedItems={['fruit']}>
        <parts.List aria-label="Groceries">
          <TreeItems items={ungrouped} />
          <Tree.Group data-testid="fresh">
            <Tree.GroupLabel>Fresh</Tree.GroupLabel>
            <TreeItems items={FRESH} />
          </Tree.Group>
          <Tree.Group data-testid="bakery">
            {showLabel && <Tree.GroupLabel>Bakery</Tree.GroupLabel>}
            <TreeItems items={bakery} />
          </Tree.Group>
        </parts.List>
      </parts.Root>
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
    expect(screen.getByTestId('bakery')).toHaveAttribute('aria-labelledby');

    await setProps({ showLabel: false });
    expect(screen.getByTestId('bakery')).not.toHaveAttribute('aria-labelledby');
  });

  it('counts the positions of its top-level items among its own', async () => {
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

  it('counts the top-level items outside any group as a set of their own', async () => {
    const { getItemByLabel } = await renderElement(
      <GroupedTree ungrouped={[{ id: 'notes', label: 'Notes' }]} />,
    );

    expect(getItemByLabel('Notes')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Notes')).toHaveAttribute('aria-setsize', '1');
    expect(getItemByLabel('Fruit')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Fruit')).toHaveAttribute('aria-setsize', '2');
  });

  it('counts the positions again when its items change', async () => {
    const { getItemByLabel, setProps } = await renderElement(<GroupedTree />);
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '2');

    await setProps({ bakery: [...BAKERY, { id: 'croissant', label: 'Croissant' }] });
    expect(getItemByLabel('Croissant')).toHaveAttribute('aria-posinset', '3');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '3');

    await setProps({ bakery: [BAKERY[1]] });
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '1');
  });

  it('lets the arrow keys move between groups', async () => {
    const { getItemByLabel, user } = await renderElement(<GroupedTree />);

    await act(async () => getItemByLabel('Vegetables').focus());
    await user.keyboard('{ArrowDown}');
    expect(getItemByLabel('Bread')).toHaveFocus();

    await user.keyboard('{ArrowUp}');
    expect(getItemByLabel('Vegetables')).toHaveFocus();
  });

  function FilteredTree(props: { value: string }) {
    return (
      <Tree.FilterProvider value={props.value}>
        <GroupedTree />
      </Tree.FilterProvider>
    );
  }

  it('hides while the filter hides all its items', async () => {
    const { setProps } = await renderElement(<FilteredTree value="" />);
    expect(screen.getByTestId('fresh')).not.toHaveAttribute('hidden');

    await setProps({ value: 'bagel' });
    expect(screen.getByTestId('fresh')).toHaveAttribute('hidden');
    expect(screen.getByTestId('bakery')).not.toHaveAttribute('hidden');

    await setProps({ value: '' });
    expect(screen.getByTestId('fresh')).not.toHaveAttribute('hidden');
  });

  it('counts the positions among the items the filter shows', async () => {
    const { getItemByLabel } = await renderElement(<FilteredTree value="bagel" />);

    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-posinset', '1');
    expect(getItemByLabel('Bagels')).toHaveAttribute('aria-setsize', '1');
  });

  it('throws in the function child of the list', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      renderElement(
        <parts.Root items={BAKERY}>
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

  describe('prop: items', () => {
    // Groups the pantry before and after `split`, and renders the first `rows` rows of each
    // group. Like a virtualized list, it calls `useVisibleItems` as it renders some rows.
    function PantryGroups(props: { split: number; rows: readonly [number, number] }) {
      Tree.useVisibleItems();
      // New arrays on every render, as a parent that derives them passes.
      const groups = [PANTRY.slice(0, props.split), PANTRY.slice(props.split)];
      return groups.map((groupItems, index) => (
        <Tree.Group key={index} items={groupItems} data-testid={`group-${index}`}>
          <TreeItems items={groupItems.slice(0, props.rows[index])} />
        </Tree.Group>
      ));
    }

    function PantryTree(props: {
      split?: number;
      rows?: readonly [number, number];
      storeRef?: React.RefObject<TreeStore | null>;
    }) {
      const { split = NUTS.length, rows = [2, 2], storeRef } = props;
      return (
        <parts.Root items={PANTRY}>
          {storeRef && <TreeStoreTap storeRef={storeRef} />}
          <parts.List aria-label="Pantry">
            <PantryGroups split={split} rows={rows} />
          </parts.List>
        </parts.Root>
      );
    }

    it('counts the positions among all its items while only some of its rows render', async () => {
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

    it('counts the positions again when its items change', async () => {
      const { getItemByLabel, setProps } = await renderElement(<PantryTree />);
      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-setsize', '5');

      // Pecan and Walnut move to the second group, which renders them first.
      await setProps({ split: 3 });

      expect(getItemByLabel('Cashew')).toHaveAttribute('aria-setsize', '3');
      expect(getItemByLabel('Walnut')).toHaveAttribute('aria-posinset', '2');
      expect(getItemByLabel('Walnut')).toHaveAttribute('aria-setsize', '5');
    });

    it('updates the store only when its items change', async () => {
      const storeRef = React.createRef<TreeStore | null>();
      const { setProps } = await renderElement(<PantryTree storeRef={storeRef} />);
      const groupItems = storeRef.current!.state.groupItems;
      expect(groupItems.size).toBe(2);

      // New arrays of the same items.
      await setProps({ split: NUTS.length });
      expect(storeRef.current!.state.groupItems).toBe(groupItems);

      await setProps({ split: 3 });
      expect(storeRef.current!.state.groupItems).not.toBe(groupItems);
    });

    it('hides while the filter hides all its items, whether its rows render or not', async () => {
      function FilteredPantryTree(props: { value: string }) {
        return (
          <Tree.FilterProvider value={props.value}>
            {/* The first group renders none of its rows. */}
            <PantryTree rows={[0, 2]} />
          </Tree.FilterProvider>
        );
      }

      const { setProps } = await renderElement(<FilteredPantryTree value="" />);
      expect(screen.getByTestId('group-0')).not.toHaveAttribute('hidden');

      await setProps({ value: 'chia' });
      expect(screen.getByTestId('group-0')).toHaveAttribute('hidden');
      expect(screen.getByTestId('group-1')).not.toHaveAttribute('hidden');

      await setProps({ value: 'cashew' });
      expect(screen.getByTestId('group-0')).not.toHaveAttribute('hidden');
      expect(screen.getByTestId('group-1')).toHaveAttribute('hidden');
    });

    it('keeps its items out of the set of the items outside any group after it unmounts', async () => {
      const NOTES = toItem('Notes');
      function NotesAndPantryRows(props: { renderSeeds: boolean }) {
        Tree.useVisibleItems();
        return (
          <React.Fragment>
            <TreeItems items={[NOTES]} />
            <Tree.Group items={NUTS}>
              <TreeItems items={NUTS.slice(0, 1)} />
            </Tree.Group>
            {/* Unmounts like a virtualized group without a row in view. */}
            {props.renderSeeds && (
              <Tree.Group items={SEEDS}>
                <TreeItems items={SEEDS.slice(0, 1)} />
              </Tree.Group>
            )}
          </React.Fragment>
        );
      }

      function NotesAndPantry(props: {
        renderSeeds: boolean;
        storeRef: React.RefObject<TreeStore | null>;
      }) {
        return (
          <parts.Root items={[NOTES, ...PANTRY]}>
            <TreeStoreTap storeRef={props.storeRef} />
            <parts.List aria-label="Pantry">
              <NotesAndPantryRows renderSeeds={props.renderSeeds} />
            </parts.List>
          </parts.Root>
        );
      }

      const storeRef = React.createRef<TreeStore | null>();
      const { getItemByLabel, setProps } = await renderElement(
        <NotesAndPantry renderSeeds storeRef={storeRef} />,
      );
      expect(getItemByLabel('Notes')).toHaveAttribute('aria-setsize', '1');

      await setProps({ renderSeeds: false });
      expect(getItemByLabel('Notes')).toHaveAttribute('aria-posinset', '1');
      expect(getItemByLabel('Notes')).toHaveAttribute('aria-setsize', '1');

      // The group that mounts again replaces the one that unmounted.
      await setProps({ renderSeeds: true });
      expect(getItemByLabel('Notes')).toHaveAttribute('aria-setsize', '1');
      expect(storeRef.current!.state.groupItems.size).toBe(2);
    });

    describe('in a virtualized tree', () => {
      /** How many rows the window renders. */
      const WINDOW_SIZE = 3;

      // Renders the rows of the items in view from `start`, in the groups they belong to.
      function WindowedRows(props: { start: number }) {
        const visibleItems = Tree.useVisibleItems<Tree.DefaultItem>();
        const rows = visibleItems.slice(props.start, props.start + WINDOW_SIZE);
        return [NUTS, SEEDS].map((groupItems, index) => {
          const groupRows = rows.filter((row) => groupItems.some((item) => item.id === row.id));
          return groupRows.length === 0 ? null : (
            <Tree.Group key={index} items={groupItems}>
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
            items={PANTRY}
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

      it('moves with ArrowDown from the last rendered row of a group to the first item of the next', async () => {
        const onItemHighlighted = vi.fn();
        const view = await renderElement(
          <WindowedPantryTree initialStart={2} onItemHighlighted={onItemHighlighted} />,
        );
        expect(view.getAllTreeItemIds()).toEqual(['hazelnut', 'pecan', 'walnut']);
        expect(view.getItemByLabel('Walnut')).toHaveAttribute('aria-setsize', '5');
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
  });
});
