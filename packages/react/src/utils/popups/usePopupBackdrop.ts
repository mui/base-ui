'use client';
import type * as React from 'react';
import type { SelectorStore } from '@base-ui/utils/store';
import { useRenderElement } from '../../internals/useRenderElement';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import type { BaseUIComponentProps } from '../../internals/types';
import { popupTransitionStateMapping } from './popupStateMapping';

/**
 * Renders the overlay beneath a popup.
 */
export function usePopupBackdrop(
  store: Pick<
    SelectorStore<
      any,
      any,
      {
        open: (state: any) => boolean;
        mounted: (state: any) => boolean;
        transitionStatus: (state: any) => TransitionStatus;
      }
    >,
    'useState'
  >,
  componentProps: BaseUIComponentProps<'div', any>,
  ref: React.Ref<HTMLDivElement> | React.Ref<HTMLDivElement>[],
  style?: React.CSSProperties,
  enabled?: boolean,
) {
  const mounted = store.useState('mounted');

  return useRenderElement('div', componentProps, {
    state: { open: store.useState('open'), transitionStatus: store.useState('transitionStatus') },
    ref,
    props: [
      {
        role: 'presentation',
        hidden: !mounted,
        style: { ...style, userSelect: 'none', WebkitUserSelect: 'none' },
      },
      componentProps,
    ],
    stateAttributesMapping: popupTransitionStateMapping,
    enabled,
  });
}
