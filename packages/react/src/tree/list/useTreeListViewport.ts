'use client';
import type * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { findScrollContainers } from '../utils/findScrollContainer';
import { scrollIntoContainersView } from '../utils/viewport';
import { ITEM_SELECTOR } from '../utils/itemIdKey';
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
    const scrollContainers = findScrollContainers(listEl, 'vertical');
    const scrollContainer = scrollContainers[0];
    // A wrapper can scroll along one axis only, such as `overflow-x: auto` with
    // `overflow-y: hidden`, so each axis has its own containers.
    const horizontalScrollContainers = findScrollContainers(listEl, 'horizontal');

    // Rows are aligned with the nearest edge of the tree's own scroll container,
    // like Menu, Select and Combobox do.
    return store.items.attachViewport({
      // Rows can differ in height, so measure the row itself, or a rendered one while
      // a virtualized list doesn't render it.
      getRowHeight: (itemValue) =>
        (
          store.items.getItemDOMElement(itemValue) ??
          listEl.querySelector<HTMLElement>(ITEM_SELECTOR)
        )?.offsetHeight ?? 0,
      getScrollportHeight: () => scrollContainer.clientHeight,
      scrollToItem: (itemValue) =>
        scrollIntoContainersView(
          scrollContainers,
          store.items.getItemDOMElement(itemValue),
          'vertical',
        ),
      scrollElementIntoView: (element) => {
        scrollIntoContainersView(scrollContainers, element, 'vertical');
        scrollIntoContainersView(horizontalScrollContainers, element, 'horizontal');
      },
    });
  }, [store, listRef]);
}
