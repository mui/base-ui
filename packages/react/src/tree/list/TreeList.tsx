'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useTreeListElement } from './useTreeListElement';

/**
 * A container for the tree items.
 * Renders a `<div>` element.
 *
 * Render a group transition after each item of a function child to animate expand/collapse transitions.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeList = React.forwardRef(function TreeList(
  componentProps: TreeList.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { children, className, render, style, ...elementProps } = componentProps;
  return useTreeListElement(componentProps, forwardedRef, elementProps, children);
});

export interface TreeListState {
  /**
   * Whether the tree is disabled.
   */
  disabled: boolean;
  /**
   * Whether the tree has no visible rows, or no item matches the filter.
   */
  empty: boolean;
}

export interface TreeListProps extends Omit<
  BaseUIComponentProps<'div', TreeListState>,
  'children'
> {
  /**
   * The items of the tree. A function renders each of the root's `items` whose ancestors are
   * expanded, and receives an item. Annotate its parameter to type it.
   * Otherwise, render an item part for each of the root's `items` as children, in order. Each
   * one renders nothing while an ancestor is collapsed or the filter hides it. To render only
   * some of them, such as in a virtualized list, render the items from `useVisibleItems()`.
   */
  children?: React.ReactNode | ((item: any) => React.ReactNode);
}

export namespace TreeList {
  export type Props = TreeListProps;
  export type State = TreeListState;
}
