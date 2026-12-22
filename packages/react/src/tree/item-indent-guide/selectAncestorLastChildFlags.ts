import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { TreeItemValue, TreeState } from '../store/types';
import {
  itemMetaLookupSelector,
  projectedChildrenLookupSelector,
  selectors,
} from '../store/selectors';

// Cached only for the rows that render a guide: precomputing an ancestor array for every item
// costs O(N * depth) memory. The lookups are immutable, so their identities are safe cache keys.
const ancestorLastChildFlagsCache = new WeakMap<
  object,
  WeakMap<object, Map<TreeItemValue, boolean[]>>
>();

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
  let ancestorId = metaLookup.get(itemValue)?.parentValue ?? null;
  while (ancestorId != null) {
    const ancestorMeta = metaLookup.get(ancestorId);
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
      const siblings = childrenLookup.get(ancestorMeta.parentValue) ?? EMPTY_ARRAY;
      isLast = siblings[siblings.length - 1] === ancestorId;
    }
    reversedFlags.push(isLast);
    ancestorId = ancestorMeta.parentValue;
  }

  const flags = reversedFlags.length === 0 ? EMPTY_ARRAY : reversedFlags.reverse();
  byItem.set(itemValue, flags);
  return flags;
}
