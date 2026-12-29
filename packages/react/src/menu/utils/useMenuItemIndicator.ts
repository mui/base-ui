'use client';
import * as React from 'react';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import { itemMapping } from './stateAttributesMapping';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { useTransitionStatus } from '../../internals/useTransitionStatus';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';

/**
 * Renders the indicator of a checkbox or radio item, keeping it mounted until its exit
 * transition finishes.
 */
export function useMenuItemIndicator(
  componentProps: MenuItemIndicatorProps,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
  item: Omit<MenuItemIndicatorState, 'transitionStatus'>,
) {
  const { render, className, style, keepMounted = false, ...elementProps } = componentProps;
  const { checked, disabled, highlighted } = item;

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
    props: {
      'aria-hidden': true,
      ...elementProps,
    },
    enabled: keepMounted || mounted,
  });
}

interface MenuItemIndicatorState {
  checked: boolean;
  disabled: boolean;
  highlighted: boolean;
  transitionStatus: TransitionStatus;
}

interface MenuItemIndicatorProps extends BaseUIComponentProps<'span', MenuItemIndicatorState> {
  keepMounted?: boolean | undefined;
}
