'use client';
import type * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { findScrollContainer, findScrollContainers } from '../utils/findScrollContainer';
import { scrollIntoContainersView } from '../utils/viewport';
import { ITEM_SELECTOR } from '../utils/itemKey';
import { useTreeRootContext } from '../root/TreeRootContext';

/**
 * Attaches the viewport of the list, which brings a rendered row into view within
 * the nearest scroll container around the list, and within the outer ones while the
 * row has focus. A virtualized list scrolls to the rows it doesn't render itself.
 */
export function useTreeListViewport(listRef: React.RefObject<HTMLElement | null>) {
  const store = useTreeRootContext();

  useIsoLayoutEffect(() => {
    const listEl = listRef.current;
    if (!listEl) {
      return undefined;
    }
    // A breakpoint can change which ancestors scroll along either axis without
    // rendering the list again. Resolve them when measuring or revealing a row.
    return store.rows.attachViewport({
      // Rows can differ in height, so measure the row itself, or a rendered one while
      // a virtualized list doesn't render it.
      getRowHeight: (itemValue) =>
        (
          store.rows.getItemDOMElement(itemValue) ??
          listEl.querySelector<HTMLElement>(ITEM_SELECTOR)
        )?.offsetHeight ?? 0,
      getScrollportHeight: () => findScrollContainer(listEl, 'vertical').clientHeight,
      scrollToItem: (itemValue) =>
        scrollIntoContainersView(
          findScrollContainers(listEl, 'vertical'),
          store.rows.getItemDOMElement(itemValue),
          'vertical',
        ),
      scrollElementIntoView: (element) => {
        scrollIntoContainersView(findScrollContainers(listEl, 'vertical'), element, 'vertical');
        scrollIntoContainersView(findScrollContainers(listEl, 'horizontal'), element, 'horizontal');
      },
    });
  }, [store, listRef]);
}
