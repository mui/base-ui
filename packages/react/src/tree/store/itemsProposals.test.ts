import { describe, it, expect } from 'vitest';
import { TreeItemsProposals } from './itemsProposals';
import { EMPTY_SET } from './selectors';
import type { TreeItemLookupKey, TreeState } from './types';

type Item = { value: string };

/** A state whose lookups and readers are distinct objects, as the store's are. */
function createState(): TreeState<Item> {
  return {
    itemModelLookup: {},
    itemMetaLookup: {},
    itemOrderedChildValuesLookup: {},
    itemCollection: {
      itemToValue: (item: Item) => item.value,
      itemToStringLabel: (item: Item) => item.value,
      itemToChildren: () => undefined,
      isItemDisabled: () => false,
      isItemSelectionDisabled: () => false,
    },
  } as unknown as TreeState<Item>;
}

function propose(
  proposals: TreeItemsProposals<Item>,
  items: Item[],
  current: TreeState<Item>,
  {
    removedValues = undefined as ReadonlySet<string> | undefined,
    changedParentKeys = EMPTY_SET as ReadonlySet<TreeItemLookupKey>,
  } = {},
) {
  // The lookups the proposal prepared, with the readers of the state it was made on.
  const state = { ...current, items, itemMetaLookup: {} };
  proposals.propose({
    base: proposals.latest,
    items,
    state,
    baseItemsState: current,
    removedValues,
    changedParentKeys,
  });
  return state;
}

describe('TreeItemsProposals', () => {
  it('builds on the proposals of the same task, and settles them first in a later one', async () => {
    const proposals = new TreeItemsProposals<Item>((items, expected) => items === expected);
    const first = propose(proposals, [{ value: 'a' }], createState());

    expect(proposals.isStale()).toBe(false);
    expect(proposals.baseState).toBe(first);
    await Promise.resolve();
    expect(proposals.isStale()).toBe(true);
  });

  it('leaves the items being notified to their proposal', () => {
    const proposals = new TreeItemsProposals<Item>((items, expected) => items === expected);
    const items = [{ value: 'a' }];

    expect(proposals.notify(items, () => proposals.accept(items))).toBe(null);
    expect(proposals.accept(items)).not.toBe(null);
  });

  it('accepts the latest proposal the items match with the ones it builds on', () => {
    const proposals = new TreeItemsProposals<Item>((items, expected) => items === expected);
    const current = createState();
    const first = propose(proposals, [{ value: 'a' }], current, {
      removedValues: new Set(['x']),
      changedParentKeys: new Set(['p']),
    });
    const second = propose(proposals, [{ value: 'b' }], current, {
      changedParentKeys: new Set(['q']),
    });
    const third = propose(proposals, [{ value: 'c' }], current);

    const acceptance = proposals.accept(second.items)!;
    expect(acceptance.removedValues).toEqual(new Set(['x']));
    expect(acceptance.changedParentKeys).toEqual(new Set(['p', 'q']));
    // The later proposal stays pending, and the earlier ones are gone.
    expect(proposals.latest?.items).toBe(third.items);
    expect(proposals.accept(first.items)).toEqual({
      removedValues: new Set(),
      changedParentKeys: new Set(),
    });
    expect(proposals.latest).toBe(null);
  });
});
