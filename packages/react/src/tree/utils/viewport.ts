import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import type { TreeItemValue } from '../store/types';
import { getVerticalScale } from './getVerticalScale';

export interface TreeViewport {
  /** `0` while the row can't be measured. */
  getRowHeight: (itemValue: TreeItemValue) => number;
  getScrollportHeight: () => number;
  scrollToItem: (itemValue: TreeItemValue) => void;
  scrollElementIntoView: (element: HTMLElement) => void;
}

export function getRowsPerPage(height: number, rowHeight: number): number {
  return rowHeight > 0 ? Math.max(1, Math.floor(height / rowHeight)) : 0;
}

export function isDocumentScroller(element: Element): boolean {
  const doc = ownerDocument(element);
  return element === doc.scrollingElement || element === doc.documentElement;
}

/**
 * Reads live bounding rects rather than the `offsetParent` chain, so it stays correct when the
 * container isn't positioned, or when scroll containers between it and `element` are scrolled.
 *
 * `pending` and the returned value are how far, in client pixels, smooth scrolls are still going to
 * move `element` toward the start: its live position doesn't reflect it yet.
 */
export function scrollIntoContainerView(
  container: HTMLElement,
  element: HTMLElement | null,
  orientation: 'horizontal' | 'vertical',
  pending = 0,
): number {
  if (element == null) {
    return 0;
  }
  const vertical = orientation === 'vertical';
  const isPage = isDocumentScroller(container);
  const containerRect = container.getBoundingClientRect();
  let scale: number;
  if (isPage) {
    scale = 1;
  } else if (vertical) {
    scale = getVerticalScale(container, containerRect);
  } else {
    scale = container.offsetWidth > 0 ? containerRect.width / container.offsetWidth : 1;
  }
  if (scale === 0) {
    return 0;
  }
  const styles = ownerWindow(container).getComputedStyle(container);
  const paddingStart =
    (parseFloat(vertical ? styles.scrollPaddingTop : styles.scrollPaddingLeft) || 0) * scale;
  const paddingEnd =
    (parseFloat(vertical ? styles.scrollPaddingBottom : styles.scrollPaddingRight) || 0) * scale;
  let scrollportStart: number;
  if (isPage) {
    scrollportStart = 0;
  } else if (vertical) {
    scrollportStart = containerRect.top + container.clientTop * scale;
  } else {
    scrollportStart = containerRect.left + container.clientLeft * scale;
  }
  // The page's scrollport is the viewport, which `documentElement` measures.
  const scrollportBox = isPage ? ownerDocument(container).documentElement : container;
  const scrollportEnd =
    scrollportStart + (vertical ? scrollportBox.clientHeight : scrollportBox.clientWidth) * scale;
  const elementRect = element.getBoundingClientRect();
  const elementStyles = ownerWindow(element).getComputedStyle(element);
  // Scaled like the padding: the element sits inside the container.
  const marginStart =
    (parseFloat(vertical ? elementStyles.scrollMarginTop : elementStyles.scrollMarginLeft) || 0) *
    scale;
  const marginEnd =
    (parseFloat(vertical ? elementStyles.scrollMarginBottom : elementStyles.scrollMarginRight) ||
      0) * scale;

  const startGap =
    (vertical ? elementRect.top : elementRect.left) -
    pending -
    marginStart -
    (scrollportStart + paddingStart);
  const endGap =
    (vertical ? elementRect.bottom : elementRect.right) -
    pending +
    marginEnd -
    (scrollportEnd - paddingEnd);

  // As native `scrollIntoView` "nearest" does, an element larger than the visible band aligns its
  // other edge, so the part already in view stays.
  const larger = endGap > startGap;
  let delta = 0;
  if (startGap < 0 && endGap <= 0) {
    delta = larger ? endGap : startGap;
  } else if (endGap > 0 && startGap >= 0) {
    delta = larger ? startGap : endGap;
  }
  if (delta === 0) {
    return 0;
  }
  // Under `scroll-behavior: smooth` the assignment animates, so compare the clamped target with
  // the position read back: an immediate scroll leaves nothing pending.
  const scrollSize = vertical
    ? container.scrollHeight - scrollportBox.clientHeight
    : container.scrollWidth - scrollportBox.clientWidth;
  // RTL horizontal scrolling runs from `-scrollSize` to `0`.
  const rtl = !vertical && styles.direction === 'rtl';
  const min = rtl ? -scrollSize : 0;
  const max = rtl ? 0 : scrollSize;
  const current = vertical ? container.scrollTop : container.scrollLeft;
  const next = current + delta / scale;
  if (vertical) {
    container.scrollTop = next;
  } else {
    container.scrollLeft = next;
  }
  const target = Math.min(Math.max(next, min), Math.max(min, max));
  return (target - (vertical ? container.scrollTop : container.scrollLeft)) * scale;
}

/**
 * `containers` go from the nearest one out. The outer ones, such as the page, only scroll for the
 * focused row: a tree whose own container runs past the window would otherwise leave it off screen.
 */
export function scrollIntoContainersView(
  containers: HTMLElement[],
  element: HTMLElement | null,
  orientation: 'horizontal' | 'vertical',
): void {
  if (element == null || containers.length === 0) {
    return;
  }
  let pending = scrollIntoContainerView(containers[0], element, orientation);
  if (!contains(element, activeElement(ownerDocument(element)))) {
    return;
  }
  for (let i = 1; i < containers.length; i += 1) {
    pending += scrollIntoContainerView(containers[i], element, orientation, pending);
  }
}
