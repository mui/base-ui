import type { Timeout } from '@base-ui/utils/useTimeout';
import { contains, getTarget } from '@base-ui/utils/shadowDom';

const CURSOR_SPEED_THRESHOLD = 0.1;
const POLYGON_BUFFER = 2;
const INTENT_TIMEOUT = 40;

/**
 * Returns a `mousemove` handler that calls `onClose` once the pointer, which left `reference` at
 * `(x, y)`, stops heading for `floating`.
 *
 * It works along the axis from the reference to the floating element ("main"), flipped so that the
 * floating element always comes after the reference.
 */
export function safePolygon(
  reference: Element,
  floating: Element,
  x: number,
  y: number,
  timeout: Timeout,
  hasOpenChild: () => boolean,
  onClose: () => void,
) {
  let landed = false;
  let lastX = 0;
  let lastY = 0;
  let lastTime = 0;

  function close() {
    if (!hasOpenChild()) {
      onClose();
    }
  }

  return (event: MouseEvent) => {
    timeout.clear();

    const { clientX, clientY } = event;
    const target = getTarget(event) as Element | null;
    const isLeave = event.type === 'mouseleave';
    const isOverFloating = contains(floating, target);

    if (isOverFloating || contains(reference, target)) {
      landed = isOverFloating || !isLeave;
      if (!isLeave) {
        return;
      }
    }

    if (
      // An overlapping floating element would otherwise open and close in a loop.
      // https://github.com/floating-ui/floating-ui/issues/1910
      (isLeave && contains(floating, event.relatedTarget as Element | null)) ||
      hasOpenChild()
    ) {
      return;
    }

    const refRect = reference.getBoundingClientRect();
    const rect = floating.getBoundingClientRect();
    // The floating element is on the side with the widest gap.
    const gaps = [
      rect.left - refRect.right,
      refRect.left - rect.right,
      rect.top - refRect.bottom,
      refRect.top - rect.bottom,
    ];
    const side = gaps.indexOf(Math.max(...gaps));
    const isVertical = side > 1;
    const sign = side % 2 ? -1 : 1;

    const toMain = (pointX: number, pointY: number) => sign * (isVertical ? pointY : pointX);
    const toCross = (pointX: number, pointY: number) => (isVertical ? pointX : pointY);
    // Corners sorted along the main axis: `[near, far]`.
    const toMainEdges = (box: DOMRect) =>
      [toMain(box.left, box.top), toMain(box.right, box.bottom)].sort((a, b) => a - b);

    const [refStart, refEnd] = toMainEdges(refRect);
    const [near, far] = toMainEdges(rect);
    const leaveMain = toMain(x, y);
    const leaveCross = toCross(x, y);
    const main = toMain(clientX, clientY);
    const cross = toCross(clientX, clientY);
    const start = toCross(rect.left, rect.top);
    const end = toCross(rect.right, rect.bottom);
    const refCrossStart = toCross(refRect.left, refRect.top);
    const refCrossEnd = toCross(refRect.right, refRect.bottom);
    const isFloatingLarger = end - start > refCrossEnd - refCrossStart;

    // Leaving from the opposite side. The constant handles rounding errors.
    if (leaveMain <= refStart + 1) {
      close();
      return;
    }

    // The gap between the two elements stays safe, so the pointer can go back and forth.
    if (
      (main - refEnd + 1) * (main - near - 1) <= 0 &&
      cross >= (isFloatingLarger ? refCrossStart : start) &&
      cross <= (isFloatingLarger ? refCrossEnd : end)
    ) {
      return;
    }

    let isSlow = false;
    if (!isLeave) {
      const now = performance.now();
      const elapsed = now - lastTime;
      isSlow =
        lastTime > 0 &&
        Math.hypot(clientX - lastX, clientY - lastY) < elapsed * CURSOR_SPEED_THRESHOLD;
      lastX = clientX;
      lastY = clientY;
      lastTime = now;
    }

    // The edge of the area between the leave point and one corner of the floating element, at the
    // pointer's position on the main axis. When the pointer left beyond that corner, the area
    // extends to the far one, so the pointer can enter from the side.
    const getEdge = (corner: number, isBeyond: boolean) =>
      leaveCross +
      (corner - leaveCross) *
        Math.max(
          0,
          Math.min(1, (main - leaveMain) / Math.max(1, (isBeyond ? far : near) - leaveMain)),
        );

    if (
      landed ||
      isSlow ||
      // Leaving far beyond the side of a larger floating element isn't heading for it.
      (isFloatingLarger &&
        Math.max(start - leaveCross, leaveCross - end) > Math.max(1, near - leaveMain) / 2) ||
      main < leaveMain - POLYGON_BUFFER ||
      main > far ||
      cross < getEdge(start, leaveCross < start) - POLYGON_BUFFER ||
      cross > getEdge(end, leaveCross > end) + POLYGON_BUFFER
    ) {
      close();
    } else {
      timeout.start(INTENT_TIMEOUT, close);
    }
  };
}
