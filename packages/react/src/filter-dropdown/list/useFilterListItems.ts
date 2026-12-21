'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useCompositeListContext } from '../../internals/composite/list/CompositeListContext';
import type { FilterDropdownRootContext } from '../root/FilterDropdownRootContext';
import { useFilterDropdownItemContext } from '../root/FilterDropdownRootContext';

/**
 * Reports changes to the items in a filterable list before the host reports its highlight.
 *
 * @internal
 */
export function useFilterListItems(onItemsChange: FilterDropdownRootContext['onItemsChange']) {
  const { listRef } = useFilterDropdownItemContext();
  const compositeList = useCompositeListContext();

  // `null` distinguishes the initial registration from a list emptied by filtering.
  const previousItemsRef = React.useRef<readonly (HTMLElement | null)[] | null>(null);

  const handleItemMapChange = useStableCallback(() => {
    const items = listRef.current;
    const previousItems = previousItemsRef.current;
    // Iterate the dense snapshot so a gap left by an explicit index doesn't skip a comparison.
    if (
      previousItems?.length === items.length &&
      previousItems.every((item, index) => item === items[index])
    ) {
      return;
    }

    // CompositeList mutates the array in place. A metadata-only update can reuse the snapshot.
    previousItemsRef.current = [...items];
    if (previousItems !== null) {
      onItemsChange(previousItems);
    }
  });

  // CompositeList notifies subscribers before its own `onMapChange`.
  useIsoLayoutEffect(() => {
    return compositeList.subscribeMapChange(handleItemMapChange);
  }, [compositeList, handleItemMapChange]);

  return listRef;
}
