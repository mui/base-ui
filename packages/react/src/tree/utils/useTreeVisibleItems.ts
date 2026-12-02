'use client';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useTreeRootContext } from '../root/TreeRootContext';
import { selectors } from '../store/selectors';

/**
 * Returns the items in view: the items whose ancestors are expanded and that the filter shows,
 * in order. An item's index matches `eventDetails.index` in `onItemHighlighted`.
 * Use it to render only some of the items, such as in a virtualized list.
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
  useIsoLayoutEffect(() => {
    store.interaction.handleVisibleItemsCommit(visibleItems);
  }, [store, visibleItems]);
  return visibleItems;
}
