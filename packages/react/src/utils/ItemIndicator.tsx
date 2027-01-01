'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../internals/types';
import type { TransitionStatus } from '../internals/useTransitionStatus';
import { transitionStatusMapping } from '../internals/stateAttributesMapping';
import { useSelectionIndicator } from './useSelectionIndicator';

const ITEM_INDICATOR_PROPS = {
  'aria-hidden': true,
  children: '✔️',
} as const;

// The public wrappers mount this component only when selected or kept mounted, avoiding the
// hook costs for unselected items. Pass selection as a prop so memoization observes changes.
export const ItemIndicator = React.memo(
  React.forwardRef(function ItemIndicator(
    componentProps: ItemIndicatorProps,
    forwardedRef: React.ForwardedRef<HTMLSpanElement>,
  ) {
    const { selected, ...elementProps } = componentProps;

    return useSelectionIndicator<ItemIndicatorState>(
      elementProps,
      forwardedRef,
      selected,
      { selected },
      transitionStatusMapping,
      ITEM_INDICATOR_PROPS,
    );
  }),
);

interface ItemIndicatorState {
  selected: boolean;
  transitionStatus: TransitionStatus;
}

interface ItemIndicatorProps extends BaseUIComponentProps<'span', ItemIndicatorState> {
  keepMounted?: boolean | undefined;
  selected: boolean;
}
