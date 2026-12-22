import type { TreeItemValue, TreeItemKeyed } from '../store/types';

export function buildChildrenIndexes(childrenIds: readonly TreeItemValue[]): TreeItemKeyed<number> {
  const indexes: TreeItemKeyed<number> = new Map();
  for (let index = 0; index < childrenIds.length; index += 1) {
    indexes.set(childrenIds[index], index);
  }
  return indexes;
}

// Children arrays are replaced, never mutated, once a lookup holds them.
const childrenIndexesCache = new WeakMap<readonly TreeItemValue[], TreeItemKeyed<number>>();

/** The index of each id among `childrenIds`, built once per array. */
export function getChildrenIndexes(childrenIds: readonly TreeItemValue[]): TreeItemKeyed<number> {
  let indexes = childrenIndexesCache.get(childrenIds);
  if (indexes === undefined) {
    indexes = buildChildrenIndexes(childrenIds);
    childrenIndexesCache.set(childrenIds, indexes);
  }
  return indexes;
}
