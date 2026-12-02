'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useItemRegistry } from '../../internals/useItemRegistry';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeRowsContext } from '../list/TreeRowsContext';
import { createGroupPositionsSelector, selectors } from '../store/selectors';
import type { TreeStore } from '../store/TreeStore';
import type { TreeItemId, TreeState } from '../store/types';
import { DOCS_SLUGS, getTreeNamespace, LIST_PARTS } from '../utils/assertTreeKind';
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
    const tree = getTreeNamespace(store);
    const list = `<${tree}.${LIST_PARTS[tree]}>`;
    throw new Error(
      `Base UI: <${tree}.Group> cannot be placed in the function child of ${list}. ` +
        'The function renders one item at a time, so a group in it would hold a single item. ' +
        `Render the items as children of ${list} and wrap them in <${tree}.Group> instead. ` +
        `See https://base-ui.com/react/components/${DOCS_SLUGS[tree]}#grouped`,
    );
  }

  const [labelId, setLabelId] = React.useState<string | undefined>();

  // Without `items`, collects the group's top-level items from the rows it renders.
  const { items: registeredItemIds, registerItem } = useItemRegistry<TreeItemId, true>();
  // With `items`, the group knows its items while some of its rows aren't rendered,
  // and its rows read their positions from it on the first render, server included.
  const itemIds = useGroupItemIds(store, items);
  const selectPositions = React.useMemo(
    () => (itemIds === undefined ? undefined : createGroupPositionsSelector(itemIds)),
    [itemIds],
  );
  // The store keys the group's top-level items by this symbol.
  const group = useRefWithInit(() => Symbol('Tree.Group')).current;
  const groupItemIds = itemIds ?? registeredItemIds;

  useIsoLayoutEffect(() => {
    store.setGroupItems(group, groupItemIds);
  }, [store, group, groupItemIds]);

  // With `items`, the group keeps its items after it unmounts, as a virtualizer unmounts a
  // group without a row in view.
  const keepsItems = itemIds !== undefined;
  useIsoLayoutEffect(() => {
    return () =>
      keepsItems ? store.keepUnmountedGroupItems(group) : store.setGroupItems(group, undefined);
  }, [store, group, keepsItems]);

  const isHidden = React.useCallback(
    (state: TreeState) =>
      selectPositions === undefined
        ? selectors.isGroupHidden(state, group)
        : groupItemIds.size > 0 && selectPositions(state).size === 0,
    [group, groupItemIds, selectPositions],
  );
  const hidden = useStore(store, isHidden);

  const contextValue: TreeGroupContext = React.useMemo(
    () => ({
      store,
      setLabelId,
      registerItem: itemIds === undefined ? registerItem : undefined,
      selectPositions,
    }),
    [store, registerItem, itemIds, selectPositions],
  );

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [
      {
        role: store.grid === undefined ? 'group' : 'rowgroup',
        // An empty id on the label's `render` element leaves nothing to reference.
        'aria-labelledby': labelId || undefined,
        // Stays mounted while the filter hides every item, so its items stay registered.
        hidden: hidden || undefined,
      },
      elementProps,
    ],
  });

  return <TreeGroupContext.Provider value={contextValue}>{element}</TreeGroupContext.Provider>;
});

/**
 * The ids of the group's top-level `items`. Keeps the same map while they hold the same ids,
 * so a new array of the same items doesn't update the store.
 */
function useGroupItemIds(
  store: TreeStore<any, any>,
  items: readonly any[] | undefined,
): ReadonlyMap<TreeItemId, true> | undefined {
  const itemToId = useStore(store, selectors.itemToId);
  const previousRef = React.useRef<ReadonlyMap<TreeItemId, true> | undefined>(undefined);
  return React.useMemo(() => {
    if (items === undefined) {
      return undefined;
    }
    const next = new Map<TreeItemId, true>();
    for (const item of items) {
      next.set(itemToId(item), true);
    }
    const previous = previousRef.current;
    if (
      previous !== undefined &&
      previous.size === next.size &&
      Array.from(next.keys()).every((itemId) => previous.has(itemId))
    ) {
      return previous;
    }
    previousRef.current = next;
    return next;
  }, [items, itemToId]);
}

export interface TreeGroupState {}

export interface TreeGroupProps extends BaseUIComponentProps<'div', TreeGroupState> {
  /**
   * The top-level items of this group: an array of the same objects as in the root's `items`.
   * With a custom item model, pass the objects themselves, not a `createItems()` collection.
   * Pass them so the group knows its items while some aren't rendered, such as in a
   * virtualized tree.
   */
  items?: readonly any[] | undefined;
}

export namespace TreeGroup {
  export type State = TreeGroupState;
  export type Props = TreeGroupProps;
}
