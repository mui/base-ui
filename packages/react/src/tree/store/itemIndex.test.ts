import { describe, it, expect, vi } from 'vitest';
import {
  buildItemsState,
  getInsertionEdit,
  getItemReplacementEdit,
  getMoveEdit,
  getRemovalEdit,
} from './itemIndex';
import type { TreeItemsEdit } from './itemIndex';
import { selectors } from './selectors';
import { getTransactionEdit, recordItemsTransaction } from './itemsTransaction';
import { TREE_VIEW_ROOT_PARENT_ID } from './types';
import type { TreeDefaultItem, TreeItemTransaction, TreeState } from './types';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import { getItemIdKey } from '../utils/itemIdKey';

interface TestItem extends TreeDefaultItem {
  children?: TestItem[];
  locked?: boolean;
}

const accessors = {
  itemToValue: (item: TestItem) => item.value,
  itemToStringLabel: (item: TestItem) => item.label,
  itemToChildren: (item: TestItem) => item.children,
  isItemDisabled: (item: TestItem) => item.disabled ?? false,
  isItemSelectionDisabled: (item: TestItem) => item.locked ?? false,
};

function build(items: readonly TestItem[]) {
  return buildItemsState(items, accessors);
}

describe('buildItemsState', () => {
  it('does not report items for values named after inherited object properties', () => {
    // `constructor` and `toString` are ordinary file and node names. The type prefix of
    // the keys keeps them from reading the properties every object inherits.
    const state = build([{ value: 'a', label: 'a' }]);

    for (const inherited of ['constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
      const key = getItemIdKey(inherited);
      expect(state.itemMetaLookup[key]).toBeUndefined();
      expect(state.itemModelLookup[key]).toBeUndefined();
      expect(state.itemOrderedChildrenIdsLookup[key]).toBeUndefined();
    }
    expect(state.itemMetaLookup[getItemIdKey('a')]).toBeDefined();
  });

  it('indexes an item whose value is __proto__', () => {
    const state = build([{ value: '__proto__', label: 'proto' }]);

    // Assigning `__proto__` would set the prototype rather than add an entry, which
    // the type prefix of the key avoids.
    const entry = state.itemMetaLookup[getItemIdKey('__proto__')];
    expect(entry).toBeDefined();
    expect(entry.value).toBe('__proto__');
  });

  it('keeps an item literally named __ROOT__ separate from the root', () => {
    const state = build([
      { value: '__ROOT__', label: 'root-named', children: [{ value: 'child', label: 'child' }] },
    ]);

    expect(state.itemOrderedChildrenIdsLookup[TREE_VIEW_ROOT_PARENT_ID]).toEqual(['__ROOT__']);
    expect(state.itemOrderedChildrenIdsLookup[getItemIdKey('__ROOT__')]).toEqual(['child']);
  });

  it('builds lookups for deeply nested items without overflowing the call stack', () => {
    const depth = 10_000;
    let item: TestItem = { value: depth, label: String(depth) };
    for (let level = depth - 1; level >= 1; level -= 1) {
      item = { value: level, label: String(level), children: [item] };
    }

    const state = build([item]);

    expect(state.itemMetaLookup[getItemIdKey(depth)]?.level).toBe(depth);
  });

  it('skips a duplicate value and keeps the siblings after it', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const state = build([
      { value: 'a', label: 'a' },
      { value: 'a', label: 'duplicate' },
      { value: 'b', label: 'b' },
    ]);

    expect(state.itemOrderedChildrenIdsLookup[TREE_VIEW_ROOT_PARENT_ID]).toEqual(['a', 'b']);
    expect(state.itemMetaLookup[getItemIdKey('a')]?.label).toBe('a');
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('have the same value'));
  });

  describe('item metadata', () => {
    const state = build([
      {
        value: 'disabled-parent',
        label: 'Disabled parent',
        disabled: true,
        children: [{ value: 'inherits-disabled', label: 'Inherits disabled' }],
      },
      { value: 'empty-children', label: 'Empty children', children: [] },
      {
        value: 'parent',
        label: 'Parent',
        children: [{ value: 'locked', label: 'Locked', locked: true }],
      },
    ]);

    it.each([
      {
        value: 'disabled-parent',
        expected: {
          parentValue: null,
          level: 1,
          expandable: true,
          disabled: true,
          resolvedDisabled: true,
          selectable: true,
        },
      },
      {
        value: 'inherits-disabled',
        expected: {
          parentValue: 'disabled-parent',
          level: 2,
          expandable: false,
          disabled: false,
          resolvedDisabled: true,
          selectable: true,
        },
      },
      {
        value: 'empty-children',
        expected: {
          parentValue: null,
          level: 1,
          expandable: false,
          disabled: false,
          resolvedDisabled: false,
          selectable: true,
        },
      },
      {
        value: 'locked',
        expected: {
          parentValue: 'parent',
          level: 2,
          expandable: false,
          disabled: false,
          resolvedDisabled: false,
          selectable: false,
        },
      },
    ])('derives the metadata of $value', ({ value, expected }) => {
      expect(state.itemMetaLookup[getItemIdKey(value)]).toMatchObject({ value, ...expected });
    });
  });
});

describe('item index edits', () => {
  type Item = TestItem;

  const collection = {
    ...accessors,
    setItemChildren: (item: Item, children: readonly Item[]) => ({
      ...item,
      children: [...children],
    }),
  } as unknown as InternalTreeItemCollection<Item>;

  const ITEMS: Item[] = [
    {
      value: 'a',
      label: 'A',
      children: [
        { value: 'a1', label: 'A1' },
        { value: 'a2', label: 'A2', children: [{ value: 'a2x', label: 'A2X' }] },
      ],
    },
    { value: 'folder', label: 'Folder', children: [{ value: 'f1', label: 'F1' }] },
    { value: 'off', label: 'Off', disabled: true, children: [{ value: 'o1', label: 'O1' }] },
    { value: 'leaf', label: 'Leaf' },
  ];

  function makeState(items: readonly Item[]): TreeState<Item> {
    return {
      items,
      itemCollection: collection,
      ...buildItemsState(items, collection),
    } as unknown as TreeState<Item>;
  }

  /** What the tree reads from the index, without the lookups' representation. */
  function read(state: TreeState<Item>) {
    const entries = Object.values(state.itemMetaLookup).map(
      (meta) =>
        [
          String(meta.value),
          {
            meta,
            model: selectors.itemModel(state, meta.value),
            index: selectors.itemIndex(state, meta.value),
            children: selectors.itemOrderedChildrenIds(state, meta.value),
          },
        ] as const,
    );
    return { root: selectors.itemOrderedChildrenIds(state, null), entries: new Map(entries) };
  }

  it.each([
    {
      edit: 'removing a nested item',
      apply: (state: TreeState<Item>) => getRemovalEdit(state, new Set(['a1'])),
    },
    {
      edit: 'removing the last child of a folder',
      apply: (state: TreeState<Item>) => getRemovalEdit(state, new Set(['a2x'])),
    },
    {
      edit: 'inserting a subtree into a leaf',
      apply: (state: TreeState<Item>) =>
        getInsertionEdit(
          state,
          [{ value: 'n', label: 'N', children: [{ value: 'n1', label: 'N1' }] }],
          {
            parentValue: 'leaf',
            index: 0,
          },
        ),
    },
    {
      edit: 'inserting next to an item with the same id',
      apply: (state: TreeState<Item>) =>
        getInsertionEdit(
          state,
          [
            { value: 'a1', label: 'Duplicate' },
            { value: 'n', label: 'N' },
          ],
          { parentValue: 'a', index: 1 },
        ),
    },
    {
      edit: 'moving an item into a disabled folder',
      apply: (state: TreeState<Item>) => getMoveEdit(state, ['a2'], 'off', 0),
    },
    {
      edit: 'moving an item within its parent',
      apply: (state: TreeState<Item>) => getMoveEdit(state, ['a2'], 'a', 0),
    },
    {
      edit: 'renaming a nested item',
      apply: (state: TreeState<Item>) =>
        getItemReplacementEdit(state, 'a2x', {
          ...selectors.itemModel(state, 'a2x')!,
          label: 'Renamed',
        }),
    },
    {
      edit: 'replacing the children of a nested item',
      apply: (state: TreeState<Item>) =>
        getItemReplacementEdit(state, 'a2', {
          ...selectors.itemModel(state, 'a2')!,
          children: [
            { value: 'a2x', label: 'Kept' },
            { value: 'n', label: 'N', children: [{ value: 'n1', label: 'N1' }] },
          ],
        }),
    },
  ])('derives the same index as a rebuild after $edit', ({ apply }) => {
    const state = makeState(ITEMS);
    const edit = apply(state) as TreeItemsEdit<Item>;
    expect(edit).not.toBe(null);
    const edited = { ...state, items: edit.items, ...edit.lookups };
    expect(read(edited)).toEqual(read(makeState(edit.items)));
  });

  it.each<{ name: string; record: (transaction: TreeItemTransaction<Item>) => void }>([
    {
      name: 'updates many items',
      record: (transaction) => {
        for (const id of ['a1', 'a2', 'a2x', 'o1', 'leaf']) {
          transaction.update(id, { label: `${id} renamed` });
        }
      },
    },
    {
      name: 'rejects a replacement after an insertion',
      record: (transaction) => {
        transaction.add({ value: 'n', label: 'N' });
        // `leaf` is outside `a2`, so the new children are rejected.
        transaction.update('a2', { children: [{ value: 'leaf', label: 'Leaf' }] });
        transaction.update('o1', { label: 'Renamed' });
      },
    },
    {
      name: 'mixes every operation',
      record: (transaction) => {
        transaction.add({ value: 'n', label: 'N', children: [{ value: 'n1', label: 'N1' }] });
        transaction.move('a2', { parentValue: 'off' });
        transaction.update('a2x', { label: 'Renamed' });
        transaction.remove('a1');
        transaction.set({ value: 'folder', label: 'Folder', children: [] });
        transaction.move('leaf', { parentValue: 'n', index: 0 });
        transaction.add({ value: 'm', label: 'M' }, { after: 'n1' });
        transaction.remove('o1');
      },
    },
  ])('derives the same index as a rebuild after a transaction that $name', ({ record }) => {
    // A rejected replacement warns.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const state = makeState(ITEMS);
    const before = read(state);
    const operations = recordItemsTransaction(record, (item: Item) => item.value);
    const { edit } = getTransactionEdit(state, operations);
    expect(edit).not.toBe(null);
    const edited = { ...state, items: edit!.items, ...edit!.lookups };
    expect(read(edited)).toEqual(read(makeState(edit!.items)));
    // The edits write in place only into the lookups the transaction copied.
    expect(read(state)).toEqual(before);
  });

  it.each<{ name: string; record: (transaction: TreeItemTransaction<Item>) => void }>([
    {
      name: 'updates an item twice',
      record: (transaction) => {
        transaction.update('a1', { label: 'Renamed' });
        transaction.update('a1', { disabled: true });
      },
    },
    {
      name: 'updates an item, then one of its descendants',
      record: (transaction) => {
        transaction.update('a', { label: 'Renamed' });
        transaction.update('a2x', { label: 'Renamed' });
        transaction.update('a1', { disabled: true });
      },
    },
    {
      name: 'updates an item, then one of its ancestors',
      record: (transaction) => {
        transaction.update('a2x', { label: 'Renamed' });
        transaction.set({ ...ITEMS[0], label: 'Replaced' });
        transaction.update('o1', { label: 'Renamed' });
      },
    },
    {
      name: 'updates items around a no-op and an insertion',
      record: (transaction) => {
        transaction.update('leaf', { label: 'Renamed' });
        transaction.update('o1', { label: 'O1' });
        transaction.set({ value: 'n', label: 'N' });
        transaction.update('a1', { label: 'Renamed' });
      },
    },
  ])('matches the operations applied one by one when a transaction $name', ({ record }) => {
    // Frozen in place: the transaction must not write into the models it was given.
    const freeze = (items: readonly Item[]): readonly Item[] => {
      for (const item of items) {
        freeze(item.children ?? []);
        Object.freeze(item);
      }
      return Object.freeze(items);
    };
    const state = makeState(freeze(ITEMS));
    const operations = recordItemsTransaction(record, (item: Item) => item.value);
    const { edit } = getTransactionEdit(state, operations);

    let sequential = state;
    const changes = [];
    for (const operation of operations) {
      const step = getTransactionEdit(sequential, [operation]).edit;
      if (step != null) {
        sequential = { ...sequential, items: step.items, ...step.lookups };
        changes.push(...step.changes);
      }
    }
    expect(edit!.items).toEqual(sequential.items);
    expect(edit!.changes).toEqual(changes);
    expect(read({ ...state, items: edit!.items, ...edit!.lookups })).toEqual(read(sequential));
  });

  describe('items with a repeated value', () => {
    // The index keeps the first item with an ID, in tree order, and skips the
    // later one along with its descendants.
    const REPEATED: Item[] = [
      { value: 'x', label: 'X' },
      {
        value: 'p',
        label: 'P',
        children: [{ value: 'x', label: 'Repeated', children: [{ value: 'x1', label: 'X1' }] }],
      },
      { value: 'q', label: 'Q', children: [{ value: 'q1', label: 'Q1' }] },
    ];

    it.each([
      {
        name: 'moving the first item with the value',
        record: (transaction: TreeItemTransaction<Item>) =>
          transaction.move('x', { parentValue: 'q' }),
      },
      {
        name: 'removing the first item with the value',
        record: (transaction: TreeItemTransaction<Item>) => transaction.remove('x'),
      },
    ])('derives the same index as a rebuild after $name', ({ record }) => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const state = makeState(REPEATED);
      expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('have the same value'));
      expect(selectors.itemOrderedChildrenIds(state, 'p')).toEqual([]);

      const { edit } = getTransactionEdit(
        state,
        recordItemsTransaction(record, (item: Item) => item.value),
      );

      expect(edit).not.toBe(null);
      const edited = { ...state, items: edit!.items, ...edit!.lookups };
      expect(read(edited)).toEqual(read(makeState(edit!.items)));
    });

    function makeReadOnlyState(items: readonly Item[]): TreeState<Item> {
      const readOnlyCollection = {
        ...collection,
        setItemChildren: undefined,
      } as InternalTreeItemCollection<Item>;
      return {
        items,
        itemCollection: readOnlyCollection,
        ...buildItemsState(items, readOnlyCollection),
      } as unknown as TreeState<Item>;
    }

    it('keeps the repeated item when the collection has no setChildren', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const state = makeReadOnlyState(REPEATED);

      // A root edit needs no `setChildren`, so it applies, and the items keep the repeated one.
      const { edit } = getTransactionEdit(
        state,
        recordItemsTransaction(
          (transaction: TreeItemTransaction<Item>) => transaction.remove('q'),
          (item: Item) => item.value,
        ),
      );

      expect(edit!.items).toEqual([REPEATED[0], REPEATED[1]]);
    });

    it('keeps a repeated root item through moves within the root when the collection has no setChildren', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const state = makeReadOnlyState([
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
        { value: 'a', label: 'Repeated' },
        { value: 'c', label: 'C' },
      ]);
      const operations = recordItemsTransaction(
        (transaction: TreeItemTransaction<Item>) => {
          transaction.move('b', { parentValue: null, index: 0 });
          transaction.move('c', { after: 'b' });
        },
        (item: Item) => item.value,
      );

      const { edit } = getTransactionEdit(state, operations);
      let sequential = state;
      for (const operation of operations) {
        const step = getTransactionEdit(sequential, [operation]).edit!;
        sequential = { ...sequential, items: step.items, ...step.lookups };
      }

      expect(sequential.items.map((item) => item.label)).toEqual(['B', 'C', 'A', 'Repeated']);
      expect(edit!.items).toEqual(sequential.items);
    });
  });

  it('matches moves applied one by one and a rebuild for random runs of moves', () => {
    // A move into its own subtree warns.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    // Seeded, so a failure reproduces.
    let seed = 1;
    const random = (max: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % max;
    };
    const pick = <T>(values: readonly T[]): T => values[random(values.length)];

    const folders = ['f0', 'f1', 'f2'];
    const items: Item[] = [
      ...folders.map((id) => ({
        value: id,
        label: id,
        children: Array.from({ length: 6 }, (_, index) => ({
          value: `${id}-${index}`,
          label: `${id}-${index}`,
          children: index === 0 ? [{ value: `${id}-${index}-x`, label: 'x' }] : undefined,
        })),
      })),
      ...Array.from({ length: 5 }, (_, index) => ({ value: `r${index}`, label: `r${index}` })),
    ];
    const state = makeState(items);

    for (let run = 0; run < 300; run += 1) {
      const parentValue = pick([null, ...folders]);
      const siblings = selectors.itemOrderedChildrenIds(state, parentValue);
      const operations = recordItemsTransaction(
        (transaction: TreeItemTransaction<Item>) => {
          const count = 1 + random(8);
          for (let index = 0; index < count; index += 1) {
            const itemValues = Array.from({ length: 1 + random(3) }, () => pick(siblings));
            switch (random(10)) {
              case 0:
                // A move to another parent, which ends the run, and can be into a moved item.
                transaction.move(itemValues, {
                  parentValue: pick([null, ...folders]),
                  index: random(8),
                });
                break;
              case 1:
                transaction.move([...itemValues, 'unknown'], { parentValue });
                break;
              case 2:
                transaction.update(pick(siblings), { label: `run ${run}` });
                break;
              case 3:
                transaction.move(itemValues, { before: pick(siblings) });
                break;
              case 4:
                transaction.move(itemValues, { after: pick(siblings) });
                break;
              default:
                transaction.move(itemValues, {
                  parentValue,
                  index: random(siblings.length + 3) - 1,
                });
            }
          }
        },
        (item: Item) => item.value,
      );

      const { edit } = getTransactionEdit(state, operations);
      let sequential = state;
      const changes = [];
      for (const operation of operations) {
        const step = getTransactionEdit(sequential, [operation]).edit;
        if (step != null) {
          sequential = { ...sequential, items: step.items, ...step.lookups };
          changes.push(...step.changes);
        }
      }

      const edited = edit == null ? state : { ...state, items: edit.items, ...edit.lookups };
      expect(edited.items).toEqual(sequential.items);
      expect(edit?.changes ?? []).toEqual(changes);
      expect(read(edited)).toEqual(read(sequential));
      expect(read(edited)).toEqual(read(makeState(edited.items)));
    }
  });
});
