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

// `email` and `number` inputs take typed text but have no selection API, so the caret position
// can't be read.
export function isTextInputWithoutCaret(element: EventTarget): element is HTMLInputElement {
  return (
    isInputElement(element) &&
    element.selectionStart == null &&
    (element.type === 'email' || element.type === 'number')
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
  const scrollsLeft = left !== scrollContainer.scrollLeft;
  const scrollsTop = top !== scrollContainer.scrollTop;

  // In WebKit, `scrollTo` cancels a pending scroll to a focused element, even when the browser clamps
  // or rounds the target back to the current position. The setters don't, but two of them in a row
  // cancel the first axis of a smooth scroll.
  if (scrollsLeft && scrollsTop) {
    scrollContainer.scrollTo({ left, top, behavior: 'auto' });
  } else if (scrollsLeft) {
    scrollContainer.scrollLeft = left;
  } else if (scrollsTop) {
    scrollContainer.scrollTop = top;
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

  if (enabled && clientSize < scrollContainer[`scroll${size}` as const]) {
    const offset = getLayoutOffset(element, scrollContainer)[isHorizontal ? 'left' : 'top'];
    const containerStyles = getComputedStyle(scrollContainer);
    const elementStyles = getComputedStyle(element);
    const paddingStart = parseFloat(containerStyles[`scrollPadding${start}` as const]) || 0;
    const paddingEnd = parseFloat(containerStyles[`scrollPadding${end}` as const]) || 0;
    const startEdge = offset - (parseFloat(elementStyles[`scrollMargin${start}` as const]) || 0);
    const endEdge =
      offset +
      element[`offset${size}` as const] +
      (parseFloat(elementStyles[`scrollMargin${end}` as const]) || 0);
    const overflowsStart = startEdge < scroll + paddingStart;

    if (endEdge > scroll + clientSize - paddingEnd && (preferEnd || !overflowsStart)) {
      return endEdge - clientSize + paddingEnd;
    }
    if (overflowsStart) {
      return startEdge - paddingStart;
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
