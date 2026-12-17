import { describe, it, expect, vi } from 'vitest';
import { wait } from '#test-utils';
import { createStandardTreeItemCollection } from '../items/itemCollection';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import { getItemKey, getParentKey } from '../utils/itemKey';
import { buildItemsState } from './itemIndex';
import type { TreeItemsEdit } from './itemIndex';
import { createTreeItemsSource } from './itemsSource';
import type { TreeItemsEffect, TreeItemsSourceState } from './itemsSource';

interface Item {
  value: string;
  label: string;
  children?: Item[];
}

type State = TreeItemsSourceState<Item>;

const COLLECTION = createStandardTreeItemCollection<Item>(undefined);

const ITEMS: Item[] = [
  {
    value: 'a',
    label: 'A',
    children: [
      { value: 'a1', label: 'A1' },
      { value: 'a2', label: 'A2' },
    ],
  },
  {
    value: 'b',
    label: 'B',
    children: [{ value: 'b1', label: 'B1' }],
  },
];

/**
 * The items source of a tree whose parent controls its items, or not, with a host that holds
 * what the store would. Each change that takes effect is recorded, and written to the host.
 */
function createTree({ controlled }: { controlled: boolean }) {
  const effects: TreeItemsEffect<State>[] = [];
  let state: State = {
    items: ITEMS,
    itemsProp: controlled ? ITEMS : undefined,
    itemCollection: COLLECTION,
    hasItemsChangeHandler: true,
    ...buildItemsState(ITEMS, COLLECTION),
  };
  const host = {
    get state() {
      return state;
    },
    update(values: Partial<State>) {
      state = { ...state, ...values };
    },
  };
  const source = createTreeItemsSource(host, (effect) => {
    effects.push(effect);
    state = effect.state;
  });
  /** Passes items to the `items` prop, as the store syncs a parent render. */
  const render = (items: readonly Item[], itemCollection = host.state.itemCollection) => {
    host.update({ itemsProp: items, itemCollection });
    source.receive(items);
  };
  return { host, source, effects, render };
}

/**
 * An edit that replaces the items with `transform(items)`, indexed by the real builder,
 * removing `removed`. Records the edits it builds.
 */
function edit(transform: (items: readonly Item[]) => Item[], removed: string[] = []) {
  const built: TreeItemsEdit<Item>[] = [];
  const build = (base: State) => {
    const items = transform(base.items);
    const result: TreeItemsEdit<Item> = {
      items,
      lookups: buildItemsState(items, base.itemCollection),
      changes: [],
      removedValues: new Set(removed),
    };
    built.push(result);
    return result;
  };
  return Object.assign(build, { built });
}

/** Maps the item with `value`, at any depth. */
function mapItem(items: readonly Item[], value: string, map: (item: Item) => Item): Item[] {
  return items.map((item) => {
    if (item.value === value) {
      return map(item);
    }
    return item.children ? { ...item, children: mapItem(item.children, value, map) } : item;
  });
}

const rename = (value: string, label: string) =>
  edit((items) => mapItem(items, value, (item) => ({ ...item, label })));

/** Removes a child of a top-level item. */
const removeChild = (parentValue: string, value: string) =>
  edit(
    (items) =>
      mapItem(items, parentValue, (item) => ({
        ...item,
        children: item.children!.filter((child) => child.value !== value),
      })),
    [value],
  );

const labels = (items: readonly Item[]) => items.map((item) => item.label);

const byLabel = (a: Item, b: Item) => a.label.localeCompare(b.label);

/** A parent that receives the items without passing them back yet. */
function createParent() {
  const received: Item[][] = [];
  const notify = vi.fn((items: Item[]) => {
    received.push(items);
    return true;
  });
  return { received, notify };
}

describe('createTreeItemsSource', () => {
  describe('with items the tree owns', () => {
    it('commits an edit at once, with what it removed and the parents it changed', () => {
      const { source, host, effects } = createTree({ controlled: false });
      const childrenBefore = host.state.itemOrderedChildValuesLookup;
      const { notify } = createParent();

      expect(source.submit(removeChild('a', 'a1'), notify)).toBe(true);

      expect(notify).toHaveBeenCalledTimes(1);
      expect(host.state.itemOrderedChildValuesLookup[getItemKey('a')]).toEqual(['a2']);
      expect(effects).toHaveLength(1);
      expect(effects[0].removedValues).toEqual(new Set(['a1']));
      expect(effects[0].changedParentKeys).toEqual(new Set([getItemKey('a')]));
      expect(effects[0].previousItems.itemOrderedChildValuesLookup).toBe(childrenBefore);
    });

    it('keeps its order when onItemsChange sorts the items it receives in place', () => {
      const { source, host } = createTree({ controlled: false });

      source.submit(
        rename('a', 'Z'),
        vi.fn((items: Item[]) => {
          items.sort(byLabel);
          return true;
        }),
      );

      expect(labels(host.state.items)).toEqual(['Z', 'B']);
    });

    it('installs the lookups the root prepared as it rendered the items it starts to control', () => {
      const { source, host, render } = createTree({ controlled: false });
      const items = [...ITEMS, { value: 'c', label: 'C' }];

      // The root renders the `items` prop before the store holds it.
      const prepared = source.prepare(items, COLLECTION);
      render(items);

      expect(host.state.itemMetaLookup).toBe(prepared.itemMetaLookup);
    });
  });

  describe('with items a parent controls', () => {
    it('applies an edit once the parent passes its items back', () => {
      const { source, host, effects, render } = createTree({ controlled: true });
      const childrenBefore = host.state.itemOrderedChildValuesLookup;
      const { received, notify } = createParent();

      expect(source.submit(removeChild('a', 'a1'), notify)).toBe(true);
      expect(host.state.items).toBe(ITEMS);
      expect(effects).toHaveLength(0);

      render(received[0]);
      expect(host.state.items).toBe(received[0]);
      expect(host.state.itemOrderedChildValuesLookup[getItemKey('a')]).toEqual(['a2']);
      expect(effects).toHaveLength(1);
      expect(effects[0].removedValues).toEqual(new Set(['a1']));
      expect(effects[0].changedParentKeys).toEqual(new Set([getItemKey('a')]));
      expect(effects[0].previousItems.itemOrderedChildValuesLookup).toBe(childrenBefore);
    });

    it('accepts an equivalent copy of the items', () => {
      const { source, effects, render } = createTree({ controlled: true });
      const { received, notify } = createParent();
      source.submit(removeChild('a', 'a1'), notify);

      render(structuredClone(received[0]));

      expect(effects.map((effect) => effect.removedValues)).toEqual([new Set(['a1'])]);
    });

    it('drops the edits the parent ignored once it passes other items', () => {
      const { source, effects, render } = createTree({ controlled: true });
      source.submit(removeChild('a', 'a1'), createParent().notify);

      render(mapItem(ITEMS, 'b', (item) => ({ ...item, label: 'Other' })));

      expect(effects).toHaveLength(1);
      expect(effects[0].removedValues).toEqual(new Set());
      expect(effects[0].changedParentKeys).toEqual(new Set());
    });

    it('drops a change canceled from onItemsChange', () => {
      const { source, effects, render } = createTree({ controlled: true });
      const received: Item[][] = [];

      expect(
        source.submit(
          removeChild('a', 'a1'),
          vi.fn((items: Item[]) => {
            received.push(items);
            return false;
          }),
        ),
      ).toBe(false);
      render(received[0]);

      expect(effects.map((effect) => effect.removedValues)).toEqual([new Set()]);
    });

    it('applies an edit the parent passes back from onItemsChange, as with flushSync', () => {
      const tree = createTree({ controlled: true });
      const { source, host, effects } = tree;
      let rendered: Item[] = [];

      source.submit(
        removeChild('a', 'a1'),
        vi.fn((items: Item[]) => {
          rendered = items;
          tree.render(items);
          return true;
        }),
      );

      expect(host.state.items).toBe(rendered);
      expect(effects.map((effect) => effect.removedValues)).toEqual([new Set(['a1'])]);
    });

    it('builds the edits of one task on each other, and the edits of a later task on the rendered items', async () => {
      const { source } = createTree({ controlled: true });
      const { received, notify } = createParent();

      source.submit(rename('a', 'A renamed'), notify);
      source.submit(rename('b', 'B renamed'), notify);
      expect(labels(received[1])).toEqual(['A renamed', 'B renamed']);

      await wait(0);
      source.submit(rename('b', 'B renamed again'), notify);
      expect(labels(received[2])).toEqual(['A', 'B renamed again']);
    });

    it('accepts the latest edit the parent passes back, with the ones it builds on', () => {
      const { source, effects, render } = createTree({ controlled: true });
      const { received, notify } = createParent();
      source.submit(removeChild('a', 'a1'), notify);
      source.submit(removeChild('b', 'b1'), notify);
      source.submit(rename('a2', 'A2 renamed'), notify);

      render(received[1]);
      expect(effects).toHaveLength(1);
      expect(effects[0].removedValues).toEqual(new Set(['a1', 'b1']));
      expect(effects[0].changedParentKeys).toEqual(new Set([getItemKey('a'), getItemKey('b')]));

      // The edit made on the accepted one can still be passed back.
      render(received[2]);
      expect(effects).toHaveLength(2);
      expect(effects[1].state.itemModelLookup[getItemKey('a2')].label).toBe('A2 renamed');
    });

    it('does not build an edit on the one proposed from its onItemsChange', () => {
      const { source, effects, render } = createTree({ controlled: true });
      const nested = createParent();
      let outer: Item[] = [];

      source.submit(
        rename('a', 'A renamed'),
        vi.fn((items: Item[]) => {
          outer = items;
          source.submit(removeChild('b', 'b1'), nested.notify);
          return true;
        }),
      );
      expect(labels(nested.received[0])).toEqual(['A', 'B']);

      render(outer);
      expect(effects).toHaveLength(1);
      expect(effects[0].changedParentKeys).toEqual(new Set());
    });

    it.each([
      { name: 'the items it received', reused: true, pass: (items: Item[]) => items },
      { name: 'a copy of the array', reused: true, pass: (items: Item[]) => items.slice() },
      { name: 'a deep copy', reused: false, pass: (items: Item[]) => structuredClone(items) },
    ])('reuses the lookups of the edit when the parent passes $name', ({ reused, pass }) => {
      const { source, host, render } = createTree({ controlled: true });
      const { received, notify } = createParent();
      const renamed = rename('b', 'B renamed');
      source.submit(renamed, notify);

      render(pass(received[0]));

      expect(host.state.itemMetaLookup === renamed.built[0].lookups.itemMetaLookup).toBe(reused);
      expect(host.state.itemMetaLookup[getItemKey('b')].label).toBe('B renamed');
    });

    it('rebuilds the lookups of the edit when the store changed them since', () => {
      const { source, host, render } = createTree({ controlled: true });
      const { received, notify } = createParent();
      const renamed = rename('b', 'B renamed');
      source.submit(renamed, notify);

      host.update(buildItemsState(ITEMS, COLLECTION));
      render(received[0]);

      expect(host.state.itemMetaLookup).not.toBe(renamed.built[0].lookups.itemMetaLookup);
      expect(host.state.itemMetaLookup[getItemKey('b')].label).toBe('B renamed');
    });

    it('rebuilds the lookups of the edit when the parent passes other readers', () => {
      const { source, host, render } = createTree({ controlled: true });
      const { received, notify } = createParent();
      source.submit(rename('b', 'B renamed'), notify);

      render(received[0], { ...COLLECTION, itemToStringLabel: (item) => `${item.label}!` });

      expect(host.state.itemMetaLookup[getItemKey('b')].label).toBe('B renamed!');
    });

    it('installs the lookups the root prepared as it rendered the items', () => {
      const { source, host, render } = createTree({ controlled: true });
      const items = [...ITEMS, { value: 'c', label: 'C' }];

      const prepared = source.prepare(items, COLLECTION);
      render(items);

      expect(host.state.itemMetaLookup).toBe(prepared.itemMetaLookup);
    });

    it('renders the items in the order of a parent that sorts them in place', () => {
      const { source, host, render } = createTree({ controlled: true });
      const { received, notify } = createParent();
      source.submit(rename('a', 'Z'), notify);

      render(received[0].sort(byLabel));

      expect(labels(host.state.items)).toEqual(['B', 'Z']);
      expect(host.state.itemOrderedChildValuesLookup[getParentKey(null)]).toEqual(['b', 'a']);
    });
  });

  it.each([
    { name: 'the tree owns', controlled: false },
    { name: 'a parent controls', controlled: true },
  ])('leaves out the removed items the items $name still hold', ({ controlled }) => {
    const tree = createTree({ controlled });
    // As a transaction that removes an item and adds it back reports it.
    const readded = edit((items) => items.slice(), ['b1', 'missing']);

    tree.source.submit(
      readded,
      vi.fn((items: Item[]) => {
        if (controlled) {
          tree.render(items);
        }
        return true;
      }),
    );

    expect(tree.effects.map((effect) => effect.removedValues)).toEqual([new Set(['missing'])]);
  });

  it.each([
    { name: 'the tree owns', controlled: false },
    { name: 'a parent controls', controlled: true },
  ])('reads the items $name again with a new collection', ({ controlled }) => {
    const { source, host } = createTree({ controlled });
    const collection: InternalTreeItemCollection<Item> = {
      ...COLLECTION,
      itemToStringLabel: (item) => item.label.toLowerCase(),
    };

    host.update({ itemCollection: collection });
    source.receive(host.state.items);

    expect(host.state.itemMetaLookup[getItemKey('a')].label).toBe('a');
  });
});
