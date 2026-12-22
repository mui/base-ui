import { isShadowRoot } from '@floating-ui/utils/dom';

interface ChildPathStep {
  index: number;
  shadow: boolean;
}

type ChildPath = ChildPathStep[];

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
      path.unshift({ index: Array.prototype.indexOf.call(root.children, node), shadow: true });
      node = root.host;
    } else {
      return null;
    }
  }
  return path;
}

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
