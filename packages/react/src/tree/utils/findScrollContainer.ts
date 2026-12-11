import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { getComposedParentElement } from '../../utils/popups/focus/tabbable';
import type { ScrollAxis } from '../../utils/scrollable';
import { isDocumentScroller } from './viewport';

/** Whether `element` scrolls along `axis` once it overflows, whatever its current size. */
function scrollsAlong(element: HTMLElement, axis: ScrollAxis): boolean {
  const win = ownerWindow(element);
  const style = win.getComputedStyle(element);
  const overflow = axis === 'vertical' ? style.overflowY : style.overflowX;
  if (overflow !== 'auto' && overflow !== 'scroll') {
    return false;
  }
  const doc = ownerDocument(element);
  if (element !== doc.body) {
    return true;
  }
  // While the root element's overflow is `visible`, the body's applies to the
  // viewport instead: the page scrolls, not the body.
  const rootStyle = win.getComputedStyle(doc.documentElement);
  return rootStyle.overflowX !== 'visible' || rootStyle.overflowY !== 'visible';
}

/**
 * Walks up the DOM from `start` and returns the nearest ancestor that
 * reports an `overflow` of `auto` / `scroll` along `axis`, crossing
 * shadow-root boundaries. Falls back to the document's scrolling element if
 * none is found.
 */
export function findScrollContainer(start: HTMLElement, axis: ScrollAxis): HTMLElement {
  const doc = ownerDocument(start);
  let current: HTMLElement | null = start;
  while (current && current !== doc.documentElement) {
    if (scrollsAlong(current, axis)) {
      return current;
    }
    const parent = getComposedParentElement(current);
    current = parent instanceof ownerWindow(current).HTMLElement ? parent : null;
  }
  return (doc.scrollingElement as HTMLElement | null) ?? doc.documentElement;
}

/**
 * The scroll containers along `axis` around `start`, from the nearest one out
 * to the document's scrolling element.
 */
export function findScrollContainers(start: HTMLElement, axis: ScrollAxis): HTMLElement[] {
  let container = findScrollContainer(start, axis);
  const containers = [container];
  while (!isDocumentScroller(container)) {
    const parent = getComposedParentElement(container);
    if (!(parent instanceof ownerWindow(container).HTMLElement)) {
      break;
    }
    container = findScrollContainer(parent, axis);
    containers.push(container);
  }
  return containers;
}
