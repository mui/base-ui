'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { warn } from '@base-ui/utils/warn';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeRowsContext } from '../list/TreeRowsContext';
import { selectors } from '../store/selectors';
import { TreeGroupContext } from './TreeGroupContext';

/**
 * Groups related tree items with the corresponding label.
 * Hidden while the filter hides all of its items.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeGroup = React.forwardRef(function TreeGroup(
  componentProps: TreeGroup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, items, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  if (React.useContext(TreeRowsContext) === store) {
    throw new Error(
      'Base UI: <Tree.Group> cannot be placed in the function child of <Tree.List> or <Tree.Collection>. ' +
        'The function renders one item at a time, so a group in it would hold a single item. ' +
        'Place <Tree.Group> inside <Tree.List> and use <Tree.Collection> inside the group. ' +
        'See https://base-ui.com/react/components/tree#grouped',
    );
  }

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const ungrouped = useStore(store, selectors.hasUngroupedItems);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (ungrouped) {
        warn(
          "a <Tree.Group> is rendered, but the items of <Tree.Root> aren't grouped, so " +
            'screen readers announce the position of each top-level item among all of them ' +
            'instead of within its group. Call `groupBy()` on the collection returned by ' +
            '`Tree.createItems()` and pass the grouped collection to `<Tree.Root>`. ' +
            'See https://base-ui.com/react/components/tree#grouped',
        );
      }
    }, [ungrouped]);
  }

  const [labelId, setLabelId] = React.useState<string | undefined>();
  const hidden = useStore(store, selectors.isGroupHidden, items);

  const contextValue: TreeGroupContext = React.useMemo(
    () => ({ store, items, setLabelId }),
    [store, items],
  );

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [
      {
        role: store.grid === undefined ? 'group' : 'rowgroup',
        // An empty id on the label's `render` element leaves nothing to reference.
        'aria-labelledby': labelId || undefined,
        hidden: hidden || undefined,
      },
      elementProps,
    ],
  });

  return <TreeGroupContext.Provider value={contextValue}>{element}</TreeGroupContext.Provider>;
});

export interface TreeGroupState {}

export interface TreeGroupProps extends BaseUIComponentProps<'div', TreeGroupState> {
  /**
   * The top-level items of the group, from `group.items` in the collection returned by `groupBy()`.
   * Required when rendering items with `<Tree.Collection>`.
   * Also hides the group while the filter hides all of its items.
   */
  items?: readonly any[] | undefined;
}

export namespace TreeGroup {
  export type State = TreeGroupState;
  export type Props = TreeGroupProps;
}
