'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import type { TreeItemValue } from '../store/types';

import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeItemCheckedContext, TreeItemContext } from './TreeItemContext';
import { useTreeItem } from '../utils/useTreeItem';
import type { TreeItemBaseState } from '../utils/useTreeItem';
import { itemMapping } from '../utils/stateAttributesMapping';

/**
 * An individual item in the tree.
 * Its child items render after it, not inside it.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeItem = fastComponentRef(function TreeItem(
  componentProps: TreeItem.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, value: itemValue, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  // The `Tree.Checkbox` parts that show the item checked while the selection doesn't hold it.
  // They mount after the row, so its first render, and the server's, can't know of them yet.
  const [checkedUnselectedCount, setCheckedUnselectedCount] = React.useState(0);
  const sharedItemResponse = useTreeItem({
    store,
    itemValue,
    checkedUnselected: checkedUnselectedCount > 0,
  });
  const { selected } = sharedItemResponse;

  const state: TreeItem.State = { ...sharedItemResponse.state, selected };

  const element = useRenderElement('div', componentProps, {
    state,
    enabled: !sharedItemResponse.hidden,
    ref: [forwardedRef, sharedItemResponse.ref],
    props: [sharedItemResponse.props, elementProps],
    stateAttributesMapping: itemMapping,
  });

  return (
    <TreeItemContext.Provider value={itemValue}>
      <TreeItemCheckedContext.Provider value={setCheckedUnselectedCount}>
        {element}
      </TreeItemCheckedContext.Provider>
    </TreeItemContext.Provider>
  );
});

export interface TreeItemState extends TreeItemBaseState {
  /**
   * Whether the item is currently selected.
   */
  selected: boolean;
}

export interface TreeItemProps extends BaseUIComponentProps<'div', TreeItemState> {
  /**
   * A unique value that identifies the item, as its `value` field or the `getValue` option of
   * `Tree.createItems()` returns it.
   */
  value: TreeItemValue;
}

export namespace TreeItem {
  export type State = TreeItemState;
  export type Props = TreeItemProps;
}
