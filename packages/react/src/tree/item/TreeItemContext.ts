'use client';
import * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import type { TreeItemValue } from '../store/types';

/** The item of the row a part renders in. */
export const TreeItemContext = React.createContext<TreeItemValue | undefined>(undefined);

export function useTreeItemContext(): TreeItemValue {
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
 * Lets a `Tree.Checkbox` report that it shows its item as checked while the selection
 * doesn't hold it, as a parent whose descendants are all selected, so the row announces the
 * item as selected. Counts the checkboxes that report it, as a row can render several.
 */
export const TreeItemCheckedContext =
  React.createContext<React.Dispatch<React.SetStateAction<number>>>(NOOP);
