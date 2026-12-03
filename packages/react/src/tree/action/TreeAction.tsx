'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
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
 * Arrow keys move focus to the control, which keeps the keys it uses.
 * Requires the root to be wrapped in `ActionProvider`.
 * Renders a `<div>` element with `role="gridcell"`.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeAction = fastComponentRef(function TreeAction(
  componentProps: TreeAction.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, controlKeys, render, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  assertActionProvider(store, 'Action');
  const itemId = useTreeItemContext();
  const grid = store.grid;
  const disabled = store.useState('isItemDisabled', itemId);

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

  const getKeys = useStableCallback(() => controlKeys);
  const registerRef = React.useCallback(
    (element: HTMLDivElement | null) =>
      element == null ? undefined : grid.registerCell(itemId, element, 'control', getKeys),
    [grid, itemId, getKeys],
  );

  const state: TreeAction.State = { disabled };

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, registerRef],
    props: [{ role: 'gridcell' }, elementProps],
  });

  // Only the warning about nested cells reads it.
  if (process.env.NODE_ENV !== 'production') {
    return <TreeActionContext.Provider value>{element}</TreeActionContext.Provider>;
  }
  return element;
});

/**
 * Which keys a control inside a tree item handles itself.
 * Keys assigned to `tree` navigate the item and the tree instead.
 */
export interface TreeActionKeys {
  /**
   * Left and Right arrows. With `tree`, they move to the previous or next cell,
   * and back to the item from the first one. In a text input, they move the
   * caret until it reaches the start or end of the text.
   */
  horizontal?: 'control' | 'tree' | undefined;
  /**
   * Up and Down arrows. With `tree`, they move to the same cell of the previous or next item.
   */
  vertical?: 'control' | 'tree' | undefined;
  /**
   * Home and End. With `tree`, they move to the first or last cell of the item, and
   * Ctrl+Home and Ctrl+End to the same cell of the first or last item.
   */
  homeEnd?: 'control' | 'tree' | undefined;
  /**
   * Escape. With `tree`, it moves focus back to the item.
   */
  escape?: 'control' | 'tree' | undefined;
}

export interface TreeActionState {
  /**
   * Whether the control's item or the tree is disabled.
   * The control inside doesn't receive it, so disable it from the state if needed.
   */
  disabled: boolean;
}

export interface TreeActionProps extends BaseUIComponentProps<'div', TreeActionState> {
  /**
   * Which keys the control handles itself instead of the tree.
   * By default, a text input keeps its caret keys, and the Up and Down arrows unless it's
   * a single-line field. A popup trigger, such as a menu or select trigger, keeps the
   * Up and Down arrows. A select, an editable element, or a widget that uses the arrow
   * keys, such as a slider or a radio group, keeps every key. Other controls, such as
   * buttons, links, checkboxes, and switches, leave the arrows, Home, End, and Escape to the tree.
   */
  controlKeys?: TreeActionKeys | undefined;
}

export namespace TreeAction {
  export type State = TreeActionState;
  export type Props = TreeActionProps;
  export type Keys = TreeActionKeys;
}
