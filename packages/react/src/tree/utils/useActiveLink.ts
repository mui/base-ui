'use client';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { TreeStore } from '../store/TreeStore';
import type { TreeItemValue } from '../store/types';

/** While `active`, the item takes the tree's tab stop when no item is selected. */
export function useActiveLink(
  store: TreeStore<any, any>,
  itemValue: TreeItemValue,
  active: boolean,
) {
  useIsoLayoutEffect(() => {
    if (!active) {
      return undefined;
    }
    store.updateItemCount('activeLinkCounts', itemValue, 1);
    return () => store.updateItemCount('activeLinkCounts', itemValue, -1);
  }, [active, store, itemValue]);
}
