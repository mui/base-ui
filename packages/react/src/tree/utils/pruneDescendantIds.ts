import type { TreeItemValue, TreeState } from '../store/types';

import { selectors } from '../store/selectors';

/**
 * Given a set of item IDs, removes any item whose ancestor is also in the set.
 * This keeps only the topmost items, pruning dominated descendants.
 */
export function pruneDescendantIds(
  itemValues: ReadonlySet<TreeItemValue>,
  state: TreeState,
): TreeItemValue[] {
  const result: TreeItemValue[] = [];
  for (const id of itemValues) {
    if (!isInSubtreeOf(state, selectors.itemParentValue(state, id), itemValues)) {
      result.push(id);
    }
  }
  return result;
}

/** Whether `itemValue` or one of its ancestors is in `rootIds`. */
export function isInSubtreeOf(
  state: TreeState,
  itemValue: TreeItemValue | null,
  rootIds: ReadonlySet<TreeItemValue>,
): boolean {
  for (let id = itemValue; id != null; id = selectors.itemParentValue(state, id)) {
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
  state: TreeState,
  itemValues: Iterable<TreeItemValue>,
): Set<TreeItemValue> {
  const ancestorValues = new Set<TreeItemValue>();
  for (const itemValue of itemValues) {
    for (
      let id = selectors.itemParentValue(state, itemValue);
      id != null && !ancestorValues.has(id);
      id = selectors.itemParentValue(state, id)
    ) {
      ancestorValues.add(id);
    }
  }
  return ancestorValues;
}

/** The `index` among the children of `parentValue` once `itemValues` leave them. */
export function getIndexAfterRemoval(
  state: TreeState,
  itemValues: readonly TreeItemValue[],
  parentValue: TreeItemValue | null,
  index: number,
): number {
  let result = index;
  for (const id of itemValues) {
    if (selectors.itemParentValue(state, id) === parentValue) {
      const itemIndex = selectors.itemIndex(state, id);
      if (itemIndex !== -1 && itemIndex < index) {
        result -= 1;
      }
    }
  }
  return result;
}
