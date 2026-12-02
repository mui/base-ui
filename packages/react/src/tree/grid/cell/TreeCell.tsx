'use client';
import type * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps } from '../../../internals/types';
import { useRenderElement } from '../../../internals/useRenderElement';
import { useTreeRootContext } from '../../root/TreeRootContext';
import { useTreeItemContext } from '../../item/TreeItemContext';
import { assertControlProvider } from '../../utils/assertControlProvider';

/**
 * The cell of a row, which holds the content and the controls of its item.
 * Render one in each row.
 * Requires the root to be wrapped in `ControlProvider`.
 * Renders a `<div>` element with `role="gridcell"`.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeCell = fastComponentRef(function TreeCell(
  componentProps: TreeCell.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  assertControlProvider(store, 'Cell');
  // Throws outside a `Tree.Item`: a cell needs its row.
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

export interface TreeCellState {}

export interface TreeCellProps extends BaseUIComponentProps<'div', TreeCellState> {}

export namespace TreeCell {
  export type State = TreeCellState;
  export type Props = TreeCellProps;
}
