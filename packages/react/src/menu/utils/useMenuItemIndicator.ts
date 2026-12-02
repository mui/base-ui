'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTransitionStatus } from '../../internals/useTransitionStatus';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import type { MenuItem } from '../item/MenuItem';
import { itemMapping } from './stateAttributesMapping';

interface CheckableItemState extends MenuItem.State {
  checked: boolean;
}

interface IndicatorProps extends BaseUIComponentProps<
  'span',
  CheckableItemState & { transitionStatus: TransitionStatus }
> {
  keepMounted?: boolean | undefined;
}

export function useMenuItemIndicator(
  componentProps: IndicatorProps,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
  { checked, disabled, highlighted }: CheckableItemState,
) {
  const { render, className, style, keepMounted, ...elementProps } = componentProps;
  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);
  const { transitionStatus, mounted, setMounted } = useTransitionStatus(checked);

  useOpenChangeComplete({
    batch: true,
    enabled: !checked,
    open: checked,
    ref: indicatorRef,
    onComplete() {
      if (!checked) {
        setMounted(false);
      }
    },
  });

  return useRenderElement('span', componentProps, {
    state: { checked, disabled, highlighted, transitionStatus },
    ref: [forwardedRef, indicatorRef],
    stateAttributesMapping: itemMapping,
    props: { 'aria-hidden': true, ...elementProps },
    enabled: keepMounted || mounted,
  });
}
