'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeItemModelsContext } from '../root/TreeItemModelsContext';
import { selectors } from '../store/selectors';
import type { TreeState } from '../store/types';
import { getItemKey } from './itemKey';

const selectItemModelLookup = (state: TreeState) => state.itemModelLookup;

/**
 * Returns the items in view: the items whose ancestors are expanded and that the filter shows,
 * in order.
 * An item's index matches `eventDetails.index` in `onItemHighlighted`.
 * Call it in a component inside `<Tree.Root>` to render only some of the items, such as in a
 * virtualized list.
 * Treat the result as read-only.
 */
export function useTreeVisibleItems<TItem = any>(): TItem[] {
  const store = useTreeRootContext();
  // While a component renders the items itself, the list holds focus for a row it doesn't render.
  useIsoLayoutEffect(() => {
    store.updateCount('visibleItemsHookCount', 1);
    return () => store.updateCount('visibleItemsHookCount', -1);
  }, [store]);
  const visibleItems = useStore(store, selectors.visibleItemModels);
  const flatList = useStore(store, selectors.flatList);
  const storeItemModels = useStore(store, selectItemModelLookup);
  const itemModels = React.useContext(TreeItemModelsContext);
  // A passive effect, so a highlight reported here reaches the app after its layout effects
  // run, such as the one that sets the ref to its virtualizer.
  React.useEffect(() => {
    store.focus.handleVisibleItemsCommit(visibleItems);
  }, [store, visibleItems]);
  // Controlled items reach the store after the items in view render.
  return React.useMemo(() => {
    if (itemModels == null || itemModels === storeItemModels) {
      return visibleItems;
    }
    const items: TItem[] = [];
    for (const itemValue of flatList) {
      const key = getItemKey(itemValue);
      if (key in itemModels) {
        items.push(itemModels[key]);
      }
    }
    return items;
  }, [itemModels, storeItemModels, flatList, visibleItems]);
}
