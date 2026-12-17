'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import type { TreeRowEntry } from '../store/types';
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

  const rows = useStore(store, selectors.rowsWithGroupTransitions);
  const itemModels = React.useContext(TreeItemModelsContext);

  function renderRow(contextValue: TreeGroupTransitionContextValue): React.ReactNode {
    const itemValue = typeof contextValue === 'object' ? contextValue.parentValue : contextValue;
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
  }

  function renderEntry(entry: TreeRowEntry): React.ReactNode {
    return renderRow(
      typeof entry === 'object' ? { ...entry, children: entry.children.map(renderEntry) } : entry,
    );
  }

  return <TreeRowsContext.Provider value={store}>{rows.map(renderEntry)}</TreeRowsContext.Provider>;
}

export namespace TreeRows {
  export interface Props {
    children: (item: any) => React.ReactNode;
  }
}
