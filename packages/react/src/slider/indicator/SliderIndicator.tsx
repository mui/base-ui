'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { valueToPercent } from '../../utils/valueToPercent';
import { useRenderElement } from '../../internals/useRenderElement';
import { useSliderRootContext, useSliderVisibility } from '../root/SliderRootContext';
import { sliderStateAttributesMapping } from '../root/stateAttributesMapping';
import type { SliderRootState } from '../root/SliderRoot';

function getIndicatorStyles(
  vertical: boolean,
  last: number,
  inset: boolean,
  start: number,
  end: number,
  visibility: React.CSSProperties['visibility'],
): React.CSSProperties {
  const range = last > 0;
  let startValue = `${start}%`;
  let sizeValue = `${end - start}%`;

  if (inset) {
    // The center of an edge-aligned thumb sits `0.5 - value` thumb sizes past its value percent.
    const startOffset = `${0.5 - start / 100} * var(--base-ui-slider-thumb-size-0, 0px)`;
    startValue = `calc(${startValue} + ${startOffset})`;
    sizeValue = `calc(${sizeValue} + ${0.5 - end / 100} * var(--base-ui-slider-thumb-size-${last}, 0px) - ${startOffset})`;
  }

  return {
    visibility,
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
  const context = useSliderRootContext();
  const { inset, renderBeforeHydration, state } = context;
  const { max, min, orientation, values } = state;

  const start = valueToPercent(values[0], min, max);
  const end = valueToPercent(values[values.length - 1], min, max);
  const visibility = useSliderVisibility(context, end - start);
  const style = getIndicatorStyles(
    orientation === 'vertical',
    values.length - 1,
    inset,
    start,
    end,
    visibility,
  );

  return useRenderElement('div', componentProps, {
    state,
    ref: forwardedRef,
    props: [
      {
        // Keep the former prehydration marker for existing CSS selectors.
        ['data-base-ui-slider-indicator' as string]: renderBeforeHydration ? '' : undefined,
        style,
      },
      componentProps,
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
