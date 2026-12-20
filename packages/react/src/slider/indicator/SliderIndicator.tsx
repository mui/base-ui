'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useIsHydrating } from '../../utils/useIsHydrating';
import { valueToPercent } from '../../utils/valueToPercent';
import { useRenderElement } from '../../internals/useRenderElement';
import { useSliderRootContext } from '../root/SliderRootContext';
import { sliderStateAttributesMapping } from '../root/stateAttributesMapping';
import type { SliderRootState } from '../root/SliderRoot';

function getIndicatorStyles(
  vertical: boolean,
  range: boolean,
  inset: boolean,
  start: number,
  end: number,
  hidden: boolean,
): React.CSSProperties {
  let startValue = `${start}%`;
  let sizeValue = `${end - start}%`;

  if (inset) {
    // The center of an edge-aligned thumb sits `0.5 - value` thumb sizes past its value percent.
    const startOffset = `${0.5 - start / 100} * var(--base-ui-slider-start-thumb-size, 0px)`;
    startValue = `calc(${startValue} + ${startOffset})`;
    sizeValue = `calc(${sizeValue} + ${0.5 - end / 100} * var(--base-ui-slider-end-thumb-size, 0px) - ${startOffset})`;
  }

  return {
    // `min === max` has no valid position.
    visibility: inset && (hidden || !Number.isFinite(end - start)) ? 'hidden' : undefined,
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

  const { inset, renderBeforeHydration, state } = useSliderRootContext();
  const { max, min, orientation, values } = state;

  const isHydrating = useIsHydrating();
  const style = getIndicatorStyles(
    orientation === 'vertical',
    values.length > 1,
    inset,
    valueToPercent(values[0], min, max),
    valueToPercent(values[values.length - 1], min, max),
    !renderBeforeHydration && isHydrating,
  );

  return useRenderElement('div', componentProps, {
    state,
    ref: forwardedRef,
    props: [{ style }, elementProps],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

export interface SliderIndicatorState extends SliderRootState {}

export interface SliderIndicatorProps extends BaseUIComponentProps<'div', SliderIndicatorState> {}

export namespace SliderIndicator {
  export type State = SliderIndicatorState;
  export type Props = SliderIndicatorProps;
}
