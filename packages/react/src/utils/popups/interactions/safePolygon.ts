import type { Timeout } from '@base-ui/utils/useTimeout';
import { contains, getTarget } from '@base-ui/utils/shadowDom';
import type { Placement } from '@floating-ui/utils';
import type { PopupElements } from '../types';
import type { PopupTreeRegistry } from '../tree/PopupTreeRegistry';

const CURSOR_SPEED_THRESHOLD_SQUARED = 0.1 * 0.1;
const POLYGON_BUFFER = 0.5;

export interface SafePolygonPositioning {
  placement: Placement | null;
  elements: Pick<PopupElements, 'domReference' | 'floating'>;
}

export interface SafePolygonContext extends SafePolygonPositioning {
  /**
   * Where the pointer left the reference element.
   */
  x: number;
  y: number;
  /**
   * Runs the grace period in which the pointer has to reach the floating element.
   */
  timeout: Timeout;
  onClose: () => void;
  nodeId: string | undefined;
  tree: PopupTreeRegistry | null;
}

function isBetween(value: number, a: number, b: number) {
  return (value - a) * (value - b) <= 0;
}

function hasIntersectingEdge(
  pointX: number,
  pointY: number,
  xi: number,
  yi: number,
  xj: number,
  yj: number,
) {
  return yi >= pointY !== yj >= pointY && pointX <= ((xj - xi) * (pointY - yi)) / (yj - yi) + xi;
}

/**
 * Returns a handler for the pointer's movement after it left the reference element. It generates a
 * safe polygon area that the user can traverse without closing the floating element.
 * @see https://floating-ui.com/docs/useHover#safepolygon
 */
export function safePolygon({
  x,
  y,
  placement,
  elements,
  timeout,
  onClose,
  nodeId,
  tree,
}: SafePolygonContext) {
  const side = placement?.split('-')[0];
  const isVertical = side === 'top' || side === 'bottom';
  const isBefore = side === 'top' || side === 'left';

  const leaveCross = isVertical ? x : y;
  const leaveMain = isVertical ? y : x;

  let hasLanded = false;

  // The first movement has nothing to compare with, and `NaN` never counts as slow.
  let lastX = NaN;
  let lastY = NaN;
  let lastCursorTime = 0;

  function isCursorMovingSlowly(nextX: number, nextY: number) {
    const currentTime = performance.now();
    const elapsedTime = currentTime - lastCursorTime;
    const deltaX = nextX - lastX;
    const deltaY = nextY - lastY;

    const isSlow =
      deltaX * deltaX + deltaY * deltaY <
      elapsedTime * elapsedTime * CURSOR_SPEED_THRESHOLD_SQUARED;

    lastX = nextX;
    lastY = nextY;
    lastCursorTime = currentTime;

    return isSlow;
  }

  function hasOpenChildNode() {
    return !!tree?.descendants(nodeId).length;
  }

  function closeIfNoOpenChild() {
    if (!hasOpenChildNode()) {
      onClose();
    }
  }

  // Swaps the axes for a floating element placed to the side, so that the sides that face each
  // other are always `top` and `bottom`.
  function getRect(element: Element) {
    const rect = element.getBoundingClientRect();

    return isVertical
      ? rect
      : {
          left: rect.top,
          right: rect.bottom,
          width: rect.height,
          top: rect.left,
          bottom: rect.right,
        };
  }

  return function onMouseMove(event: MouseEvent) {
    timeout.clear();

    const { domReference, floating } = elements;
    if (!domReference || !floating || !side) {
      return;
    }

    const { clientX, clientY } = event;
    const target = getTarget(event) as Element | null;
    const isLeave = event.type === 'mouseleave';
    const isOverReferenceEl = contains(domReference, target);

    if (isOverReferenceEl || contains(floating, target)) {
      hasLanded = !isLeave || !isOverReferenceEl;

      if (!isLeave) {
        return;
      }
    }

    if (
      // Prevent overlapping floating element from being stuck in an open-close
      // loop: https://github.com/floating-ui/floating-ui/issues/1910
      (isLeave && contains(floating, event.relatedTarget as Element | null)) ||
      // If any nested child is open, abort.
      hasOpenChildNode()
    ) {
      return;
    }

    const {
      left: refStart,
      right: refEnd,
      width: refSize,
      top: refMainStart,
      bottom: refMainEnd,
    } = getRect(domReference);

    const {
      left: start,
      right: end,
      width: size,
      top: mainStart,
      bottom: mainEnd,
    } = getRect(floating);

    const cross = isVertical ? clientX : clientY;
    const main = isVertical ? clientY : clientX;

    const isFloatingLarger = size > refSize;

    // If the pointer is leaving from the opposite side, the "buffer" logic
    // creates a point where the floating element remains open, but should be
    // ignored.
    // A constant of 1 handles floating point rounding errors.
    if (isBefore ? leaveMain >= refMainEnd - 1 : leaveMain <= refMainStart + 1) {
      closeIfNoOpenChild();
      return;
    }

    // Ignore when the cursor is within the rectangular trough between the
    // two elements. Since the triangle is created from the cursor point,
    // which can start beyond the ref element's edge, traversing back and
    // forth from the ref to the floating element can cause it to close. This
    // ensures it always remains open in that case.
    if (
      isBetween(
        main,
        (isBefore ? mainEnd : refMainEnd) - 1,
        (isBefore ? refMainStart : mainStart) + 1,
      ) &&
      (isFloatingLarger ? isBetween(cross, refStart, refEnd) : isBetween(cross, start, end))
    ) {
      return;
    }

    if (
      (hasLanded &&
        !(isBetween(cross, refStart, refEnd) && isBetween(main, refMainStart, refMainEnd))) ||
      (!isLeave && isCursorMovingSlowly(clientX, clientY))
    ) {
      closeIfNoOpenChild();
      return;
    }

    // The polygon runs from two points next to where the cursor left the reference element to
    // the edge of the floating element that faces it.
    const leftFromEnd = leaveCross > end - size / 2;
    const offset = isFloatingLarger ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;

    const pointOne = leaveCross + (isFloatingLarger || leftFromEnd ? offset : -offset);
    const pointTwo = leaveCross + (!isFloatingLarger && leftFromEnd ? offset : -offset);
    const pointMain = leaveMain + (isBefore ? POLYGON_BUFFER + 1 : -POLYGON_BUFFER);

    const nearEdge = isBefore ? mainEnd - POLYGON_BUFFER : mainStart + POLYGON_BUFFER;
    const farEdge = isBefore ? mainStart : mainEnd;

    const startEdge = leftFromEnd || isFloatingLarger ? nearEdge : farEdge;
    const endEdge = leftFromEnd && !isFloatingLarger ? farEdge : nearEdge;

    const crosses = (crossI: number, mainI: number, crossJ: number, mainJ: number) =>
      isVertical
        ? hasIntersectingEdge(cross, main, crossI, mainI, crossJ, mainJ)
        : hasIntersectingEdge(main, cross, mainI, crossI, mainJ, crossJ);

    // The point is inside when it crosses an odd number of edges.
    const isInside =
      (crosses(pointOne, pointMain, pointTwo, pointMain) !==
        crosses(pointTwo, pointMain, start, startEdge)) !==
      (crosses(start, startEdge, end, endEdge) !== crosses(end, endEdge, pointOne, pointMain));

    if (!isInside) {
      closeIfNoOpenChild();
    } else if (!hasLanded) {
      timeout.start(40, closeIfNoOpenChild);
    }
  };
}
