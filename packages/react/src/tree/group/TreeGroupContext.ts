'use client';
import * as React from 'react';
import type { TreeStore } from '../store/TreeStore';

export interface TreeGroupContext {
  store: TreeStore<any, any>;
  items: readonly unknown[] | undefined;
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
}

export const TreeGroupContext = React.createContext<TreeGroupContext | undefined>(undefined);

export function useTreeGroupContext(): TreeGroupContext {
  const context = React.useContext(TreeGroupContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: TreeGroupContext is missing. ' +
        'A group label names the group it is placed in and cannot render outside one. ' +
        'Place <Tree.GroupLabel> within <Tree.Group>.',
    );
  }
  return context;
}
