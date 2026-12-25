'use client';
import * as React from 'react';
import { ownerWindow } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps } from '../../internals/types';
import { valueToPercent } from '../../utils/valueToPercent';
import { useRenderElement } from '../../internals/useRenderElement';
import { useSliderRootContext } from '../root/SliderRootContext';
import { sliderStateAttributesMapping } from '../root/stateAttributesMapping';
import type { SliderRootState } from '../root/SliderRoot';

// Each thumb's width and height are both written, so the observer doesn't depend on orientation.
const START_THUMB = '--start-thumb';
const END_THUMB = '--end-thumb';

// How far an inset thumb's center sits from its value's position on the track: half the thumb
// after it at `min`, half the thumb before it at `max`.
function getInsetOffset(thumbSize: string, percent: number) {
  return `var(${thumbSize}, 0px) * ${0.5 - percent / 100}`;
}

function getIndicatorStyles(
  vertical: boolean,
  range: boolean,
  inset: boolean,
  start: number,
  end: number,
): React.CSSProperties {
  let startValue = `${start}%`;
  let sizeValue = `${end - start}%`;

  if (inset) {
    const side = vertical ? 'height' : 'width';
    const startOffset = getInsetOffset(`${START_THUMB}-${side}`, start);
    startValue = `calc(${startValue} + ${startOffset})`;
    sizeValue = `calc(${sizeValue} + ${getInsetOffset(`${END_THUMB}-${side}`, end)} - ${startOffset})`;
  }

  return {
    // `min === max` has no valid position.
    visibility: Number.isFinite(start) ? undefined : 'hidden',
    position: vertical ? 'absolute' : 'relative',
    [vertical ? 'width' : 'height']: 'inherit',
    [vertical ? 'bottom' : 'insetInlineStart']: range ? startValue : 0,
    [vertical ? 'height' : 'width']: range ? sizeValue : startValue,
  };
}

/**
 * Visualizes the current value of the slider.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Slider](https://base-ui.com/react/components/slider)
 */
export const SliderIndicator = React.forwardRef(function SliderIndicator(
  componentProps: SliderIndicator.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style: styleProp, ...elementProps } = componentProps;

  const { inset, renderBeforeHydration, state, thumbMap } = useSliderRootContext();
  const { max, min, orientation, values } = state;

  const [indicator, setIndicator] = React.useState<HTMLElement | null>(null);

  const vertical = orientation === 'vertical';
  const range = values.length > 1;

  let startThumb: Element | undefined;
  let endThumb: Element | undefined;
  if (inset) {
    thumbMap.forEach((metadata, thumb) => {
      // An explicit `index` names the value, which can differ from the DOM position.
      const valueIndex = metadata.valueIndex ?? metadata.index;
      if (!range || valueIndex === 0) {
        startThumb = thumb;
      } else if (valueIndex === values.length - 1) {
        endThumb = thumb;
      }
    });
  }

  // Tracks the size of the thumbs the indicator ends under, which CSS can't read. This is the
  // only writer of the size properties after hydration. The observer reports the initial size and
  // later changes before paint, so they are written to the element rather than rendered. It only
  // subscribes to elements: no event reports a thumb's size.
  useIsoLayoutEffect(() => {
    if (!indicator || !startThumb) {
      return undefined;
    }

    const ResizeObserverCtor = ownerWindow(indicator).ResizeObserver;
    if (typeof ResizeObserverCtor !== 'function') {
      return undefined;
    }

    const resizeObserver = new ResizeObserverCtor((entries: readonly ResizeObserverEntry[]) => {
      entries.forEach(({ target, borderBoxSize: [size] }) => {
        const thumb = target === startThumb ? START_THUMB : END_THUMB;
        indicator.style.setProperty(`${thumb}-width`, `${size.inlineSize}px`);
        indicator.style.setProperty(`${thumb}-height`, `${size.blockSize}px`);
      });
    });

    resizeObserver.observe(startThumb);
    if (endThumb) {
      resizeObserver.observe(endThumb);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [indicator, startThumb, endThumb]);

  const style = getIndicatorStyles(
    vertical,
    range,
    inset,
    valueToPercent(values[0], min, max),
    valueToPercent(values[values.length - 1], min, max),
  );

  return useRenderElement('div', componentProps, {
    state,
    // Only inset indicators observe thumbs. Storing the element re-renders once on mount.
    ref: [forwardedRef, inset ? setIndicator : null],
    props: [
      {
        ['data-base-ui-slider-indicator' as string]: renderBeforeHydration ? '' : undefined,
        style,
        suppressHydrationWarning: renderBeforeHydration || undefined,
      },
      elementProps,
    ],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

export interface SliderIndicatorState extends SliderRootState {}

export interface SliderIndicatorProps extends BaseUIComponentProps<'div', SliderIndicatorState> {}

export namespace SliderIndicator {
  export type State = SliderIndicatorState;
  export type Props = SliderIndicatorProps;
}
