'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { fastObjectShallowCompare } from '@base-ui/utils/fastObjectShallowCompare';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { error } from '@base-ui/utils/error';
import type { TreeItemValue, TreeState } from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import * as TreeItemCssVars from '../item/TreeItemCssVars';
import { TreeRowsContext } from '../list/TreeRowsContext';

/**
 * State and DOM registration for TreeItem.
 *
 * Handles:
 * - Subscribing to shared store selectors.
 * - Computing shared element props (role, aria-expanded, tabIndex, etc.).
 */
export function useTreeItem(parameters: UseTreeItemParameters): UseTreeItemReturnValue {
  const { store, itemValue, checkedUnselected } = parameters;
  // A function child only renders the rows in view, or animating out of it.
  // Plain children render every item, so each one hides itself out of view.
  const renderedByList = React.useContext(TreeRowsContext) === store;
  // Keep one snapshot per row instead of nesting memoized selectors. Store
  // notifications still check the values, but unchanged rows retain their snapshot.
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
    let previous: ReturnType<typeof readState> | undefined;
    return (state: TreeState) => {
      if (state === previousState) {
        return previous!;
      }
      previousState = state;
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
        unregisterRef.current = store.items.registerItemDOMElement(itemValue, element);
        store.interaction.handleItemMount(itemValue, element);
        // The ref of the row attaches after the ones of its cells.
        store.grid?.handleRowMount(itemValue);
      } else if (previousElement != null) {
        store.interaction.handleItemUnmount(itemValue, previousElement);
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

  // Restore focus when the focused row remounts. A `Tree.GroupTransition`
  // re-parenting a row on expand/collapse recreates its DOM node without a blur
  // that clears `focusedItemValue`, so this effect runs on remount and puts focus back.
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
    // Per WAI-ARIA, when selection is supported, all focusable rows must have
    // aria-selected set to true or false — a disabled row included, and a
    // *selected* disabled row above all. Only a row that cannot be selected at all
    // (`isItemSelectionDisabled`) omits it.
    // A checked item is announced as selected, as a press on it would deselect it.
    // A partly checked item is announced as not selected, on purpose: exposing that mixed state
    // (`aria-checked="mixed"`) is out of scope for simplicity, so only its checkbox shows it.
    'aria-selected': selectionSupported ? selected || checkedUnselected : undefined,
    // A tree row otherwise derives its name from every descendant,
    // including control labels. Naming it from the item model keeps row
    // focus concise while each control retains its own accessible name.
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

/**
 * Base state shared by all tree item components.
 */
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
  /**
   * Whether a `Tree.Checkbox` of the row shows the item checked while the selection doesn't
   * hold it, as a parent whose descendants are all selected.
   */
  checkedUnselected: boolean;
}

interface UseTreeItemReturnValue {
  ref: React.RefCallback<HTMLElement>;
  state: TreeItemBaseState;
  props: React.HTMLAttributes<HTMLElement>;
  selected: boolean;
  /** Whether the item renders nothing, because it's a plain child of the list and out of view. */
  hidden: boolean;
}
