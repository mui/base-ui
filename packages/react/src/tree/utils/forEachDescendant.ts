import type { TreeItemValue } from '../store/types';

/**
 * Walks in pre-order, without recursion, so arbitrarily deep trees can't overflow the call stack.
 * The walk stops as soon as `visit` returns `false`, and then returns `false` too.
 */
export function forEachDescendant(
  childrenLookup: ReadonlyMap<TreeItemValue | null, readonly TreeItemValue[]>,
  parentValue: TreeItemValue | null,
  visit: (itemValue: TreeItemValue) => boolean | void,
  shouldDescend?: (itemValue: TreeItemValue) => boolean,
): boolean {
  const pending: TreeItemValue[] = [];
  const pushChildren = (itemValue: TreeItemValue | null) => {
    const children = childrenLookup.get(itemValue);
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

export function getVisibleDescendants(
  childrenLookup: ReadonlyMap<TreeItemValue | null, readonly TreeItemValue[]>,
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
