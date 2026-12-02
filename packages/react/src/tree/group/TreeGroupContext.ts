'use client';
import * as React from 'react';
import type { TreeStore } from '../store/TreeStore';
import type { TreeItemId } from '../store/types';
import type { ItemRegistry } from '../../internals/useItemRegistry';

export interface TreeGroupContext {
  /** The store of the tree the group is in, since a tree nested in an item can't join it. */
  store: TreeStore<any, any>;
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
  /** Adds a top-level item to the group, and returns a function that removes it. */
  registerItem: ItemRegistry<TreeItemId, true>['registerItem'];
}

export const TreeGroupContext = React.createContext<TreeGroupContext | undefined>(undefined);

export function useTreeGroupContext(): TreeGroupContext {
  const context = React.useContext(TreeGroupContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: TreeGroupContext is missing. ' +
        'A group label names the group it is placed in and cannot render outside one. ' +
        'Place <Tree.GroupLabel> within <Tree.Group>, or <TreeGrid.GroupLabel> within <TreeGrid.Group>.',
    );
  }
  return context;
}
