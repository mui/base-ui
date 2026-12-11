import { isShadowRoot } from '@floating-ui/utils/dom';

/**
 * A step down from an element: to one of its children, or to one of the children of
 * its shadow root.
 */
interface ChildPathStep {
  index: number;
  shadow: boolean;
}

/** The steps from an element down to one inside it. */
export type ChildPath = ChildPathStep[];

/**
 * The steps leading from `ancestor` down to `element`, through open shadow roots.
 * `null` when `element` isn't inside `ancestor`.
 */
export function getChildPath(ancestor: Element, element: Element): ChildPath | null {
  const path: ChildPath = [];
  let node: Element = element;
  while (node !== ancestor) {
    const parent = node.parentElement;
    const root = node.getRootNode();
    if (parent != null) {
      path.unshift({ index: Array.prototype.indexOf.call(parent.children, node), shadow: false });
      node = parent;
    } else if (isShadowRoot(root)) {
      // At the top of a shadow tree: step out to its host.
      path.unshift({ index: Array.prototype.indexOf.call(root.children, node), shadow: true });
      node = root.host;
    } else {
      return null;
    }
  }
  return path;
}

/** The element at the end of `path` from `root`, such as in the same row rendered again. */
export function followChildPath(root: Element, path: ChildPath | null): Element | null {
  if (path == null) {
    return null;
  }
  let node: Element | null = root;
  for (const step of path) {
    const parent: ParentNode | null | undefined = step.shadow ? node?.shadowRoot : node;
    node = parent?.children[step.index] ?? null;
  }
  return node;
}
