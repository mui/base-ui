import {
  getComputedStyle,
  getParentNode,
  isElement,
  isHTMLElement,
  isLastTraversableNode,
} from '@floating-ui/utils/dom';

export type ScrollAxis = 'horizontal' | 'vertical';

function allowsScrolling(overflow: string) {
  return overflow === 'auto' || overflow === 'scroll';
}

export function isScrollableY(element: HTMLElement): boolean {
  return (
    allowsScrolling(getComputedStyle(element).overflowY) &&
    element.scrollHeight > element.clientHeight
  );
}

export function findScrollableAncestor(
  target: EventTarget | null,
  root: HTMLElement,
  mode: ScrollAxis | 'keyboard',
): HTMLElement | null {
  const keyboard = mode === 'keyboard';
  let fallback: HTMLElement | null = null;

  function canScroll(element: HTMLElement) {
    const style = getComputedStyle(element);
    if (mode === 'horizontal') {
      return allowsScrolling(style.overflowX) && element.scrollWidth > element.clientWidth;
    }
    if (!allowsScrolling(style.overflowY)) {
      return false;
    }
    const height = element.clientHeight;
    // Slack for a virtual keyboard can make this container scrollable. Keep
    // looking for an actual scroller first, including the drawer root.
    if (keyboard && height > 0) {
      fallback ??= element;
    }
    return element.scrollHeight > height;
  }

  // `getParentNode` crosses shadow boundaries (and slots), so a target inside a shadow root
  // still walks up to scrollable ancestors in the light DOM. Non-HTML targets (SVG, MathML)
  // can't scroll, but their HTML ancestors can.
  let node: EventTarget | null = target;
  while (isElement(node) && node !== root && !isLastTraversableNode(node)) {
    if (isHTMLElement(node) && canScroll(node)) {
      return node;
    }
    node = getParentNode(node);
  }
  return keyboard && canScroll(root) ? root : fallback;
}
