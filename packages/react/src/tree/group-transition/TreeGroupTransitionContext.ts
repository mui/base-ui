'use client';
import * as React from 'react';
import type { TreeItemValue, TreeTransitionGroup } from '../store/types';

export interface TreeGroupTransitionAnimation {
  parentValue: TreeItemValue;
  animation: TreeTransitionGroup['type'];
  /**
   * The rows inside the transition wrapper, rendered by the list.
   * `Tree.GroupTransition` renders them inside its own element.
   */
  children: React.ReactNode;
}

/**
 * Provided by the list around each row: the row's item value while its group
 * is not animating (a primitive, so idle rows never see a new context value), or
 * the group that holds its children.
 */
export type TreeGroupTransitionContextValue = TreeItemValue | TreeGroupTransitionAnimation;

export const TreeGroupTransitionContext =
  React.createContext<TreeGroupTransitionContextValue | null>(null);
