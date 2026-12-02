'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useTreeRootContext } from '../../tree/root/TreeRootContext';
import { useTreeListElement } from '../../tree/list/useTreeListElement';
import { assertTreeGrid } from '../../tree/utils/assertTreeKind';

/**
 * A container for the rows.
 * Renders a `<div>` element with `role="treegrid"`.
 *
 * Documentation: [Base UI Tree Grid](https://base-ui.com/react/components/tree-grid)
 */
export const TreeGridTable = React.forwardRef(function TreeGridTable(
  componentProps: TreeGridTable.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, className, render, style, ...elementProps } = componentProps;
  const store = useTreeRootContext();
  assertTreeGrid(store, 'Table');
  return useTreeListElement(componentProps, forwardedRef, elementProps, children);
});

export interface TreeGridTableState {
  /**
   * Whether the tree grid is disabled.
   */
  disabled: boolean;
  /**
   * Whether the tree grid has no visible rows, or no item matches the filter.
   */
  empty: boolean;
}

export interface TreeGridTableProps extends Omit<
  BaseUIComponentProps<'div', TreeGridTableState>,
  'children'
> {
  /**
   * The rows of the tree grid. A function renders the row of each of the root's `items` whose
   * ancestors are expanded, and receives an item. Annotate its parameter to type it.
   * Otherwise, render a row for each of the root's `items` as children, in order. Each one
   * renders nothing while an ancestor is collapsed or the filter hides it. To render only some
   * of them, such as in a virtualized tree grid, render the rows of the items from
   * `useVisibleItems()`.
   */
  children?: React.ReactNode | ((item: any) => React.ReactNode);
}

export namespace TreeGridTable {
  export type Props = TreeGridTableProps;
  export type State = TreeGridTableState;
}
