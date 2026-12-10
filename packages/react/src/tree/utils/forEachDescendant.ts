import type { TreeItemValue, TreeParentKeyed } from '../store/types';

import { getParentKey } from './itemIdKey';

/**
 * Visits the descendants of `parentValue` (the root when `null`) in pre-order, without recursion,
 * so arbitrarily deep trees cannot overflow the call stack.
 * The children of an item are skipped when `shouldDescend` returns `false` for it.
 * The walk stops as soon as `visit` returns `false`.
 *
 * @returns `false` when `visit` stopped the walk, `true` otherwise.
 */
export function forEachDescendant(
  childrenLookup: TreeParentKeyed<readonly TreeItemValue[]>,
  parentValue: TreeItemValue | null,
  visit: (itemValue: TreeItemValue) => boolean | void,
  shouldDescend?: (itemValue: TreeItemValue) => boolean,
): boolean {
  const pending: TreeItemValue[] = [];
  const pushChildren = (itemValue: TreeItemValue | null) => {
    const children = childrenLookup[getParentKey(itemValue)];
    if (children == null) {
      return;
    }
    for (let index = children.length - 1; index >= 0; index -= 1) {
      pending.push(children[index]);
    }
  };

  pushChildren(parentValue);
  while (pending.length > 0) {
    const itemValue = pending.pop()!;
    if (visit(itemValue) === false) {
      return false;
    }
    if (shouldDescend == null || shouldDescend(itemValue)) {
      pushChildren(itemValue);
    }
  }
  return true;
}

/** The descendants of `parentValue` (the root when `null`) that show while `expandedSet` holds the expanded items, in order. */
export function getVisibleDescendants(
  childrenLookup: TreeParentKeyed<readonly TreeItemValue[]>,
  parentValue: TreeItemValue | null,
  expandedSet: ReadonlySet<TreeItemValue>,
): TreeItemValue[] {
  const result: TreeItemValue[] = [];
  forEachDescendant(
    childrenLookup,
    parentValue,
    (itemValue) => {
      result.push(itemValue);
    },
    (itemValue) => expandedSet.has(itemValue),
  );
  return result;
}
