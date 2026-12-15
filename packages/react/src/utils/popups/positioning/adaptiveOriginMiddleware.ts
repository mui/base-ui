import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { getSide } from '@floating-ui/utils';
import type { Middleware } from '@floating-ui/react-dom';
import { DEFAULT_SIDES } from './adaptiveOriginConstants';

export const adaptiveOrigin: Middleware = {
  name: 'adaptiveOrigin',
  async fn(state) {
    const {
      rects: { floating: floatRect },
      elements: { floating },
      platform,
      strategy,
      placement,
    } = state;

    const win = ownerWindow(floating);
    // These coordinates bypass `floatingStyles`, so round them to device pixels the same way.
    const dpr = win.devicePixelRatio || 1;
    const x = Math.round(state.x * dpr) / dpr;
    const y = Math.round(state.y * dpr) / dpr;

    const side = getSide(placement);
    const isLeft = side === 'left';
    const isTop = side === 'top';
    const duration = (isLeft || isTop) && win.getComputedStyle(floating).transitionDuration;

    if (!duration || duration === '0s') {
      return { x, y, data: DEFAULT_SIDES };
    }

    const dimension = isLeft ? 'width' : 'height';
    const visualViewport = win.visualViewport;
    let size = 0;

    if (strategy === 'fixed' && visualViewport) {
      size = visualViewport[dimension];
    } else {
      const offsetParent = await platform.getOffsetParent?.(floating);
      if (offsetParent === win) {
        const root = ownerDocument(floating).documentElement;
        const layoutSize = isLeft ? root.clientWidth : root.clientHeight;
        const visualSize = visualViewport?.[dimension];
        // The visual viewport preserves fractional sizes but can shrink under pinch zoom
        // or a virtual keyboard. Only use it when the difference is due to rounding.
        size =
          visualSize != null && Math.abs(visualSize - layoutSize) < 1 ? visualSize : layoutSize;
      } else if (await platform.isElement?.(offsetParent)) {
        size = (await platform.getDimensions(offsetParent))[dimension];
      }
    }

    return {
      x: isLeft ? size - (x + floatRect.width) : x,
      y: isTop ? size - (y + floatRect.height) : y,
      data: {
        sideX: isLeft ? 'right' : DEFAULT_SIDES.sideX,
        sideY: isTop ? 'bottom' : DEFAULT_SIDES.sideY,
      },
    };
  },
};
