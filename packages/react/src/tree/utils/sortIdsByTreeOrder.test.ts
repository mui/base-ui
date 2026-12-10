import { describe, it, expect } from 'vitest';
import type { TreeState } from '../store/types';
import { buildItemsState } from '../store/itemIndex';
import { sortIdsByTreeOrder } from './sortIdsByTreeOrder';

interface Item {
  value: string;
  children?: Item[];
}

// Preorder of this tree: a, a1, a2, a3, b, b1, c
const ITEMS: Item[] = [
  { value: 'a', children: [{ value: 'a1' }, { value: 'a2' }, { value: 'a3' }] },
  { value: 'b', children: [{ value: 'b1' }] },
  { value: 'c' },
];

function makeState(items: Item[]): TreeState {
  const lookups = buildItemsState<Item>(items, {
    itemToValue: (item) => item.value,
    itemToStringLabel: (item) => item.value,
    itemToChildren: (item) => item.children,
    isItemDisabled: () => false,
    isItemSelectionDisabled: () => false,
  });
  // The util only reads the lookup tables, so a lookup-only state is sufficient.
  return lookups as unknown as TreeState;
}

describe('sortIdsByTreeOrder', () => {
  const state = makeState(ITEMS);

  it('sorts ids spanning multiple parents into preorder', () => {
    expect(sortIdsByTreeOrder(['c', 'a', 'b1', 'a2'], state)).toEqual(['a', 'a2', 'b1', 'c']);
  });

  it('orders a parent before its own descendants', () => {
    expect(sortIdsByTreeOrder(['a1', 'a'], state)).toEqual(['a', 'a1']);
  });
});
