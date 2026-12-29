import { platform as floatingPlatform } from '@floating-ui/dom';
import type { Platform, Rect } from '@floating-ui/dom';
import { getComputedStyle, getParentNode, isElement } from '@floating-ui/utils/dom';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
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

export function getPositionerScale(positioner: HTMLElement) {
  // The platform API is async-capable, but the DOM platform returns a plain scale object.
  return floatingPlatform.getScale(positioner) as { x: number; y: number };
}

function scaleRect(rect: Rect, scale: number) {
  return {
    x: rect.x * scale,
    y: rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}

export function getFallbackPlatform(
  positioner: HTMLElement,
  reference: ReferenceType,
): Platform | undefined {
  if ((ownerWindow(positioner).visualViewport?.scale ?? 1) !== 1 || !isElement(reference)) {
    return undefined;
  }

  const zoom = getCssZoom(positioner);
  if (zoom <= 1 || getCssZoom(reference) !== zoom) {
    return undefined;
  }

  // Older WebKit leaves client rects unzoomed. Intersect the unzoomed viewport with
  // the current clipping ancestors on each positioning pass.
  const scale = getPositionerScale(positioner).x;
  if (Math.abs(scale - 1) < Math.abs(scale - zoom)) {
    const viewport = { x: 0, y: 0, ...getViewportSize(positioner, zoom) };
    return {
      ...floatingPlatform,
      getClippingRect(args) {
        return floatingPlatform.getClippingRect.call(
          this,
          args.element === positioner ? { ...args, rootBoundary: viewport } : args,
        );
      },
    };
  }

  // WebKitGTK scales client rects without exposing currentCSSZoom. Floating UI
  // already accounts for scale when the offset parent is an element.
  if (isElement(floatingPlatform.getOffsetParent(positioner))) {
    return undefined;
  }

  return {
    ...floatingPlatform,
    async getElementRects(args) {
      const rects = await floatingPlatform.getElementRects(args);
      return { ...rects, reference: scaleRect(rects.reference, 1 / zoom) };
    },
    convertOffsetParentRelativeRectToViewportRelativeRect(args) {
      return floatingPlatform.convertOffsetParentRelativeRectToViewportRelativeRect({
        ...args,
        rect: scaleRect(args.rect, zoom),
      });
    },
  };
}

export const LIST_FUNCTIONAL_STYLES = {
  position: 'relative',
  maxHeight: '100%',
  overflowX: 'hidden',
  overflowY: 'auto',
} as const;
