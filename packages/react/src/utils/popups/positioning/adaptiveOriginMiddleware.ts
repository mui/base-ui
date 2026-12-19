import { ownerWindow } from '@base-ui/utils/owner';
import { getSide } from '@floating-ui/utils';
import type { Middleware } from '@floating-ui/react-dom';

export const adaptiveOrigin: Middleware = {
  name: 'adaptiveOrigin',
  fn({ x, y, placement, rects, elements: { floating } }) {
    // These coordinates bypass `floatingStyles`, so round them to device pixels the same way.
    const dpr = ownerWindow(floating).devicePixelRatio || 1;
    const left = Math.round(x * dpr) / dpr;
    const top = Math.round(y * dpr) / dpr;

    // Pin the anchor-facing edge also without a transition, so a trigger switch keeps the same
    // inset property. Percentages resolve against the containing block, even under pinch zoom.
    const side = getSide(placement);
    let data;
    if (side === 'left') {
      data = { right: `calc(100% - ${left + rects.floating.width}px)`, top };
    } else if (side === 'top') {
      data = { left, bottom: `calc(100% - ${top + rects.floating.height}px)` };
    } else {
      data = { left, top };
    }

    return { x: left, y: top, data };
  },
};
