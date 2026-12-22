'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { fastObjectShallowCompare } from '@base-ui/utils/fastObjectShallowCompare';
import { error } from '@base-ui/utils/error';
import type { TreeItemValue, TreeState } from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import * as TreeItemCssVars from '../item/TreeItemCssVars';
import { TreeRowsContext } from '../list/TreeRowsContext';

export function useTreeItem(parameters: UseTreeItemParameters): UseTreeItemReturnValue {
  const { store, itemValue, checkedUnselected } = parameters;
  // A function child only renders the rows in view, or animating out of it.
  // Plain children render every item, so each one hides itself out of view.
  const renderedByList = React.useContext(TreeRowsContext) === store;
  // Runs on every store notification: an unchanged row keeps its snapshot and doesn't render.
  const selectItemState = React.useMemo(() => {
    const readState = (state: TreeState) => ({
      hidden: !renderedByList && !selectors.isItemVisible(state, itemValue),
      expanded: selectors.isItemExpanded(state, itemValue),
      expandable: selectors.isItemExpandable(state, itemValue),
      focused: selectors.isItemFocused(state, itemValue),
      disabled: selectors.isItemDisabled(state, itemValue),
      isDefaultFocusable: selectors.isItemDefaultFocusable(state, itemValue),
      siblingsCount: selectors.itemSiblingsCount(state, itemValue),
      posInSet: selectors.itemPositionInSet(state, itemValue),
      level: selectors.itemLevel(state, itemValue),
      ariaLabel: selectors.itemLabel(state, itemValue),
      filterMatch: store.filtering?.isItemMatch(state, itemValue) ?? false,
      selected: selectors.isItemSelected(state, itemValue),
      selectionSupported: selectors.isItemSelectionSupported(state, itemValue),
      rendersVisibleItems: selectors.rendersVisibleItems(state),
    });
    let previousState: TreeState | undefined;
    let previousSource: object | undefined;
    let previous: ReturnType<typeof readState> | undefined;
    return (state: TreeState) => {
      if (state === previousState) {
        return previous!;
      }
      previousState = state;
      const source = selectors.rowSource(state);
      if (previous !== undefined && source === previousSource) {
        if (previous.hidden) {
          return previous;
        }
        // Moving the focus or selecting items notifies every row, and changes a few.
        const focused = selectors.isItemFocused(state, itemValue);
        const isDefaultFocusable = selectors.isItemDefaultFocusable(state, itemValue);
        const selected = selectors.isItemSelected(state, itemValue);
        if (
          focused !== previous.focused ||
          isDefaultFocusable !== previous.isDefaultFocusable ||
          selected !== previous.selected
        ) {
          previous = { ...previous, focused, isDefaultFocusable, selected };
        }
        return previous;
      }
      previousSource = source;
      // A hidden item renders nothing, so its state can wait until it's back in view.
      if (previous?.hidden && !selectors.isItemVisible(state, itemValue)) {
        return previous;
      }
      const next = readState(state);
      if (previous !== undefined && fastObjectShallowCompare(previous, next)) {
        return previous;
      }
      previous = next;
      return next;
    };
  }, [store, itemValue, renderedByList]);
  const {
    hidden,
    expanded,
    expandable,
    focused,
    disabled,
    isDefaultFocusable,
    siblingsCount,
    posInSet,
    level,
    ariaLabel,
    filterMatch,
    selected,
    selectionSupported,
    rendersVisibleItems,
  } = useStore(store, selectItemState);

  const rendersTabStop = rendersVisibleItems && isDefaultFocusable && !hidden;
  useIsoLayoutEffect(() => {
    if (!rendersTabStop) {
      return undefined;
    }
    store.updateCount('renderedTabStopCount', 1);
    return () => store.updateCount('renderedTabStopCount', -1);
  }, [store, rendersTabStop]);

  const elementRef = React.useRef<HTMLElement | null>(null);
  const unregisterRef = React.useRef<(() => void) | null>(null);
  // Registered in the ref: keeping the element in state instead would render every new row twice.
  const ref = React.useCallback(
    (element: HTMLElement | null) => {
      const previousElement = elementRef.current;
      unregisterRef.current?.();
      unregisterRef.current = null;
      elementRef.current = element;
      if (element != null) {
        unregisterRef.current = store.rows.registerItemDOMElement(itemValue, element);
        store.focus.handleRowMount(itemValue, element);
        // The ref of the row attaches after the ones of its cells.
        store.grid?.handleRowMount(itemValue);
      } else if (previousElement != null) {
        store.focus.handleRowUnmount(itemValue, previousElement);
      }
    },
    [store, itemValue],
  );

  const isGrid = store.grid != null;

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (elementRef.current != null) {
        store.grid?.warnAboutCells(itemValue);
      }
    }, [store, itemValue, hidden]);
    // Checked after the commit against the current items, which this render may not
    // have seen yet when the items and the children change together.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (selectors.itemMeta(store.state, itemValue) == null) {
        error(
          `A <Tree.Item> has the value ${JSON.stringify(itemValue)}, which is not in the ` +
            "`items` of <Tree.Root>, so the tree can't show, focus or select it. " +
            'Give each <Tree.Item> the value of an item in `items`: its `value` field, or ' +
            'what `getValue` returns for it with `createItems()`.',
        );
      }
    }, [store, itemValue, hidden]);
  }

  const state: TreeItemBaseState = {
    itemValue,
    // The model keeps the expansion of an item that can't expand, for when it can again.
    expanded: expandable && expanded,
    expandable,
    collapsed: expandable && !expanded,
    highlighted: focused,
    disabled,
    level,
    filterMatch,
  };

  const props: React.HTMLAttributes<HTMLElement> = {
    ...store.interaction.itemEventHandlers,
    role: isGrid ? 'row' : 'treeitem',
    // Per WAI-ARIA, when selection is supported, every focusable row sets `aria-selected`, even a
    // disabled one. Only a row that can't be selected at all omits it.
    // A checked item is announced as selected, as a press on it would deselect it.
    // A partly checked one is announced as not selected on purpose: exposing `aria-checked="mixed"`
    // is out of scope for simplicity, so only its checkbox shows it.
    'aria-selected': selectionSupported ? selected || checkedUnselected : undefined,
    // Otherwise, every descendant would name the row, including the labels of its controls.
    'aria-label': ariaLabel,
    'aria-expanded': expandable ? expanded : undefined,
    'aria-level': level,
    'aria-setsize': siblingsCount,
    'aria-posinset': posInSet,
    'aria-disabled': disabled || undefined,
    tabIndex: isDefaultFocusable ? 0 : -1,
    style: { [TreeItemCssVars.level]: level } as React.CSSProperties,
  };

  return {
    ref,
    state,
    props,
    selected,
    hidden,
  };
}

export interface TreeItemBaseState {
  /**
   * The value of the item.
   */
  itemValue: TreeItemValue;
  /**
   * Whether the item is currently expanded.
   */
  expanded: boolean;
  /**
   * Whether the item can be expanded.
   */
  expandable: boolean;
  /**
   * Whether the item is expandable and currently collapsed.
   */
  collapsed: boolean;
  /**
   * Whether the item is highlighted: it has focus, or one of its controls does.
   */
  highlighted: boolean;
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
  /**
   * The level of the item in the tree, from `1` for the root items.
   */
  level: number;
  /**
   * Whether the item matches the filter, rather than being shown with a match.
   */
  filterMatch: boolean;
}

interface UseTreeItemParameters {
  store: TreeStore<any, any>;
  itemValue: TreeItemValue;
  checkedUnselected: boolean;
}

interface UseTreeItemReturnValue {
  ref: React.RefCallback<HTMLElement>;
  state: TreeItemBaseState;
  props: React.HTMLAttributes<HTMLElement>;
  selected: boolean;
  hidden: boolean;
}
