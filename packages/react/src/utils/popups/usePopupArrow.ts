'use client';
import type * as React from 'react';
import { useRenderElement } from '../../internals/useRenderElement';
import type { Side, UseAnchorPositioningReturnValue } from '../../internals/useAnchorPositioning';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { popupStateMapping } from './popupStateMapping';

/**
 * Renders the arrow of an anchored popup.
 */
export function usePopupArrow(
  positioning: Pick<
    UseAnchorPositioningReturnValue,
    'arrowRef' | 'align' | 'arrowUncentered' | 'arrowStyles'
  > & { side: Side | 'none' },
  // The popup's `open` state, along with any state only this part has.
  partState: { open: boolean; instant?: unknown },
  componentProps: BaseUIComponentProps<'div', any>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
  extraProps?: HTMLProps<HTMLDivElement>,
) {
  return useRenderElement('div', componentProps, {
    state: {
      ...partState,
      side: positioning.side,
      align: positioning.align,
      uncentered: positioning.arrowUncentered,
    },
    ref: [forwardedRef, positioning.arrowRef],
    props: [{ style: positioning.arrowStyles, 'aria-hidden': true }, extraProps, componentProps],
    stateAttributesMapping: popupStateMapping,
  });
}
