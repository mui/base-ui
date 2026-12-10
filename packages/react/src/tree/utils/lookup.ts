import type { TreeItemValue, TreeItemKeyed } from '../store/types';
import { getItemIdKey } from './itemIdKey';

/**
 * A lookup keyed by `getItemIdKey`, whose type prefix keeps an id such as `constructor`
 * from reading an inherited property, or by the root's symbol.
 */
export function createLookup<V>(): Record<PropertyKey, V> {
  return {};
}

/** Copies a lookup. */
export function cloneLookup<T extends object>(lookup: T): T {
  return { ...lookup };
}

export function buildChildrenIndexes(childrenIds: readonly TreeItemValue[]): TreeItemKeyed<number> {
  const indexes: TreeItemKeyed<number> = createLookup();
  for (let index = 0; index < childrenIds.length; index += 1) {
    indexes[getItemIdKey(childrenIds[index])] = index;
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
