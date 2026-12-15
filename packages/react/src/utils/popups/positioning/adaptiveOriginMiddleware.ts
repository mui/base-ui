import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { getSide } from '@floating-ui/utils';
import type { Middleware } from '@floating-ui/react-dom';
import { DEFAULT_SIDES } from './adaptiveOriginConstants';

export const adaptiveOrigin: Middleware = {
  name: 'adaptiveOrigin',
  async fn(state) {
    const {
      x: unroundedX,
      y: unroundedY,
      rects: { floating: floatRect },
      elements: { floating },
      platform,
      strategy,
      placement,
    } = state;

    const win = ownerWindow(floating);
    // These coordinates bypass `floatingStyles`, so round them to device pixels the same way.
    const dpr = win.devicePixelRatio || 1;
    const rawX = Math.round(unroundedX * dpr) / dpr;
    const rawY = Math.round(unroundedY * dpr) / dpr;
    const styles = win.getComputedStyle(floating);
    const hasTransition = styles.transitionDuration !== '0s' && styles.transitionDuration !== '';

    if (!hasTransition) {
      return {
        x: rawX,
        y: rawY,
        data: DEFAULT_SIDES,
      };
    }

    const offsetParent = await platform.getOffsetParent?.(floating);

    let offsetDimensions = { width: 0, height: 0 };

    // For fixed strategy, prefer visualViewport if available
    if (strategy === 'fixed' && win?.visualViewport) {
      offsetDimensions = {
        width: win.visualViewport.width,
        height: win.visualViewport.height,
      };
    } else if (offsetParent === win) {
      const { clientWidth, clientHeight } = ownerDocument(floating).documentElement;
      const visualViewport = win.visualViewport;
      // `client*` is rounded, which moves the converted edge off the device pixel when the
      // viewport is fractional (display scaling, browser zoom). The visual viewport keeps the
      // fraction but shrinks under pinch zoom or a virtual keyboard, so only trust it when close.
      offsetDimensions = {
        width:
          visualViewport && Math.abs(visualViewport.width - clientWidth) < 1
            ? visualViewport.width
            : clientWidth,
        height:
          visualViewport && Math.abs(visualViewport.height - clientHeight) < 1
            ? visualViewport.height
            : clientHeight,
      };
    } else if (await platform.isElement?.(offsetParent)) {
      offsetDimensions = await platform.getDimensions(offsetParent);
    }

    const currentSide = getSide(placement);
    let x = rawX;
    let y = rawY;

    if (currentSide === 'left') {
      x = offsetDimensions.width - (rawX + floatRect.width);
    }
    if (currentSide === 'top') {
      y = offsetDimensions.height - (rawY + floatRect.height);
    }

    const sideX = currentSide === 'left' ? 'right' : DEFAULT_SIDES.sideX;
    const sideY = currentSide === 'top' ? 'bottom' : DEFAULT_SIDES.sideY;
    return {
      x,
      y,
      data: {
        sideX,
        sideY,
      },
    };
  },
};
