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
import { TreeGroupContext } from '../group/TreeGroupContext';
import { TreeRowsContext } from '../list/TreeRowsContext';

/**
 * Renders each visible item in the group, including expanded descendants.
 * Outside a group, renders every visible item in the tree, like a function child of `<Tree.List>`.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree#grouped)
 */
export function TreeCollection(props: TreeCollection.Props): React.JSX.Element {
  const { children } = props;
  const store = useTreeRootContext();

  const group = React.useContext(TreeGroupContext);
  const inGroup = group?.store === store;
  if (inGroup && group.items === undefined) {
    throw new Error(
      'Base UI: <Tree.Collection> cannot tell which items belong to its <Tree.Group>. ' +
        'Pass `items={group.items}` to <Tree.Group> so it can render the rows of that group. ' +
        'See https://base-ui.com/react/components/tree#grouped',
    );
  }
  const rows = useStore(store, selectors.collectionRows, inGroup ? group.items : undefined);
  const itemModels = React.useContext(TreeItemModelsContext);

  function renderRow(contextValue: TreeGroupTransitionContextValue): React.ReactNode {
    const itemValue = typeof contextValue === 'object' ? contextValue.parentValue : contextValue;
    // The store's visible rows can still include items the parent just removed.
    if (itemModels != null && !itemModels.has(itemValue)) {
      return null;
    }
    return (
      <TreeGroupTransitionContext.Provider key={getItemKey(itemValue)} value={contextValue}>
        <TreeItemModelProvider
          store={store}
          itemValue={itemValue}
          model={itemModels?.get(itemValue)}
        >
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

export interface TreeCollectionProps {
  /** Renders a visible item. Annotate the parameter to type the item. */
  children: (item: any) => React.ReactNode;
}

export namespace TreeCollection {
  export type Props = TreeCollectionProps;
}
