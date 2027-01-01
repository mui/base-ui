'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { warn } from '@base-ui/utils/warn';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useTreeItemContext } from '../item/TreeItemContext';
import { assertActionProvider } from '../utils/assertActionProvider';
import { TreeSummaryContext } from '../summary/TreeSummaryContext';
import { TreeActionContext } from './TreeActionContext';

/**
 * A cell that holds one control of its item, such as a button, an input, or a switch.
 * The arrow keys move focus to the control, which keeps the keys it uses.
 * When the control can't take focus, such as a disabled button, the cell takes focus instead,
 * and screen readers announce it as disabled.
 * Render the same controls in the same order in each item, with an empty `<Tree.Action>` where
 * an item lacks one.
 * Requires `<Tree.ActionProvider>` around `<Tree.Root>`.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeAction = fastComponentRef(function TreeAction(
  componentProps: TreeAction.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  assertActionProvider(store, 'Action');
  const itemValue = useTreeItemContext();
  const grid = store.grid;
  const disabled = store.useState('isItemDisabled', itemValue);
  // The keyboard reaches the controls of a disabled item that can take focus, and they keep
  // working. The `aria-disabled` of its row would reach them too, so the cell stops it.
  const focusable = store.useState('canItemBeFocused', itemValue);

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const inSummary = React.useContext(TreeSummaryContext);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const inControl = React.useContext(TreeActionContext);
    if (inSummary || inControl) {
      warn(
        `A <Tree.Action> is placed inside a <Tree.${inSummary ? 'Summary' : 'Action'}>.`,
        'Cells of a row cannot be nested, so screen readers would read the control as part of the outer cell.',
        'Render each <Tree.Action> as a sibling of <Tree.Summary> in the <Tree.Item>.',
      );
    }
  }

  const registerRef = React.useCallback(
    (element: HTMLDivElement | null) =>
      element == null ? undefined : grid.registerCell(itemValue, element, 'control'),
    [grid, itemValue],
  );

  const state: TreeAction.State = { disabled };

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, registerRef],
    props: [
      { role: 'gridcell', 'aria-disabled': disabled && focusable ? false : undefined },
      elementProps,
    ],
  });

  // Only the warning about nested cells reads it.
  if (process.env.NODE_ENV !== 'production') {
    return <TreeActionContext.Provider value>{element}</TreeActionContext.Provider>;
  }
  return element;
});

export interface TreeActionState {
  /**
   * Whether the control's item or the tree is disabled.
   * The control doesn't receive it: disable the control from the state when it shouldn't be used.
   */
  disabled: boolean;
}

export interface TreeActionProps extends BaseUIComponentProps<'div', TreeActionState> {}

export namespace TreeAction {
  export type State = TreeActionState;
  export type Props = TreeActionProps;
}
