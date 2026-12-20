'use client';
import type * as React from 'react';
import type { ReactStore } from '@base-ui/utils/store';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import type { UseRenderElementParameters } from '../../internals/useRenderElement';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { popupTransitionStateMapping } from './popupStateMapping';

type PopupBackdropStore = Pick<ReactStore<any, any, any>, 'useState'>;

interface PopupBackdropState {
  open: boolean;
  transitionStatus: TransitionStatus;
}

/**
 * Renders the `Backdrop` part of a popup component.
 *
 * @param style Component-specific styles. User styles take precedence over them.
 * @param enabled When `false`, nothing is rendered.
 */
export function usePopupBackdrop(
  store: PopupBackdropStore,
  componentProps: BaseUIComponentProps<'div', PopupBackdropState>,
  ref: UseRenderElementParameters<any, HTMLDivElement, 'div', any>['ref'],
  style?: React.CSSProperties,
  enabled?: boolean,
) {
  const { render, className, style: styleProp, ...elementProps } = componentProps;

  const state: PopupBackdropState = {
    open: store.useState('open'),
    transitionStatus: store.useState('transitionStatus'),
  };
  const mounted: boolean = store.useState('mounted');

  return useRenderElement('div', componentProps, {
    state,
    ref,
    props: [
      {
        role: 'presentation',
        hidden: !mounted,
        style: {
          userSelect: 'none',
          WebkitUserSelect: 'none',
          ...style,
        },
      },
      elementProps,
    ],
    stateAttributesMapping: popupTransitionStateMapping,
    enabled,
  });
}
