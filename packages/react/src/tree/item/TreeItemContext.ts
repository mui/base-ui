'use client';
import * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import type { TreeItemId } from '../store/types';

/** The item of the row a part renders in. */
export const TreeItemContext = React.createContext<TreeItemId | undefined>(undefined);

export function useTreeItemContext(): TreeItemId {
  const context = React.useContext(TreeItemContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: TreeItemContext is missing. ' +
        'This part reads its item from the item it renders in, and cannot render ' +
        'outside one. Place it within <Tree.Item>.',
    );
  }
  return context;
}

/**
 * Lets a `Tree.Checkbox` tell the row it renders in that it does, so the row announces the
 * checked state the checkbox shows. Counts the checkboxes, as a row can render several.
 */
export const TreeItemCheckboxCountContext =
  React.createContext<React.Dispatch<React.SetStateAction<number>>>(NOOP);
