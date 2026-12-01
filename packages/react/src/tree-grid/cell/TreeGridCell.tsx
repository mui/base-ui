'use client';
import type * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../../tree/root/TreeRootContext';
import { useTreeItemContext } from '../../tree/item/TreeItemContext';
import { assertTreeGrid } from '../../tree/utils/assertTreeKind';

/**
 * The cell of a row, which holds the content and the controls of its item.
 * Render one in each row.
 * Requires `TreeGrid.Root`.
 * Renders a `<div>` element with `role="gridcell"`.
 *
 * Documentation: [Base UI Tree Grid](https://base-ui.com/react/components/tree-grid)
 */
export const TreeGridCell = fastComponentRef(function TreeGridCell(
  componentProps: TreeGridCell.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  assertTreeGrid(store, 'Cell');
  // Throws outside a `TreeGrid.Row`: a cell needs its row.
  const itemId = useTreeItemContext();

  if (process.env.NODE_ENV !== 'production') {
    // Counted for the development warnings about rows without exactly one cell.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useIsoLayoutEffect(() => store.grid.registerCell(itemId), [store, itemId]);
  }

  // Unlike the row, the cell takes its name from its content. An `aria-label` would leave out
  // the visible text of its controls, which fails label in name (WCAG 2.5.3).
  return useRenderElement('div', componentProps, {
    state: {},
    ref: forwardedRef,
    props: [{ role: 'gridcell' }, elementProps],
  });
});

export interface TreeGridCellState {}

export interface TreeGridCellProps extends BaseUIComponentProps<'div', TreeGridCellState> {}

export namespace TreeGridCell {
  export type State = TreeGridCellState;
  export type Props = TreeGridCellProps;
}
