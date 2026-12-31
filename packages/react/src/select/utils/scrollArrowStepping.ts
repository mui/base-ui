import { normalizeScrollOffset, SCROLL_EDGE_TOLERANCE_PX } from '../../utils/scrollEdges';
import type { VirtualizerHandle } from '../../virtualizer/host';

/**
 * Where a scroll arrow's next step lands in a virtualized list. It follows the same rules as
 * `getTargetScrollTop`, so an arrow steps identically whether or not the list is virtualized.
 * Returns `null` when the virtualizer doesn't know the position of an item yet.
 */
export function getVirtualizedTargetScrollTop(
  virtualizer: VirtualizerHandle,
  itemCount: number,
  isUp: boolean,
  scrollTop: number,
  clientHeight: number,
  scrollArrowHeight: number,
  maxScrollTop: number,
): number | null {
  if (isUp) {
    const visibleTop = scrollTop + scrollArrowHeight - SCROLL_EDGE_TOLERANCE_PX;
    const indexAtTop = virtualizer.getIndexAtOffset(visibleTop);
    if (indexAtTop === null) {
      return 0;
    }

    const metricsAtTop = virtualizer.getItemMetrics(indexAtTop);
    if (!metricsAtTop) {
      return null;
    }

    const firstVisibleIndex = metricsAtTop.offset >= visibleTop ? indexAtTop : indexAtTop + 1;
    if (firstVisibleIndex === 0 || firstVisibleIndex >= itemCount) {
      return 0;
    }

    const previousItem = virtualizer.getItemMetrics(firstVisibleIndex - 1);
    return previousItem
      ? normalizeScrollOffset(previousItem.offset - scrollArrowHeight, maxScrollTop)
      : null;
  }

  if (itemCount === 0) {
    return maxScrollTop;
  }

  const visibleBottom = scrollTop + clientHeight - scrollArrowHeight + SCROLL_EDGE_TOLERANCE_PX;
  const indexAtBottom = virtualizer.getIndexAtOffset(visibleBottom) ?? 0;
  const metricsAtBottom = virtualizer.getItemMetrics(indexAtBottom);
  if (!metricsAtBottom) {
    return null;
  }

  const isCutOff = metricsAtBottom.offset + metricsAtBottom.size > visibleBottom;
  // A first item that is taller than the list is skipped, as aligning its end wouldn't scroll past it.
  const nextIndex = Math.max(1, isCutOff ? indexAtBottom : indexAtBottom + 1);
  if (nextIndex >= itemCount) {
    return maxScrollTop;
  }

  const nextItem = virtualizer.getItemMetrics(nextIndex);
  return nextItem
    ? normalizeScrollOffset(
        nextItem.offset + nextItem.size - clientHeight + scrollArrowHeight,
        maxScrollTop,
      )
    : null;
}

export function getTargetScrollTop(
  items: Array<HTMLElement | null>,
  isUp: boolean,
  scrollTop: number,
  clientHeight: number,
  scrollArrowHeight: number,
  maxScrollTop: number,
) {
  if (isUp) {
    const visibleTop = scrollTop + scrollArrowHeight - SCROLL_EDGE_TOLERANCE_PX;
    const firstVisibleIndex = items.findIndex((item) => item && item.offsetTop >= visibleTop);
    const previousItem = items[firstVisibleIndex - 1];

    return previousItem
      ? normalizeScrollOffset(previousItem.offsetTop - scrollArrowHeight, maxScrollTop)
      : 0;
  }

  const visibleBottom = scrollTop + clientHeight - scrollArrowHeight + SCROLL_EDGE_TOLERANCE_PX;
  const nextIndex = items.findIndex(
    (item) => item && item.offsetTop + item.offsetHeight > visibleBottom,
  );
  // A first item that is taller than the list is skipped, as aligning its end wouldn't scroll past it.
  const nextItem = nextIndex === 0 ? items[1] : items[nextIndex];

  return nextItem
    ? normalizeScrollOffset(
        nextItem.offsetTop + nextItem.offsetHeight - clientHeight + scrollArrowHeight,
        maxScrollTop,
      )
    : maxScrollTop;
}
