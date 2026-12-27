import {
  getComputedStyle,
  getParentNode,
  isHTMLElement,
  isLastTraversableNode,
} from '@floating-ui/utils/dom';
import type { TextDirection } from '../direction-context/DirectionContext';

export { stopEvent } from '../../utils/popups/event';
export {
  isIndexOutOfListBounds,
  isListIndexDisabled,
  findNonDisabledListIndex,
  getMaxListIndex,
  getMinListIndex,
} from './listIndex';

export const ARROW_UP = 'ArrowUp';
export const ARROW_DOWN = 'ArrowDown';
export const ARROW_LEFT = 'ArrowLeft';
export const ARROW_RIGHT = 'ArrowRight';
export const HOME = 'Home';
export const END = 'End';
export const PAGE_UP = 'PageUp';
export const PAGE_DOWN = 'PageDown';

export const COMPOSITE_KEYS = new Set([ARROW_UP, ARROW_DOWN, ARROW_LEFT, ARROW_RIGHT, HOME, END]);

export const SHIFT = 'Shift' as const;
export const MODIFIER_KEYS = [SHIFT, 'Control', 'Alt', 'Meta'] as const;
export type ModifierKey = (typeof MODIFIER_KEYS)[number];

export function isNativeInput(
  element: EventTarget,
): element is HTMLElement & (HTMLInputElement | HTMLTextAreaElement) {
  return (
    isHTMLElement(element) &&
    (element.tagName === 'TEXTAREA' ||
      (element.tagName === 'INPUT' && (element as HTMLInputElement).selectionStart != null))
  );
}

export function scrollIntoViewIfNeeded(
  scrollContainer: HTMLElement | null,
  element: HTMLElement | null,
  direction: TextDirection,
  orientation: 'horizontal' | 'vertical' | 'both',
) {
  if (!scrollContainer || !element || !element.scrollTo) {
    return;
  }

  // LTR aligns the right edges first, RTL the left ones.
  const left = getScrollTarget(
    scrollContainer,
    element,
    true,
    orientation !== 'vertical',
    direction === 'ltr',
  );
  const top = getScrollTarget(scrollContainer, element, false, orientation !== 'horizontal', false);

  // Even a no-op scroll can cancel WebKit's pending scroll to a focused element.
  if (left !== scrollContainer.scrollLeft || top !== scrollContainer.scrollTop) {
    scrollContainer.scrollTo({ left, top, behavior: 'auto' });
  }
}

/**
 * The scroll position on one axis that brings `element` into view, or the current one when it is
 * already visible. `preferEnd` picks the edge to align when the element overflows both.
 */
function getScrollTarget(
  scrollContainer: HTMLElement,
  element: HTMLElement,
  isHorizontal: boolean,
  enabled: boolean,
  preferEnd: boolean,
) {
  const start = isHorizontal ? 'Left' : 'Top';
  const end = isHorizontal ? 'Right' : 'Bottom';
  const size = isHorizontal ? 'Width' : 'Height';
  const scroll = scrollContainer[`scroll${start}` as const];
  const clientSize = scrollContainer[`client${size}` as const];
  const range = enabled ? scrollContainer[`scroll${size}` as const] - clientSize : 0;

  if (range > 0) {
    const offset = getLayoutOffset(element, scrollContainer)[isHorizontal ? 'left' : 'top'];
    const containerStyles = getComputedStyle(scrollContainer);
    const elementStyles = getComputedStyle(element);
    const paddingStart = parseFloat(containerStyles[`scrollPadding${start}` as const]) || 0;
    const paddingEnd = parseFloat(containerStyles[`scrollPadding${end}` as const]) || 0;
    const startEdge = offset - (parseFloat(elementStyles[`scrollMargin${start}` as const]) || 0);
    const offsetEnd = offset + element[`offset${size}` as const];
    const endEdge = offsetEnd + (parseFloat(elementStyles[`scrollMargin${end}` as const]) || 0);
    const overflowsStart = startEdge < scroll + paddingStart;

    // Scroll padding and margins can put the target beyond an edge we already reached. Other layouts
    // can also reverse the scroll direction, so never skip while the element itself is cut off.
    const isRtl = isHorizontal && containerStyles.direction === 'rtl';
    const isReversed =
      containerStyles.display.includes('flex') &&
      containerStyles.flexDirection === (isHorizontal ? 'row-reverse' : 'column-reverse');
    const scrollsNegative = isRtl !== isReversed;

    if (endEdge > scroll + clientSize - paddingEnd && (preferEnd || !overflowsStart)) {
      const isAtEnd = scroll === (scrollsNegative ? 0 : range) && offsetEnd <= scroll + clientSize;
      return isAtEnd ? scroll : endEdge - clientSize + paddingEnd;
    }
    if (overflowsStart) {
      const isAtStart = scroll === (scrollsNegative ? -range : 0) && offset >= scroll;
      return isAtStart ? scroll : startEdge - paddingStart;
    }
  }

  return scroll;
}

/**
 * The element's layout offset from the ancestor's padding box. Measures both from the top of their
 * `offsetParent` chains, so it works whether or not the ancestor is positioned.
 */
export function getLayoutOffset(element: HTMLElement, ancestor: HTMLElement) {
  const elementOffset = getCumulativeOffset(element);
  const ancestorOffset = getCumulativeOffset(ancestor);

  let left = elementOffset.left - ancestorOffset.left - ancestor.clientLeft;
  let top = elementOffset.top - ancestorOffset.top - ancestor.clientTop;

  // Layout offsets ignore scrolling, so subtract the scroll of containers between the element and
  // the ancestor (`getParentNode` crosses shadow boundaries). The ancestor's own scroll is left
  // out: the element scrolls along with it.
  let node: Node | null = getParentNode(element);
  while (isHTMLElement(node) && node !== ancestor && !isLastTraversableNode(node)) {
    left -= node.scrollLeft;
    top -= node.scrollTop;
    node = getParentNode(node);
  }

  return { left, top };
}

function getCumulativeOffset(element: HTMLElement) {
  let left = 0;
  let top = 0;
  let currentElement: HTMLElement | null = element;

  while (currentElement != null) {
    left += currentElement.offsetLeft;
    top += currentElement.offsetTop;

    const offsetParent = currentElement.offsetParent as HTMLElement | null;
    if (offsetParent != null) {
      left += offsetParent.clientLeft;
      top += offsetParent.clientTop;
    }

    currentElement = offsetParent;
  }

  return { left, top };
}
