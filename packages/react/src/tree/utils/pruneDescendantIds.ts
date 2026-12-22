import type { TreeItemValue, TreeState } from '../store/types';
import { getItemIndex, getParentValue } from '../store/itemLookups';

type ItemLookups = Pick<TreeState, 'itemMetaLookup' | 'itemOrderedChildValuesLookup'>;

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

/** Doesn't walk the ancestors of the ids that `ancestorValues` already holds. */
export function collectAncestorIds(
  state: Pick<ItemLookups, 'itemMetaLookup'>,
  itemValues: Iterable<TreeItemValue>,
  ancestorValues = new Set<TreeItemValue>(),
): Set<TreeItemValue> {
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

export function getIndexAfterRemoval(
  state: ItemLookups,
  itemValues: readonly TreeItemValue[],
  parentValue: TreeItemValue | null,
  index: number,
): number {
  let result = index;
  for (const id of itemValues) {
    if (getParentValue(state, id) === parentValue) {
      const itemIndex = getItemIndex(state, id);
      if (itemIndex !== -1 && itemIndex < index) {
        result -= 1;
      }
    }
  }
  return result;
}
