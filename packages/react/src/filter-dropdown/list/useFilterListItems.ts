'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useCompositeListContext } from '../../internals/composite/list/CompositeListContext';
import { isSameNodeOrder } from '../../internals/composite/list/CompositeListModel';
import type { FilterDropdownRootContext } from '../root/FilterDropdownRootContext';

export function useFilterListItems(
  listRef: React.RefObject<readonly (HTMLElement | null)[]>,
  onItemsChange: FilterDropdownRootContext['onItemsChange'],
) {
  const { subscribeMapChange } = useCompositeListContext();
  const previousItemsRef = React.useRef<readonly (HTMLElement | null)[] | null>(null);
  const handleMapChange = useStableCallback(() => {
    const items = listRef.current;
    const previousItems = previousItemsRef.current;
    if (previousItems !== null && isSameNodeOrder(previousItems, items)) {
      return;
    }
    // CompositeList mutates its list in place. Snapshot only when the elements change.
    previousItemsRef.current = [...items];
    onItemsChange(previousItems);
  });
  // Subscribers settle the highlight before the positioner's own map change handler runs.
  useIsoLayoutEffect(
    () => subscribeMapChange(handleMapChange),
    [subscribeMapChange, handleMapChange],
  );
}
