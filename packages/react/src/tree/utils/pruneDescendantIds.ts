import type { TreeItemValue, TreeState } from '../store/types';

import { getItemKey, getParentKey } from './itemKey';
import { getChildrenIndexes } from './lookup';

/** The lookups the walks read. A `TreeState` has them. */
type ItemLookups = Pick<TreeState, 'itemMetaLookup' | 'itemOrderedChildValuesLookup'>;

/** The value of the parent of an item, or `null` for a root item or an unknown one. */
export function getParentValue(
  state: Pick<ItemLookups, 'itemMetaLookup'>,
  itemValue: TreeItemValue,
): TreeItemValue | null {
  return state.itemMetaLookup[getItemKey(itemValue)]?.parentValue ?? null;
}

/**
 * Given a set of item IDs, removes any item whose ancestor is also in the set.
 * This keeps only the topmost items, pruning dominated descendants.
 */
export function pruneDescendantIds(
  itemValues: ReadonlySet<TreeItemValue>,
  state: Pick<ItemLookups, 'itemMetaLookup'>,
): TreeItemValue[] {
  const result: TreeItemValue[] = [];
  for (const id of itemValues) {
    if (!isInSubtreeOf(state, getParentValue(state, id), itemValues)) {
      result.push(id);
    }
  }
  return result;
}

/** Whether `itemValue` or one of its ancestors is in `rootIds`. */
export function isInSubtreeOf(
  state: Pick<ItemLookups, 'itemMetaLookup'>,
  itemValue: TreeItemValue | null,
  rootIds: ReadonlySet<TreeItemValue>,
): boolean {
  for (let id = itemValue; id != null; id = getParentValue(state, id)) {
    if (rootIds.has(id)) {
      return true;
    }
  }
  return false;
}

/**
 * The ancestors of `itemValues` in the hierarchy `state` describes: the only
 * models a walk towards those items has to enter.
 */
export function collectAncestorIds(
  state: Pick<ItemLookups, 'itemMetaLookup'>,
  itemValues: Iterable<TreeItemValue>,
): Set<TreeItemValue> {
  const ancestorValues = new Set<TreeItemValue>();
  for (const itemValue of itemValues) {
    for (
      let id = getParentValue(state, itemValue);
      id != null && !ancestorValues.has(id);
      id = getParentValue(state, id)
    ) {
      ancestorValues.add(id);
    }
  }
  return ancestorValues;
}

/** The `index` among the children of `parentValue` once `itemValues` leave them. */
export function getIndexAfterRemoval(
  state: ItemLookups,
  itemValues: readonly TreeItemValue[],
  parentValue: TreeItemValue | null,
  index: number,
): number {
  const siblings = state.itemOrderedChildValuesLookup[getParentKey(parentValue)];
  let result = index;
  for (const id of itemValues) {
    if (siblings != null && getParentValue(state, id) === parentValue) {
      const itemIndex = getChildrenIndexes(siblings)[getItemKey(id)] ?? -1;
      if (itemIndex !== -1 && itemIndex < index) {
        result -= 1;
      }
    }
  }
  return result;
}
