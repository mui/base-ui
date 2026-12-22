'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { useRenderElement } from '../../internals/useRenderElement';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { useTransitionStatus } from '../../internals/useTransitionStatus';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { transitionStatusMapping } from '../../internals/stateAttributesMapping';
import { useTreeCheckboxContext } from '../checkbox/TreeCheckboxContext';
import type { TreeCheckboxState } from '../checkbox/TreeCheckbox';
import { checkedMapping, mixedMapping } from '../utils/stateAttributesMapping';

const stateAttributesMapping: StateAttributesMapping<TreeCheckboxIndicatorState> = {
  ...transitionStatusMapping,
  ...checkedMapping,
};

const mixedStateAttributesMapping: StateAttributesMapping<TreeCheckboxIndicatorState> = {
  ...transitionStatusMapping,
  ...mixedMapping,
};

/**
 * Shows inside `<Tree.Checkbox>` while its item is checked or indeterminate.
 * Renders a `<span>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeCheckboxIndicator = React.forwardRef(function TreeCheckboxIndicator(
  componentProps: TreeCheckboxIndicator.Props,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const { render, className, style, keepMounted = false, ...elementProps } = componentProps;

  const checkbox = useTreeCheckboxContext();
  const visible = checkbox.checked || checkbox.indeterminate;

  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);
  const { transitionStatus, mounted, setMounted } = useTransitionStatus(visible);

  useOpenChangeComplete({
    batch: true,
    // An indicator that isn't mounted has no animation to wait for. Most rows are unchecked,
    // so each of them would start and abort a wait.
    enabled: !visible && mounted,
    open: visible,
    ref: indicatorRef,
    onComplete() {
      if (!visible) {
        setMounted(false);
      }
    },
  });

  const state: TreeCheckboxIndicatorState = { ...checkbox, transitionStatus };

  return useRenderElement('span', componentProps, {
    state,
    ref: [forwardedRef, indicatorRef],
    props: [{ 'aria-hidden': true }, elementProps],
    stateAttributesMapping: checkbox.indeterminate
      ? mixedStateAttributesMapping
      : stateAttributesMapping,
    enabled: keepMounted || mounted,
  });
});

export interface TreeCheckboxIndicatorState extends TreeCheckboxState {
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
}

export interface TreeCheckboxIndicatorProps extends BaseUIComponentProps<
  'span',
  TreeCheckboxIndicatorState
> {
  /**
   * Whether to keep the element in the DOM while the item is unchecked.
   * @default false
   */
  keepMounted?: boolean | undefined;
}

export namespace TreeCheckboxIndicator {
  export type State = TreeCheckboxIndicatorState;
  export type Props = TreeCheckboxIndicatorProps;
}
