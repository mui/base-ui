'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { TreeItemValue, FlatListEntry } from '../store/types';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeItemModelsContext } from '../root/TreeItemModelsContext';
import { selectors } from '../store/selectors';
import { TreeGroupTransitionContext } from '../group-transition/TreeGroupTransitionContext';
import type { TreeGroupTransitionContextValue } from '../group-transition/TreeGroupTransitionContext';
import { TreeItemModelProvider } from '../utils/TreeItemModelProvider';
import { getItemKey } from '../utils/itemKey';
import { TreeRowsContext } from './TreeRowsContext';

/**
 * Renders every visible row with `children`, for `Tree.List`.
 */
export function TreeRows(props: TreeRows.Props): React.JSX.Element {
  const { children } = props;
  const store = useTreeRootContext();

  const flatListEntries = useStore(store, selectors.flatListWithGroupTransitions);
  const itemModels = React.useContext(TreeItemModelsContext);

  // Every row gets the same provider, whether or not a group animates: the list
  // switches between both layouts whenever a group starts or stops animating,
  // and a different element type at each row's position would remount the
  // entire row subtree. The row's own ID tells a `Tree.GroupTransition` which
  // row renders it.
  const renderRow = (
    itemValue: TreeItemValue,
    contextValue: TreeGroupTransitionContextValue = itemValue,
  ) => {
    const key = getItemKey(itemValue);
    // The store's visible rows can still include items the parent just removed.
    if (itemModels != null && !(key in itemModels)) {
      return null;
    }
    return (
      <TreeGroupTransitionContext.Provider key={key} value={contextValue}>
        <TreeItemModelProvider store={store} itemValue={itemValue} model={itemModels?.[key]}>
          {children}
        </TreeItemModelProvider>
      </TreeGroupTransitionContext.Provider>
    );
  };

  let rows: React.ReactNode;
  if (isPlainList(flatListEntries)) {
    rows = flatListEntries.map((itemValue) => renderRow(itemValue));
  } else {
    const groups = new Map<TreeItemValue, Extract<FlatListEntry, { type: 'group-transition' }>>();
    for (const entry of flatListEntries) {
      if (entry.type === 'group-transition') {
        groups.set(entry.parentValue, entry);
      }
    }
    rows = flatListEntries.flatMap((entry) => {
      if (entry.type !== 'item') {
        return [];
      }
      const group = groups.get(entry.itemValue);
      // Shadow the parent's context so that a `Tree.GroupTransition` rendered by
      // an animating row does not consume the ancestor value and recursively
      // render the group again.
      return renderRow(
        entry.itemValue,
        group
          ? {
              parentValue: entry.itemValue,
              animation: group.animation,
              children: group.childValues.map((childValue) => renderRow(childValue)),
            }
          : entry.itemValue,
      );
    });
  }

  return <TreeRowsContext.Provider value={store}>{rows}</TreeRowsContext.Provider>;
}

export namespace TreeRows {
  export interface Props {
    children: (item: any) => React.ReactNode;
  }
}

function isPlainList(entries: (TreeItemValue | FlatListEntry)[]): entries is TreeItemValue[] {
  return entries.length === 0 || typeof entries[0] === 'string' || typeof entries[0] === 'number';
}
