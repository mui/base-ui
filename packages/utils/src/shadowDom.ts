import { isElement, isShadowRoot } from '@floating-ui/utils/dom';
import { ownerDocument } from './owner';

/**
 * Finds the focused element through open shadow roots. Pass an element to start in its
 * own root, which can be a closed shadow root that the document can't enter.
 */
export function activeElement(node: Document | Element) {
  let root: Document | ShadowRoot;
  if (isElement(node)) {
    const rootNode = node.getRootNode();
    root = isShadowRoot(rootNode) ? rootNode : ownerDocument(node);
  } else {
    root = node;
  }

  /* eslint-disable @typescript-eslint/no-deprecated -- Read native `.activeElement` at each level to walk into nested shadow roots. */
  let element = root.activeElement;
  while (element?.shadowRoot?.activeElement != null) {
    element = element.shadowRoot.activeElement;
  }
  /* eslint-enable @typescript-eslint/no-deprecated */

  return element;
}

export function contains(parent?: Node | null, child?: Node | null) {
  if (!parent || !child) {
    return false;
  }

  const rootNode = child.getRootNode?.();

  // eslint-disable-next-line @typescript-eslint/no-deprecated -- Try the faster native `contains()` before traversing shadow boundaries.
  if (parent.contains(child)) {
    return true;
  }

  // Then fall back to traversing out of shadow roots when needed.
  if (rootNode && isShadowRoot(rootNode)) {
    let next: Node | null = child;
    while (next) {
      if (parent === next) {
        return true;
      }
      next = next.parentNode ?? (isShadowRoot(next) ? next.host : null);
    }
  }

  return false;
}

/**
 * Finds the closest matching element in the composed tree, crossing slots and shadow roots.
 * `:scope` is not supported.
 */
export function closest<K extends keyof HTMLElementTagNameMap>(
  node: Node | null | undefined,
  selector: K,
): HTMLElementTagNameMap[K] | null;
export function closest<K extends keyof SVGElementTagNameMap>(
  node: Node | null | undefined,
  selector: K,
): SVGElementTagNameMap[K] | null;
export function closest<E extends Element = Element>(
  node: Node | null | undefined,
  selector: string,
): E | null;
export function closest(node: Node | null | undefined, selector: string): Element | null {
  let current = node;

  while (current) {
    if (isElement(current) && current.matches(selector)) {
      return current;
    }

    current =
      (current as Element).assignedSlot ??
      current.parentNode ??
      (isShadowRoot(current) ? current.host : null);
  }

  return null;
}

export function getTarget(event: Event) {
  if ('composedPath' in event) {
    // The composed path is empty once the event is no longer being dispatched,
    // so fall back to `target` for handlers running after dispatch completes.
    // eslint-disable-next-line mui/no-event-target -- The target helper needs the native fallback when the composed path is unavailable.
    return event.composedPath()[0] ?? event.target;
  }

  // TS assumes `composedPath()` always exists, but older browsers without
  // shadow DOM support still fall back to `target`.
  // eslint-disable-next-line mui/no-event-target -- The target helper needs the native fallback when the composed path is unavailable.
  return (event as Event).target;
}
