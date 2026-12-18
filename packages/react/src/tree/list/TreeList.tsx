'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { error } from '@base-ui/utils/error';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../root/TreeRootContext';
import { selectors } from '../store/selectors';
import type { TreeItemValue, TreeState } from '../store/types';
import { getItemKey, ITEM_KEY_ATTRIBUTE, ITEM_SELECTOR } from '../utils/itemKey';
import { useTreeRootProps } from '../utils/useTreeRootProps';
import { TreeCollection } from '../collection/TreeCollection';
import { useTreeListViewport } from './useTreeListViewport';

/**
 * A container for the tree items.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeList = React.forwardRef(function TreeList(
  componentProps: TreeList.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    children,
    className,
    render,
    style,
    // Merged with the description of an empty tree.
    'aria-describedby': ariaDescribedBy,
    ...elementProps
  } = componentProps;
  const store = useTreeRootContext();
  const { rootProps, rootRef, state } = useTreeRootProps(componentProps);
  const renderFunction = typeof children === 'function';

  const listRef = React.useRef<HTMLDivElement | null>(null);

  // Keeps the focused row in view.
  useTreeListViewport(listRef);

  if (process.env.NODE_ENV !== 'production') {
    // The build-time environment never changes during a component's lifetime.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useUnrenderedItemsCheck(listRef, !renderFunction);
  }

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, rootRef, listRef],
    props: [
      rootProps,
      { children: renderFunction ? <TreeCollection>{children}</TreeCollection> : children },
      elementProps,
    ],
  });

  const grid = store.grid;
  // Tab enters the grid at its tab stop through the guards, whatever controls other rows hold.
  return grid == null ? (
    element
  ) : (
    <grid.FocusGuards grid={grid} disabled={state.disabled}>
      {element}
    </grid.FocusGuards>
  );
});

export interface TreeListState {
  /**
   * Whether the tree is disabled.
   */
  disabled: boolean;
  /**
   * Whether the tree has no items in view, or no item matches the filter.
   */
  empty: boolean;
}

export interface TreeListProps extends Omit<
  BaseUIComponentProps<'div', TreeListState>,
  'children'
> {
  /**
   * The items of the tree.
   * A function receives each of the root's `items` whose ancestors are expanded and that the
   * filter shows, and renders it.
   * Annotate its parameter to type the item.
   *
   * Otherwise, render a `<Tree.Item>` for each of the root's `items` as children, each followed
   * by its descendants.
   * Each one renders nothing while an ancestor is collapsed or the filter hides it.
   * To render only some of them, such as in a virtualized list, render the items from
   * `Tree.useVisibleItems()`.
   */
  children?: React.ReactNode | ((item: any) => React.ReactNode);
}

export namespace TreeList {
  export type Props = TreeListProps;
  export type State = TreeListState;
}

const selectNoItems = (): readonly TreeItemValue[] => EMPTY_ARRAY;

// A component that renders the items in view with `useVisibleItems`, such as a
// virtualized list, can render only some of them.
const selectItemsToRender = (state: TreeState): readonly TreeItemValue[] =>
  selectors.rendersVisibleItems(state) ? EMPTY_ARRAY : selectors.flatList(state);

/**
 * Reports an item in view that the plain children of the list don't render, as
 * keyboard navigation can't move focus to it.
 */
function useUnrenderedItemsCheck(
  listRef: React.RefObject<HTMLElement | null>,
  plainChildren: boolean,
) {
  const store = useTreeRootContext();
  const flatList = useStore(store, plainChildren ? selectItemsToRender : selectNoItems);

  React.useEffect(() => {
    const listElement = listRef.current;
    // `useVisibleItems` registers in a layout effect, after this list first rendered.
    if (
      listElement == null ||
      flatList.length === 0 ||
      selectors.rendersVisibleItems(store.state)
    ) {
      return;
    }
    const renderedKeys = new Set(
      Array.from(listElement.querySelectorAll(ITEM_SELECTOR), (element) =>
        element.getAttribute(ITEM_KEY_ATTRIBUTE),
      ),
    );
    const unrendered = flatList.find((itemValue) => !renderedKeys.has(getItemKey(itemValue)));
    if (unrendered !== undefined) {
      error(
        `The item ${JSON.stringify(unrendered)} is in view, but the children of <Tree.List> ` +
          "don't render it, so keyboard navigation can't reach it. Render an item part for " +
          'each item in `items`, including the children of each item, or pass a function ' +
          'to <Tree.List> to render them.',
      );
    }
  }, [store, listRef, flatList]);
}
