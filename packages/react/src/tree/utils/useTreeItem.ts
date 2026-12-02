'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { fastObjectShallowCompare } from '@base-ui/utils/fastObjectShallowCompare';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { error } from '@base-ui/utils/error';
import type { TreeItemId, TreeItemKind, TreeState } from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { getItemIdKey } from './itemIdKey';
import * as TreeItemCssVars from '../item/TreeItemCssVars';
import { assertPlainTree, getTreeNamespace, ITEM_PARTS } from './assertTreeKind';
import { TreeRowsContext } from '../list/TreeRowsContext';
import { TreeGroupContext } from '../group/TreeGroupContext';

/**
 * State and DOM registration for TreeItem.
 *
 * Handles:
 * - Subscribing to shared store selectors.
 * - Computing shared element props (role, aria-expanded, tabIndex, etc.).
 */
export function useTreeItem(parameters: UseTreeItemParameters): UseTreeItemReturnValue {
  const { store, itemId, kind = 'item' } = parameters;
  if (kind !== 'item') {
    assertPlainTree(store, kind);
  }
  // A function child only renders the rows in view, or animating out of it.
  // Plain children render every item, so each one hides itself out of view.
  const renderedByList = React.useContext(TreeRowsContext) === store;
  // A top-level item in a `Tree.Group` counts its position among the group's items.
  // A tree nested in an item doesn't join the group.
  const treeGroup = React.useContext(TreeGroupContext);
  const group = treeGroup?.store === store ? treeGroup : undefined;
  const selectGroupPositions = group?.selectPositions;
  // Keep one snapshot per row instead of nesting memoized selectors. Store
  // notifications still check the values, but unchanged rows retain their snapshot.
  const selectItemState = React.useMemo(() => {
    const readState = (state: TreeState) => {
      // A group with `items` knows the positions before it publishes its items to the store.
      const groupPositions = selectGroupPositions?.(state);
      const groupIndex = groupPositions?.get(itemId);
      return {
        hidden: !renderedByList && !selectors.isItemVisible(state, itemId),
        expanded: selectors.isItemExpanded(state, itemId),
        expandable: selectors.isItemExpandable(state, itemId),
        focused: selectors.isItemFocused(state, itemId),
        disabled: selectors.isItemDisabled(state, itemId),
        isDefaultFocusable: selectors.isItemDefaultFocusable(state, itemId),
        siblingsCount: groupPositions?.has(itemId)
          ? groupPositions.size
          : selectors.itemSiblingsCount(state, itemId),
        posInSet:
          groupIndex === undefined ? selectors.itemPositionInSet(state, itemId) : groupIndex + 1,
        level: selectors.itemLevel(state, itemId),
        ariaLabel: selectors.itemLabel(state, itemId),
        filterMatch: store.filtering?.isItemMatch(state, itemId) ?? false,
        selected: selectors.isItemSelected(state, itemId),
        selectionSupported: selectors.isItemSelectionSupported(state, itemId),
        current: state.activeLinkCounts[getItemIdKey(itemId)] !== undefined,
        rendersVisibleItems: selectors.rendersVisibleItems(state),
      };
    };
    let previousState: TreeState | undefined;
    let previous: ReturnType<typeof readState> | undefined;
    return (state: TreeState) => {
      if (state === previousState) {
        return previous!;
      }
      previousState = state;
      // A hidden item renders nothing, so its state can wait until it's back in view.
      if (previous?.hidden && !selectors.isItemVisible(state, itemId)) {
        return previous;
      }
      const next = readState(state);
      if (previous !== undefined && fastObjectShallowCompare(previous, next)) {
        return previous;
      }
      previous = next;
      return next;
    };
  }, [store, itemId, renderedByList, selectGroupPositions]);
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
    current,
    rendersVisibleItems,
  } = useStore(store, selectItemState);

  // A group without `items` learns its top-level items from the rows it renders.
  const registerGroupItem = group?.registerItem;
  const isRootItem = level === 1;
  useIsoLayoutEffect(() => {
    if (registerGroupItem === undefined || !isRootItem) {
      return undefined;
    }
    return registerGroupItem(itemId, true);
  }, [registerGroupItem, itemId, isRootItem]);

  // A virtualized list takes the tab stop while the row that has it isn't rendered.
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
  // Registers the element as it attaches. Keeping it in state instead would render
  // every new row twice.
  const ref = React.useCallback(
    (element: HTMLElement | null) => {
      const previousElement = elementRef.current;
      unregisterRef.current?.();
      unregisterRef.current = null;
      elementRef.current = element;
      if (element != null) {
        unregisterRef.current = store.items.registerItemDOMElement(itemId, element, kind);
        store.interaction.handleItemMount(itemId, element);
      } else if (previousElement != null) {
        store.interaction.handleItemUnmount(itemId, previousElement);
      }
    },
    [store, itemId, kind],
  );

  const isGrid = store.grid != null;

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (elementRef.current != null) {
        store.grid?.warnAboutCells(itemId);
      }
    }, [store, itemId, hidden]);
    // Checked after the commit against the current items, which this render may not
    // have seen yet when the items and the children change together.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (selectors.itemMeta(store.state, itemId) == null) {
        const tree = getTreeNamespace(store);
        const part = ITEM_PARTS[kind][tree];
        error(
          `A <${tree}.${part}> has the itemId ${JSON.stringify(itemId)}, which is not in the ` +
            `\`items\` of <${tree}.Root>, so the tree can't show, focus or select it. ` +
            `Give each <${tree}.${part}> the id of an item in \`items\`: its \`id\` field, or ` +
            'what `getId` returns for it with `createItems()`.',
        );
      }
    }, [store, itemId, kind, hidden]);
  }

  // Restore focus when the focused row remounts. A `Tree.GroupTransition`
  // re-parenting a row on expand/collapse recreates its DOM node without a blur
  // that clears `focusedItemId`, so this effect runs on remount and puts focus back.
  React.useEffect(() => {
    const element = elementRef.current;
    if (!element || !focused) {
      return;
    }
    // Focus already lives inside this row (the row or a nested control such as
    // the inline label editor); re-focusing the row would steal it.
    if (contains(element, activeElement(ownerDocument(element)))) {
      return;
    }
    // Restore only when focus was dropped (body/null) or is elsewhere in the
    // tree; if the user moved focus out of the tree, leave it be.
    if (
      store.interaction.getFocusLocation(store.context.rootRef.current ?? element) !== 'outside'
    ) {
      // Suppress native focus scrolling so remounting a row doesn't scroll-jump;
      // the list's focus observer owns scroll-into-view.
      element.focus({ preventScroll: true });
    }
  }, [store, focused]);

  const state: TreeItemBaseState = {
    itemId,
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
    // A tree row otherwise derives its name from every descendant,
    // including control labels. Naming it from the item model keeps row
    // focus concise while each control retains its own accessible name.
    'aria-label': ariaLabel,
    'aria-expanded': expandable ? expanded : undefined,
    'aria-level': level,
    'aria-setsize': siblingsCount,
    'aria-posinset': posInSet,
    'aria-disabled': disabled || undefined,
    'aria-current': current ? 'page' : undefined,
    tabIndex: isDefaultFocusable ? 0 : -1,
    style: { [TreeItemCssVars.level]: level } as React.CSSProperties,
  };

  return {
    ref,
    state,
    props,
    selected,
    selectionSupported,
    hidden,
  };
}

/**
 * Base state shared by all tree item components.
 */
export interface TreeItemBaseState {
  /**
   * The id of the item.
   */
  itemId: TreeItemId;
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
   * Whether the item is highlighted: it has focus, or, in a tree grid, one of its controls does.
   */
  highlighted: boolean;
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
  /**
   * The level of the item in the tree hierarchy (1-based, matches aria-level).
   */
  level: number;
  /**
   * Whether the item is an exact match for the active filter.
   */
  filterMatch: boolean;
}

interface UseTreeItemParameters {
  store: TreeStore<any, any>;
  itemId: TreeItemId;
  /** The part the item renders as. Parts other than `Tree.Item` throw in a tree grid. */
  kind?: TreeItemKind | undefined;
}

interface UseTreeItemReturnValue {
  ref: React.RefCallback<HTMLElement>;
  state: TreeItemBaseState;
  props: React.HTMLAttributes<HTMLElement>;
  selected: boolean;
  selectionSupported: boolean;
  /** Whether the item renders nothing, because it's a plain child of the list and out of view. */
  hidden: boolean;
}
