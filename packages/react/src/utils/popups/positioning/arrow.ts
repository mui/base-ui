import type * as React from 'react';
import type { Middleware } from '@floating-ui/react-dom';
import { clamp, getAlignment, getAlignmentAxis, getAxisLength } from '@floating-ui/utils';

/**
 * Based on Floating UI's arrow middleware. The floating element is always the
 * offset parent, and the padding is the same on both ends of the axis.
 * @see https://floating-ui.com/docs/arrow
 */
export const arrow = (arrowRef: React.RefObject<Element | null>, padding: number): Middleware => ({
  name: 'arrow',
  options: padding,
  async fn(state) {
    const { placement, rects, platform, elements, middlewareData } = state;
    const element = arrowRef.current;
    const axis = getAlignmentAxis(placement);
    const length = getAxisLength(axis);

    // Transform origin still needs the arrow position when no arrow is rendered.
    // A zero-sized arrow without padding cannot displace a narrow anchor.
    const dimensions = await (element && platform.getDimensions(element));
    const arrowSize = dimensions?.[length] ?? 0;
    const endDiff =
      rects.reference[length] + rects.reference[axis] - state[axis] - rects.floating[length];
    const startDiff = state[axis] - rects.reference[axis];
    const clientSize =
      elements.floating[axis === 'y' ? 'clientHeight' : 'clientWidth'] || rects.floating[length];
    const centerToReference = endDiff / 2 - startDiff / 2;

    // Limit the padding so the arrow can still be centered.
    const half = clientSize / 2 - arrowSize / 2;
    const min = Math.min(element ? padding : 0, half - 1);
    const center = half + centerToReference;
    const offset = clamp(min, center, clientSize - arrowSize - min);

    // On an aligned placement, shift the popup if the arrow would miss a
    // narrow anchor. Reset once so shift() can still constrain the popup.
    const shouldAddOffset =
      !middlewareData.arrow &&
      getAlignment(placement) != null &&
      center !== offset &&
      rects.reference[length] / 2 - min - arrowSize / 2 < 0;
    const alignmentOffset = shouldAddOffset ? center - offset : 0;

    return {
      [axis]: state[axis] + alignmentOffset,
      data: {
        [axis]: offset,
        centerOffset: center - offset - alignmentOffset,
        ...(shouldAddOffset && { alignmentOffset }),
      },
      reset: shouldAddOffset,
    };
  },
});
