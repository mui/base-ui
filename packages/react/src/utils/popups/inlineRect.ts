import type * as React from 'react';
import type { Middleware, VirtualElement } from '@floating-ui/dom';
import { isElement } from '@floating-ui/utils/dom';

// Floating UI ships an `inline()` middleware. This local version mirrors its line-rect
// selection while adding trigger identity checks, delayed-open hit-line reuse, and
// improved left/right edge grouping for Preview Card's reusable trigger model.

export interface InlineRectCoords {
  /** The x position in viewport coordinates. */
  x: number;
  /** The y position in viewport coordinates. */
  y: number;
  /** The line index under the pointer when coordinates were captured. */
  lineIndex?: number | undefined;
  /** The trigger element whose rects produced these coordinates. */
  element: Element;
}

interface LineRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface RectLike extends LineRect {
  height: number;
}

interface ClientRectsReference {
  getClientRects(): ArrayLike<RectLike>;
}

function createRect(left: number, top: number, right: number, bottom: number) {
  return {
    left,
    top,
    right,
    bottom,
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

function getLineRects(rects: ArrayLike<RectLike>) {
  const lines: LineRect[] = [];
  let previousRect: RectLike | undefined;

  for (const rect of Array.from(rects).sort((a, b) => a.top - b.top)) {
    if (!previousRect || rect.top - previousRect.top > previousRect.height / 2) {
      lines.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
    } else {
      const line = lines[lines.length - 1];
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.bottom = Math.max(line.bottom, rect.bottom);
    }

    previousRect = rect;
  }

  return lines;
}

function findLineIndex(lines: LineRect[], x: number, y: number) {
  return lines.findIndex(
    (lineRect) =>
      x > lineRect.left - 2 &&
      x < lineRect.right + 2 &&
      y > lineRect.top - 2 &&
      y < lineRect.bottom + 2,
  );
}

function getInlineReferenceRect(
  reference: ClientRectsReference,
  placement: string,
  coords: InlineRectCoords | undefined,
) {
  const lines = getLineRects(reference.getClientRects());

  if (lines.length < 2) {
    return null;
  }

  const line =
    coords && (lines[coords.lineIndex ?? -1] || lines[findLineIndex(lines, coords.x, coords.y)]);

  if (line) {
    return createRect(line.left, line.top, line.right, line.bottom);
  }

  const firstRect = lines[0];
  const lastRect = lines[lines.length - 1];

  if (coords && lines.length === 2 && firstRect.left > lastRect.right) {
    return createRect(
      lastRect.left,
      firstRect.top,
      firstRect.right,
      Math.max(firstRect.bottom, lastRect.bottom),
    );
  }

  const side = placement[0];

  if (side === 't' || side === 'b') {
    const targetRect = side === 't' ? firstRect : lastRect;

    return createRect(targetRect.left, firstRect.top, targetRect.right, lastRect.bottom);
  }

  const isLeft = side === 'l';
  let left = firstRect.left;
  let right = firstRect.right;
  let edge = isLeft ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  let targetFirstRect = firstRect;
  let targetLastRect = firstRect;

  for (const rect of lines) {
    left = Math.min(left, rect.left);
    right = Math.max(right, rect.right);
    const nextEdge = isLeft ? rect.left : rect.right;

    if ((isLeft && nextEdge < edge) || (!isLeft && nextEdge > edge)) {
      edge = nextEdge;
      targetFirstRect = rect;
      targetLastRect = rect;
    } else if (nextEdge === edge) {
      targetLastRect = rect;
    }
  }

  return createRect(left, targetFirstRect.top, right, targetLastRect.bottom);
}

function getContextElement(reference: Element | VirtualElement): Element | undefined {
  if ('contextElement' in reference && reference.contextElement) {
    return reference.contextElement;
  }

  return isElement(reference) ? reference : undefined;
}

export function getInlineRectTriggerProps(
  coordsRef: React.RefObject<InlineRectCoords | undefined>,
  isOpen: boolean,
): Pick<React.HTMLAttributes<Element>, 'onFocus' | 'onMouseEnter' | 'onMouseMove'> {
  function updateCoordsIfClosed(event: React.MouseEvent<Element>) {
    if (!isOpen) {
      updateInlineRectCoords(coordsRef, event.currentTarget, event.clientX, event.clientY);
    }
  }

  return {
    onFocus() {
      // Closing with a press focuses the trigger while the card is still there.
      if (!isOpen) {
        coordsRef.current = undefined;
      }
    },
    onMouseEnter: updateCoordsIfClosed,
    onMouseMove: updateCoordsIfClosed,
  };
}

export function updateInlineRectCoords(
  coordsRef: React.RefObject<InlineRectCoords | undefined>,
  element: Element,
  clientX: number,
  clientY: number,
) {
  const lines = getLineRects(element.getClientRects());
  const lineIndex = findLineIndex(lines, clientX, clientY);

  coordsRef.current =
    lines.length < 2
      ? undefined
      : {
          x: clientX,
          y: clientY,
          lineIndex: lineIndex === -1 ? undefined : lineIndex,
          element,
        };
}

export function createInlineMiddleware(
  coordsRef: React.RefObject<InlineRectCoords | undefined>,
): Middleware {
  return {
    name: 'inline',
    async fn(state) {
      const reference = state.elements.reference;

      if (
        typeof (reference as Partial<ClientRectsReference> | null)?.getClientRects !== 'function'
      ) {
        return {};
      }

      const contextElement = getContextElement(reference);
      const coords = coordsRef.current;
      const currentCoords =
        coords?.element === reference || coords?.element === contextElement ? coords : undefined;
      const rect = getInlineReferenceRect(
        reference as ClientRectsReference,
        state.placement,
        currentCoords,
      );

      if (!rect || typeof state.platform.getElementRects !== 'function') {
        return {};
      }

      const resetRects = await state.platform.getElementRects({
        reference: {
          contextElement,
          getBoundingClientRect() {
            return rect;
          },
        },
        floating: state.elements.floating,
        strategy: state.strategy,
      });

      if (
        state.rects.reference.x === resetRects.reference.x &&
        state.rects.reference.y === resetRects.reference.y &&
        state.rects.reference.width === resetRects.reference.width &&
        state.rects.reference.height === resetRects.reference.height
      ) {
        return {};
      }

      return {
        reset: {
          rects: resetRects,
        },
      };
    },
  };
}
