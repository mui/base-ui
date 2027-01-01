'use client';
import * as React from 'react';
import { autoUpdate } from '@floating-ui/react-dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { InternalBackdrop } from './InternalBackdrop';

/**
 * A backdrop with a hole that keeps an element, such as the popup's trigger, interactive.
 * @internal
 */
export const AnchoredBackdrop = React.forwardRef(function AnchoredBackdrop(
  props: AnchoredBackdropProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { cutout, ...otherProps } = props;

  const backdropRef = React.useRef<HTMLDivElement>(null);
  const ref = useMergedRefs(backdropRef, forwardedRef);

  // Scrolling moves the cutout without rendering.
  useIsoLayoutEffect(() => {
    if (!cutout) {
      return undefined;
    }
    const backdrop = backdropRef.current!;
    const stop = autoUpdate(cutout, backdrop, () => {
      const { left, top, right, bottom } = cutout.getBoundingClientRect();
      backdrop.style.clipPath = `polygon(0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,${left}px ${top}px,${left}px ${bottom}px,${right}px ${bottom}px,${right}px ${top}px,${left}px ${top}px)`;
    });
    return () => {
      stop();
      backdrop.style.clipPath = '';
    };
  }, [cutout]);

  return <InternalBackdrop ref={ref} {...otherProps} />;
});

interface AnchoredBackdropProps extends InternalBackdrop.Props {
  /**
   * The element to cut out of the backdrop.
   */
  cutout: Element | null | undefined;
}
