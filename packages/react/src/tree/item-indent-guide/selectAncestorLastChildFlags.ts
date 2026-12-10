import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { TreeItemValue, TreeState } from '../store/types';
import {
  itemMetaLookupSelector,
  projectedChildrenLookupSelector,
  selectors,
} from '../store/selectors';
import { getItemIdKey, getParentKey } from '../utils/itemIdKey';

// Cache flags only for rows that actually render an indent guide. Precomputing
// one copied ancestor array for every item costs O(N * depth) memory on a deep
// tree and the recursive DFS can overflow the call stack. The lookup identities
// are immutable, so they also make safe weak cache keys for stable array values.
const ancestorLastChildFlagsCache = new WeakMap<
  object,
  WeakMap<object, Map<TreeItemValue, boolean[]>>
>();

/**
 * Returns a boolean array of length `level - 1` for the given item.
 * Each entry indicates whether the ancestor at that depth is the last child of its parent,
 * for IDE-style guide line truncation.
 */
export function selectAncestorLastChildFlags(
  state: TreeState,
  itemValue: TreeItemValue,
): boolean[] {
  const metaLookup = itemMetaLookupSelector(state);
  const childrenLookup = projectedChildrenLookupSelector(state);
  let byChildrenLookup = ancestorLastChildFlagsCache.get(metaLookup);
  if (byChildrenLookup == null) {
    byChildrenLookup = new WeakMap();
    ancestorLastChildFlagsCache.set(metaLookup, byChildrenLookup);
  }
  let byItem = byChildrenLookup.get(childrenLookup);
  if (byItem == null) {
    byItem = new Map();
    byChildrenLookup.set(childrenLookup, byItem);
  }
  const cached = byItem.get(itemValue);
  if (cached != null) {
    return cached;
  }

  const reversedFlags: boolean[] = [];
  let ancestorId = metaLookup[getItemIdKey(itemValue)]?.parentValue ?? null;
  while (ancestorId != null) {
    const ancestorMeta = metaLookup[getItemIdKey(ancestorId)];
    if (ancestorMeta == null) {
      break;
    }
    let isLast: boolean;
    if (ancestorMeta.parentValue === null && state.itemCollection.groups !== undefined) {
      // Grouped top-level items count per group, as `aria-setsize` does.
      isLast =
        selectors.itemPositionInSet(state, ancestorId) ===
        selectors.itemSiblingsCount(state, ancestorId);
    } else {
      const siblings = childrenLookup[getParentKey(ancestorMeta.parentValue)] ?? EMPTY_ARRAY;
      isLast = siblings[siblings.length - 1] === ancestorId;
    }
    reversedFlags.push(isLast);
    ancestorId = ancestorMeta.parentValue;
  }

  const flags = reversedFlags.length === 0 ? EMPTY_ARRAY : reversedFlags.reverse();
  byItem.set(itemValue, flags);
  return flags;
}
