'use client';
import * as React from 'react';
import { Checkbox } from '../../../checkbox';
import type { CheckboxIndicatorState } from '../../../checkbox';
import { CheckboxRootContext } from '../../../checkbox/root/CheckboxRootContext';
import type { BaseUIComponentProps } from '../../../internals/types';
import type { TransitionStatus } from '../../../internals/useTransitionStatus';
import type { TreeRowCheckboxState } from '../row-checkbox/TreeRowCheckbox';
import { mapStateProps } from '../../utils/mapStateProps';

function toItemCheckboxIndicatorState(
  state: CheckboxIndicatorState,
): TreeRowCheckboxIndicatorState {
  return {
    checked: state.checked,
    indeterminate: state.indeterminate,
    disabled: state.disabled,
    transitionStatus: state.transitionStatus,
  };
}

/**
 * Renders when the tree item checkbox is checked or mixed.
 * Renders a `<span>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeRowCheckboxIndicator = React.forwardRef(function TreeRowCheckboxIndicator(
  componentProps: TreeRowCheckboxIndicator.Props,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const { className, style, render, ...otherProps } = componentProps;
  if (React.useContext(CheckboxRootContext) === undefined) {
    throw new Error(
      'Base UI: <Tree.RowCheckboxIndicator> is rendered outside <Tree.RowCheckbox>. ' +
        'It reads the checked state of the row checkbox and cannot render on its own. ' +
        'Place it within <Tree.RowCheckbox>, or, without <Tree.ControlProvider>, render ' +
        '<Tree.CheckboxItemIndicator> inside <Tree.CheckboxItem>.',
    );
  }
  return (
    <Checkbox.Indicator
      {...otherProps}
      {...mapStateProps({ className, style, render }, toItemCheckboxIndicatorState)}
      ref={forwardedRef}
    />
  );
});

export interface TreeRowCheckboxIndicatorState extends TreeRowCheckboxState {
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
}

export interface TreeRowCheckboxIndicatorProps extends BaseUIComponentProps<
  'span',
  TreeRowCheckboxIndicatorState
> {
  /**
   * Whether to keep the element in the DOM when the checkbox is not checked.
   * @default false
   */
  keepMounted?: boolean | undefined;
}

export namespace TreeRowCheckboxIndicator {
  export type State = TreeRowCheckboxIndicatorState;
  export type Props = TreeRowCheckboxIndicatorProps;
}
