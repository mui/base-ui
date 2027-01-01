'use client';
import * as React from 'react';
import type { BaseUIComponentProps, HTMLProps } from '../internals/types';
import type { StateAttributesMapping } from '../internals/getStateAttributesProps';
import { useTransitionStatus } from '../internals/useTransitionStatus';
import type { TransitionStatus } from '../internals/useTransitionStatus';
import { useOpenChangeComplete } from '../internals/useOpenChangeComplete';
import { useRenderElement } from '../internals/useRenderElement';

export function useSelectionIndicator<State extends { transitionStatus: TransitionStatus }>(
  componentProps: BaseUIComponentProps<'span', State> & { keepMounted?: boolean | undefined },
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
  rendered: boolean,
  rootState: Omit<State, 'transitionStatus'>,
  stateAttributesMapping: StateAttributesMapping<State>,
  defaultProps?: HTMLProps<HTMLSpanElement>,
) {
  const { keepMounted = false, ...elementProps } = componentProps;

  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);

  const { mounted, transitionStatus, setMounted } = useTransitionStatus(rendered);

  useOpenChangeComplete({
    batch: true,
    enabled: !rendered,
    open: rendered,
    ref: indicatorRef,
    onComplete() {
      if (!rendered) {
        setMounted(false);
      }
    },
  });

  const state = {
    ...rootState,
    transitionStatus,
  } as State;

  return useRenderElement('span', elementProps, {
    enabled: keepMounted || mounted,
    ref: [forwardedRef, indicatorRef],
    state,
    stateAttributesMapping,
    props: defaultProps ? [defaultProps, elementProps] : elementProps,
  });
}
