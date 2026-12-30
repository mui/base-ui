import { ownerWindow } from '@base-ui/utils/owner';
import type { AdaptiveOrigin } from './types';

/**
 * Places the positioner with insets instead of a transform, from the edge that faces the anchor
 * while its size transitions, so that edge stays in place.
 */
export const adaptiveOrigin: AdaptiveOrigin = (positioner, side, left, top, { width, height }) => {
  const isEndAnchored =
    (side === 'left' || side === 'top') &&
    !/^(0s)?$/.test(ownerWindow(positioner).getComputedStyle(positioner).transitionDuration);

  if (!isEndAnchored) {
    return [left, top];
  }

  // Percentages resolve against the actual containing block, even when pinch zoom shrinks the
  // visual viewport.
  return side === 'left'
    ? [undefined, top, `calc(100% - ${left + width}px)`]
    : [left, undefined, undefined, `calc(100% - ${top + height}px)`];
};
