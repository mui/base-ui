'use client';
import type * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { itemMapping } from './stateAttributesMapping';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { useSelectionIndicator } from '../../utils/useSelectionIndicator';

const MENU_ITEM_INDICATOR_PROPS = {
  'aria-hidden': true,
} as const;

/**
 * Renders the indicator of a checkbox or radio item, keeping it mounted until its exit
 * transition finishes.
 */
export function useMenuItemIndicator(
  componentProps: MenuItemIndicatorProps,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
  item: Omit<MenuItemIndicatorState, 'transitionStatus'>,
) {
  return useSelectionIndicator(
    componentProps,
    forwardedRef,
    item.checked,
    {
      checked: item.checked,
      disabled: item.disabled,
      highlighted: item.highlighted,
    },
    itemMapping,
    MENU_ITEM_INDICATOR_PROPS,
  );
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
