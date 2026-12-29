import { getComputedStyle, getParentNode, isElement } from '@floating-ui/utils/dom';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import type { ReferenceType } from '../../utils/popups/positioning/types';
import { getMaxScrollOffset } from '../../utils/scrollEdges';

export function clearStyles(
  element: HTMLElement | null,
  originalStyles: React.CSSProperties | null,
) {
  if (element) {
    Object.assign(element.style, originalStyles);
  }
}

export function getMaxScrollTop(scroller: HTMLElement) {
  return getMaxScrollOffset(scroller.scrollHeight, scroller.clientHeight);
}

function getCssZoom(element: Element) {
  // Transforms affect element rects but leave the layout viewport unchanged. In browsers
  // without currentCSSZoom, accumulate only the CSS zoom factors along the element's ancestry.
  let zoom = element.currentCSSZoom;
  if (!zoom) {
    zoom = 1;
    let node: Node = element;
    while (isElement(node)) {
      zoom *= parseFloat(getComputedStyle(node).zoom) || 1;
      const parent = getParentNode(node);
      if (parent === node) {
        break;
      }
      node = parent;
    }
  }

  return zoom;
}

export function getViewportSize(positioner: HTMLElement, zoom = getCssZoom(positioner)) {
  const { documentElement } = ownerDocument(positioner);
  return {
    width: documentElement.clientWidth / zoom,
    height: documentElement.clientHeight / zoom,
  };
}

// Older WebKit reports unzoomed client rects. Adjust the viewport for each positioning
// pass so Floating UI can still intersect it with the current clipping ancestors.
export function getFallbackViewport(positioner: HTMLElement, reference: ReferenceType) {
  if (
    !platform.engine.webkit ||
    positioner.currentCSSZoom ||
    (ownerWindow(positioner).visualViewport?.scale ?? 1) !== 1 ||
    !isElement(reference)
  ) {
    return undefined;
  }

  const zoom = getCssZoom(positioner);
  if (zoom <= 1 || getCssZoom(reference) !== zoom) {
    return undefined;
  }

  return { x: 0, y: 0, ...getViewportSize(positioner, zoom) };
}

export const LIST_FUNCTIONAL_STYLES = {
  position: 'relative',
  maxHeight: '100%',
  overflowX: 'hidden',
  overflowY: 'auto',
} as const;
