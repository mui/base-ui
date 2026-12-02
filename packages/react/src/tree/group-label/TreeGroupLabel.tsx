'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { useRegisteredLabelId } from '../../utils/useRegisteredLabelId';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useTreeGroupContext } from '../group/TreeGroupContext';

/**
 * An accessible label that is automatically associated with its parent group.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeGroupLabel = React.forwardRef(function TreeGroupLabel(
  componentProps: TreeGroupLabel.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, id: idProp, children, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  const group = useTreeGroupContext();
  // The label spans every column, so screen readers don't announce it as the first of several.
  const columns = store.useState('maxCellCount');

  const id = useRegisteredLabelId(
    // In a tree, the `render` element's id wins, so the group references the id it renders.
    // With `Tree.ControlProvider`, the id goes on the inner row header instead.
    store.grid === undefined ? resolveRenderedId({ render, id: idProp }, undefined) : idProp,
    group.setLabelId,
  );

  return useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [
      store.grid === undefined
        ? // Safari only exposes a tree whose elements are all tree items, groups or presentational,
          // so the label is presentational too, and its content should be text.
          { id, role: 'presentation', 'aria-hidden': true, children }
        : {
            // With `Tree.ControlProvider`, the tree holds rows, so the label is a row whose header
            // names the group.
            role: 'row',
            children: (
              <div
                role="rowheader"
                id={id}
                aria-colspan={columns > 1 ? columns : undefined}
                style={{ display: 'contents' }}
              >
                {children}
              </div>
            ),
          },
      elementProps,
    ],
  });
});

export interface TreeGroupLabelState {}

export interface TreeGroupLabelProps extends BaseUIComponentProps<'div', TreeGroupLabelState> {}

export namespace TreeGroupLabel {
  export type State = TreeGroupLabelState;
  export type Props = TreeGroupLabelProps;
}
