'use client';
import type * as React from 'react';
import type { ReactStore } from '@base-ui/utils/store';
import type { BaseUIComponentProps } from '../../internals/types';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import type { Align, Side } from '../../internals/useAnchorPositioning';
import { useRenderElement } from '../../internals/useRenderElement';
import { popupStateMapping } from './popupStateMapping';

type PopupArrowStore = Pick<ReactStore<any, any, any>, 'useState'>;

interface PopupArrowPositioner<PositionerSide> {
  side: PositionerSide;
  align: Align;
  arrowRef: React.Ref<Element>;
  arrowUncentered: boolean;
  arrowStyles: React.CSSProperties;
}

interface PopupArrowState<PositionerSide> {
  open: boolean;
  side: PositionerSide;
  align: Align;
  uncentered: boolean;
}

/**
 * Renders the `Arrow` part of an anchored popup component.
 *
 * @param extraState Component-specific state added to the shared arrow state.
 */
export function usePopupArrow<
  PositionerSide extends Side | 'none',
  ExtraState extends Record<string, unknown> = {},
>(
  store: PopupArrowStore,
  positioner: PopupArrowPositioner<PositionerSide>,
  componentProps: BaseUIComponentProps<'div', PopupArrowState<PositionerSide> & ExtraState>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
  extraState?: ExtraState,
) {
  const { render, className, style, ...elementProps } = componentProps;

  const state = {
    open: store.useState('open'),
    side: positioner.side,
    align: positioner.align,
    uncentered: positioner.arrowUncentered,
    ...extraState,
  } as PopupArrowState<PositionerSide> & ExtraState;

  return useRenderElement('div', componentProps, {
    state,
    ref: [positioner.arrowRef, forwardedRef],
    props: [{ style: positioner.arrowStyles, 'aria-hidden': true }, elementProps],
    stateAttributesMapping: popupStateMapping as StateAttributesMapping<any>,
  });
}
