import { getComputedStyle, getParentNode, isElement } from '@floating-ui/utils/dom';

// Unlike transforms, CSS zoom changes the size of the viewport in an element's CSS pixels.
export function getCssZoom(element: HTMLElement) {
  const { currentCSSZoom } = element;
  if (currentCSSZoom) {
    return currentCSSZoom;
  }

  let zoom = 1;
  let node: Node = element;
  while (isElement(node)) {
    zoom *= parseFloat(getComputedStyle(node).zoom) || 1;
    const parent = getParentNode(node);
    if (parent === node) {
      break;
    }
    node = parent;
  }
  return zoom;
}
