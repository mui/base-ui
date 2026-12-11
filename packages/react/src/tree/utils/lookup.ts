import type { TreeItemValue, TreeItemKeyed } from '../store/types';
import { getItemKey } from './itemKey';

/**
 * A lookup keyed by `getItemKey`, whose type prefix keeps an id such as `constructor`
 * from reading an inherited property, or by the root's symbol.
 */
export function createLookup<V>(): Record<PropertyKey, V> {
  return {};
}

/** Whether a lookup has an entry, read without listing them. */
export function hasEntries(lookup: object): boolean {
  // eslint-disable-next-line guard-for-in, @typescript-eslint/naming-convention
  for (const _ in lookup) {
    return true;
  }
  return false;
}

/** Copies a lookup. */
export function cloneLookup<T extends object>(lookup: T): T {
  return { ...lookup };
}

export function buildChildrenIndexes(childrenIds: readonly TreeItemValue[]): TreeItemKeyed<number> {
  const indexes: TreeItemKeyed<number> = createLookup();
  for (let index = 0; index < childrenIds.length; index += 1) {
    indexes[getItemKey(childrenIds[index])] = index;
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
