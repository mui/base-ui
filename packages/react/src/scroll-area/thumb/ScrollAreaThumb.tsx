'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useScrollAreaRootContext } from '../root/ScrollAreaRootContext';
import { useScrollAreaScrollbarContext } from '../scrollbar/ScrollAreaScrollbarContext';
import { useRenderElement } from '../../internals/useRenderElement';

/**
 * The draggable part of the scrollbar that indicates the current scroll position.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Scroll Area](https://base-ui.com/react/components/scroll-area)
 */
export const ScrollAreaThumb = React.forwardRef(function ScrollAreaThumb(
  componentProps: ScrollAreaThumb.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, ...elementProps } = componentProps;

  const { thumbYRef, thumbXRef, handlePointerUp, scrollingX, scrollingY, hasMeasuredScrollbar } =
    useScrollAreaRootContext();

  const orientation = useScrollAreaScrollbarContext();
  const vertical = orientation === 'vertical';

  const state: ScrollAreaThumbState = {
    scrolling: vertical ? scrollingY : scrollingX,
    orientation,
  };

  const element = useRenderElement('div', componentProps, {
    ref: [forwardedRef, vertical ? thumbYRef : thumbXRef],
    state,
    props: [
      {
        // The thumb holds pointer capture, so the release lands here. Handling it on the thumb as
        // well as the scrollbar ends the drag even when a consumer stops it from bubbling.
        onPointerUp: handlePointerUp,
        onPointerCancel: handlePointerUp,
        style: {
          visibility: hasMeasuredScrollbar ? undefined : 'hidden',
          ...(vertical
            ? { height: 'var(--scroll-area-thumb-height)' }
            : { width: 'var(--scroll-area-thumb-width)' }),
        },
      },
      elementProps,
    ],
  });

  return element;
});

export interface ScrollAreaThumbState {
  /**
   * Whether the scroll area is scrolling along this scrollbar's axis.
   */
  scrolling: boolean;
  /**
   * The component orientation.
   */
  orientation: 'horizontal' | 'vertical';
}

export interface ScrollAreaThumbProps extends BaseUIComponentProps<'div', ScrollAreaThumbState> {}

export namespace ScrollAreaThumb {
  export type State = ScrollAreaThumbState;
  export type Props = ScrollAreaThumbProps;
}
