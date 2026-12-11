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

  scrollContainer.scrollTo({
    // LTR aligns the right edges first, RTL the left ones.
    left: getScrollTarget(
      scrollContainer,
      element,
      true,
      orientation !== 'vertical',
      direction === 'ltr',
    ),
    top: getScrollTarget(scrollContainer, element, false, orientation !== 'horizontal', false),
    behavior: 'auto',
  });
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
    const offset = getOffset(scrollContainer, element, isHorizontal ? 'left' : 'top');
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

function getOffset(ancestor: HTMLElement, element: HTMLElement, side: 'left' | 'top') {
  // `offsetLeft`/`offsetTop` are relative to the nearest positioned ancestor (`offsetParent`),
  // so summing them up the chain only stops at the scroll container when the container is
  // positioned. A static container is never an `offsetParent`, and the sum runs past it and
  // includes the container's own distance from the page, which scrolls the list to the end on
  // mount. Measure both nodes from the same origin instead, the way `TabsIndicator`'s
  // `getLayoutOffset` does, and subtract the container's border width to land on its padding
  // box, which is what `offsetLeft`/`offsetTop` are relative to when it is positioned.
  const propName = side === 'left' ? 'offsetLeft' : 'offsetTop';
  const scrollProp = side === 'left' ? 'scrollLeft' : 'scrollTop';
  const clientProp = side === 'left' ? 'clientLeft' : 'clientTop';

  let result =
    getCumulativeOffset(element, propName) -
    getCumulativeOffset(ancestor, propName) -
    ancestor[clientProp];

  // Scrolling a container between the element and the scroll container moves the element on
  // screen while its layout slot stays put, so subtract that scroll to keep the offset
  // comparable with the scroll container's scroll position. The scroll container's own scroll
  // is excluded: the element scrolls along with it.
  let node: Node | null = getParentNode(element);
  while (isHTMLElement(node) && node !== ancestor && !isLastTraversableNode(node)) {
    result -= node[scrollProp];
    node = getParentNode(node);
  }

  return result;
}

function getCumulativeOffset(element: HTMLElement, propName: 'offsetLeft' | 'offsetTop') {
  const clientProp = propName === 'offsetLeft' ? 'clientLeft' : 'clientTop';

  let result = 0;
  let currentElement: HTMLElement | null = element;

  while (currentElement != null) {
    result += currentElement[propName];

    const offsetParent = currentElement.offsetParent as HTMLElement | null;
    if (offsetParent != null) {
      result += offsetParent[clientProp];
    }

    currentElement = offsetParent;
  }

  return result;
}
