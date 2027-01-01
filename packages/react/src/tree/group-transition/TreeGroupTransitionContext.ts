'use client';
import * as React from 'react';
import type { TreeItemValue, TreeTransitionGroup } from '../store/types';

export interface TreeGroupTransitionAnimation {
  parentValue: TreeItemValue;
  animation: TreeTransitionGroup['type'];
  children: React.ReactNode;
}

/**
 * The row's item value while its group isn't animating, or the group that holds its children.
 * A primitive when idle, so idle rows never see a new context value.
 */
export type TreeGroupTransitionContextValue = TreeItemValue | TreeGroupTransitionAnimation;

export const TreeGroupTransitionContext =
  React.createContext<TreeGroupTransitionContextValue | null>(null);
