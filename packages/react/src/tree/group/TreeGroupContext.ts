'use client';
import * as React from 'react';

export interface TreeGroupContext {
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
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
