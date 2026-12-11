import type * as React from 'react';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import { isElement } from '@floating-ui/utils/dom';
import { createGenericEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { MaybeBaseUIEvent } from '../../internals/types';
import { getHighlightReason } from '../../utils/getHighlightReason';
import { isVirtualPointerEvent, stopEvent } from '../../utils/popups/event';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import type { UseTypeaheadReturnValue } from '../../utils/popups/interactions/useTypeahead';
import type {
  TreeItemValue,
  TreeMultiple,
  TreeDefaultItem,
  TreeRootHighlightEventReason,
  TreeState,
} from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { isWithinInteractiveContent } from '../utils/isWithinInteractiveContent';
import { getItemKey, ITEM_KEY_ATTRIBUTE } from '../utils/itemKey';
import {
  getFirstNavigableChild,
  getFirstNavigableItem,
  getLastNavigableItem,
  getNextNavigableItem,
  getPreviousNavigableItem,
} from '../store/treeNavigation';

/** Where DOM focus sits relative to the tree container. */
export type FocusLocation = 'lost' | 'inside' | 'outside';

/** The part of the typeahead that the tree's key handler uses. */
type TreeTypeahead = Pick<UseTypeaheadReturnValue, 'onKeyDown' | 'endSession'>;

function isPrintableKey(key: string): boolean {
  return key.length === 1 && !!key.match(/\S/);
}

export class TreeInteractionPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /** The typeahead of the element with the tree role, which `useTreeRootProps` sets up. */
  private typeahead: TreeTypeahead | null = null;

  /** Whether a typeahead search is in progress, in which Space continues it. */
  private typing = false;

  private focusRecoveryCleanup: (() => void) | null = null;

  /** The items in view as `useVisibleItems` last rendered them. */
  private renderedVisibleItems: readonly unknown[] | null = null;

  /** A highlight reported once the items in view that contain the item render. */
  private pendingHighlight: {
    itemValue: TreeItemValue;
    reason: TreeRootHighlightEventReason;
    event: Event | undefined;
  } | null = null;

  private focusRecoveryFrame = AnimationFrame.create();

  private controlRecoveryFrame = AnimationFrame.create();

  /**
   * How the last press on a row started: with a touch, or from a mobile screen reader. A tap
   * from either adds or removes an item in opt-in mode, as they have no modifier keys.
   */
  private lastPress: 'touch' | 'virtual' | null = null;

  /** Whether the click a row is handling comes from Space or Enter. */
  private keyboardClick = false;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /**
   * Sets up store subscriptions for focus recovery when items are removed,
   * hidden, or become ineligible for focus.
   * Must be called from TreeStore.layoutMountEffect so it is re-subscribed after
   * React Strict Mode's unmount/remount cycle.
   */
  public setupFocusRecovery = () => {
    let previousState = this.store.state;

    this.focusRecoveryCleanup = this.store.subscribe((newState) => {
      const answeredItemId = this.store.focus.updateRequest(newState, previousState);
      this.recoverFocus(newState, previousState);
      previousState = newState;
      // Last, as focusing updates the state again.
      if (answeredItemId != null) {
        this.store.focus.focusItem(answeredItemId);
      }
    });
  };

  private recoverFocus(newState: TreeState<TItem>, previousState: TreeState<TItem>): void {
    const newMetaLookup = newState.itemMetaLookup;
    const previousMetaLookup = previousState.itemMetaLookup;

    const focusedId = newState.focusedItemValue;
    if (focusedId == null) {
      const lastFocusedId = newState.lastFocusedItemValue;
      if (lastFocusedId != null) {
        const removed =
          newMetaLookup[getItemKey(lastFocusedId)] == null &&
          previousMetaLookup[getItemKey(lastFocusedId)] != null;
        // Focus is outside the tree, so focus that comes back for the removed row goes
        // to the neighbor that would have taken it.
        if (removed) {
          this.store.set(
            'lastFocusedItemValue',
            this.getRemovedItemSuccessor(newState, previousState, lastFocusedId),
          );
        }
        if (
          selectors.isItemVisible(previousState, lastFocusedId) &&
          !selectors.isItemVisible(newState, lastFocusedId)
        ) {
          this.recoverFocusLeavingWithItem(lastFocusedId, removed);
        }
      }
      this.recoverFocusFromContainer(newState, previousState);
      return;
    }

    if (newMetaLookup[getItemKey(focusedId)] != null) {
      if (selectors.isItemVisible(newState, focusedId)) {
        // A focused row can become ineligible without leaving the collection:
        // its own disabled flag, an ancestor's flag, the root disabled state,
        // or `itemFocusableWhenDisabled` may change. Keep the roving tab stop
        // and DOM focus on a focusable row, or fall back to the tree container
        // when none remain.
        if (!selectors.canItemBeFocused(newState, focusedId)) {
          this.focusNavigableItemNear(newState, focusedId);
        }
        return;
      }

      // The filter hid the focused row: focus moves to the first match.
      if (selectors.isItemFilteredOut(newState, focusedId)) {
        const rootElement = this.store.context.rootRef.current;
        // A filter input commonly lives outside the tree. Its focus must not
        // be stolen merely because the tree's logical focused item vanished.
        if (rootElement != null && this.getFocusLocation(rootElement) !== 'outside') {
          const target =
            this.store.filtering?.getFocusableMatch(newState, 'first') ??
            getFirstNavigableItem(newState);
          if (target == null) {
            this.releaseFocusToRoot(true);
          } else {
            this.scheduleFocusRecovery((_rootElement, focusLocation) => {
              if (focusLocation !== 'outside') {
                this.store.focus.focusItem(target);
              }
            });
          }
        }
        return;
      }

      // A collapse hid the focused row (an ancestor collapsed), filtered or not.
      // It stays in the collection, so the removal recovery below won't fire,
      // but its row unmounts once the group animation ends and focus falls to
      // <body>. Move focus to the collapsed ancestor, per the ARIA tree pattern.
      // The nearest visible ancestor is the shallowest collapsed one
      // (`ancestorValues` is root-first): everything above it is expanded.
      const target =
        selectors
          .ancestorValues(newState, focusedId)
          .find((ancestorId) => !selectors.isItemExpanded(newState, ancestorId)) ?? null;
      if (target == null) {
        return;
      }
      if (selectors.canItemBeFocused(newState, target)) {
        this.focusRecoveryTarget(target);
      } else {
        this.focusNavigableItemNear(newState, target);
      }
      return;
    }

    // An earlier update removed the focused item and already chose its neighbor.
    if (newMetaLookup === previousMetaLookup || previousMetaLookup[getItemKey(focusedId)] == null) {
      return;
    }

    const itemToFocusId = this.getRemovedItemSuccessor(newState, previousState, focusedId);
    if (itemToFocusId == null) {
      this.releaseFocusToRoot(true);
      return;
    }
    this.scheduleFocusRecovery((rootElement, focusLocation) => {
      // If another element on the page already has focus, don't steal it.
      // This happens e.g. when an item is moved to a different tree.
      if (focusLocation !== 'lost' && activeElement(ownerDocument(rootElement)) !== rootElement) {
        return;
      }
      const state = this.store.state;
      const target = selectors.isItemFocusTarget(state, itemToFocusId)
        ? itemToFocusId
        : getFirstNavigableItem(state);
      if (target != null) {
        this.store.focus.focusItem(target);
      } else {
        this.clearFocusedItem();
        rootElement.focus({ preventScroll: true });
      }
    });
  }

  /**
   * Puts focus back in the tree when the row that had it last leaves the view and
   * takes the focus with it. Focus was outside the tree, such as in a menu opened
   * from one of the row's controls: the menu unmounts with the row, so it can't
   * return focus to its trigger, and focus would fall to `<body>`. Or the row kept
   * DOM focus while the window was in the background, whose blur left the tree
   * without a focused row.
   */
  private recoverFocusLeavingWithItem(itemValue: TreeItemValue, removed: boolean): void {
    const rootElement = this.store.context.rootRef.current;
    if (rootElement == null) {
      return;
    }
    // Read before the row unmounts.
    const rowElement = this.store.items.getItemDOMElement(itemValue);
    const isHeldByRow = () =>
      rowElement != null && contains(rowElement, activeElement(ownerDocument(rowElement)));
    const heldByRow = isHeldByRow();
    // Focus already lost before this update, or elsewhere in the tree, didn't leave with the row.
    if (this.getFocusLocation(rootElement) !== 'outside' && !heldByRow) {
      return;
    }
    this.scheduleFocusRecovery((root, location) => {
      // Focus that moved elsewhere, such as back to a trigger outside the tree, stays
      // there. A row that a collapse animates out still holds it.
      if (location !== 'lost' && !(heldByRow && isHeldByRow())) {
        return;
      }
      const state = this.store.state;
      // As for a focused row, a collapse hands focus to the shallowest collapsed ancestor.
      const ancestor =
        removed || selectors.isItemFilteredOut(state, itemValue)
          ? null
          : (selectors
              .ancestorValues(state, itemValue)
              .find((ancestorId) => !selectors.isItemExpanded(state, ancestorId)) ?? null);
      const lastFocusedId = state.lastFocusedItemValue;
      if (ancestor != null && selectors.isItemFocusTarget(state, ancestor)) {
        this.store.focus.focusItem(ancestor);
      } else if (lastFocusedId != null && selectors.isItemFocusTarget(state, lastFocusedId)) {
        this.store.focus.focusItem(lastFocusedId);
      } else if (!this.store.focus.focusTabStop()) {
        root.focus({ preventScroll: true });
      }
    });
  }

  /** Focuses the closest row that can take focus from the visible row `itemValue`, or the tree container when none can. */
  private focusNavigableItemNear(state: TreeState<TItem>, itemValue: TreeItemValue): void {
    const target =
      getNextNavigableItem(state, itemValue) ??
      getPreviousNavigableItem(state, itemValue) ??
      getFirstNavigableItem(state);
    if (target != null) {
      this.focusRecoveryTarget(target);
    } else {
      this.releaseFocusToRoot(false);
    }
  }

  /** The closest row that is still a focus target after `itemValue` was removed. */
  private getRemovedItemSuccessor(
    newState: TreeState<TItem>,
    previousState: TreeState<TItem>,
    itemValue: TreeItemValue,
  ): TreeItemValue | null {
    const findNeighbor = (
      step: (state: TreeState<TItem>, id: TreeItemValue) => TreeItemValue | null,
    ) => {
      let probe = step(previousState, itemValue);
      while (probe != null && !selectors.isItemFocusTarget(newState, probe)) {
        probe = step(previousState, probe);
      }
      return probe;
    };
    return (
      findNeighbor(getNextNavigableItem) ??
      findNeighbor(getPreviousNavigableItem) ??
      getFirstNavigableItem(newState)
    );
  }

  /**
   * Hands focus to the tab stop row once the tree container holding focus gets
   * one, such as when rows arrive in an empty tree. The container then leaves
   * the tab order, so the browser would drop its focus, and keys pressed on it
   * would reach no row.
   */
  private recoverFocusFromContainer(
    newState: TreeState<TItem>,
    previousState: TreeState<TItem>,
  ): void {
    const rootElement = this.store.context.rootRef.current;
    if (
      rootElement == null ||
      activeElement(ownerDocument(rootElement)) !== rootElement ||
      selectors.tabbableItemValue(previousState) != null ||
      selectors.tabbableItemValue(newState) == null
    ) {
      return;
    }
    this.scheduleFocusRecovery((root, focusLocation) => {
      const target = selectors.tabbableItemValue(this.store.state);
      if (
        target != null &&
        (focusLocation === 'lost' || activeElement(ownerDocument(root)) === root)
      ) {
        this.store.focus.focusItem(target);
      }
    });
  }

  /** Clears the focused item, and reports that no row is highlighted when one was. */
  private clearFocusedItem(): void {
    if (this.store.state.focusedItemValue == null) {
      return;
    }
    this.store.set('focusedItemValue', null);
    this.reportHighlight(undefined, REASONS.none);
  }

  /** Calls `onItemHighlighted` with the index of the item among the items in view. */
  public reportHighlight(
    itemValue: TreeItemValue | undefined,
    reason: TreeRootHighlightEventReason,
    event?: Event,
  ): void {
    // The app scrolls with the item count it rendered, so when the items in view changed since,
    // such as when the same handler expanded an item, the index waits for them to render.
    const state = this.store.state;
    if (
      itemValue !== undefined &&
      selectors.rendersVisibleItems(state) &&
      selectors.visibleItemModels(state) !== this.renderedVisibleItems
    ) {
      this.pendingHighlight = { itemValue, reason, event };
      return;
    }
    this.pendingHighlight = null;
    const index = itemValue === undefined ? -1 : selectors.flatListIndex(state, itemValue);
    this.store.context.onItemHighlighted?.(
      itemValue,
      createGenericEventDetails(reason, event, { index }),
    );
  }

  /**
   * Clears the focused item once no row can take focus, and moves DOM focus to
   * the tree container on the next frame unless it is outside the tree, or,
   * with `onlyWhenLost`, anywhere at all.
   */
  private releaseFocusToRoot(onlyWhenLost: boolean): void {
    this.clearFocusedItem();
    this.scheduleFocusRecovery((rootElement, focusLocation) => {
      if (onlyWhenLost ? focusLocation === 'lost' : focusLocation !== 'outside') {
        rootElement.focus({ preventScroll: true });
      }
    });
  }

  /**
   * Focuses the row recovery chose. When the update that triggered the recovery
   * also added that row, it is focused once React has rendered it.
   */
  private focusRecoveryTarget(itemValue: TreeItemValue): void {
    if (this.store.items.getItemDOMElement(itemValue) != null) {
      this.store.focus.focusItem(itemValue);
      return;
    }
    this.scheduleFocusRecovery((_rootElement, focusLocation) => {
      if (focusLocation !== 'outside') {
        this.store.focus.focusItem(itemValue);
      }
    });
  }

  /** Where DOM focus is relative to the tree root. */
  public getFocusLocation(rootElement: HTMLElement): FocusLocation {
    const doc = ownerDocument(rootElement);
    const active = activeElement(doc);
    if (active == null || active === doc.body) {
      return 'lost';
    }
    return contains(rootElement, active) ? 'inside' : 'outside';
  }

  /**
   * Runs `callback` on the next frame, once React has committed the rows the
   * recovery targets. Rapid successive changes keep only the latest callback so
   * no orphaned frame focuses a stale candidate.
   */
  private scheduleFocusRecovery(
    callback: (rootElement: HTMLElement, focusLocation: FocusLocation) => void,
    frame = this.focusRecoveryFrame,
  ): void {
    frame.request(() => {
      const rootElement = this.store.context.rootRef.current;
      if (rootElement != null) {
        callback(rootElement, this.getFocusLocation(rootElement));
      }
    });
  }

  public cleanupFocusRecovery = () => {
    this.focusRecoveryCleanup?.();
    this.focusRecoveryCleanup = null;
    this.store.focus.reset();
    this.pendingHighlight = null;
    this.focusRecoveryFrame.cancel();
    this.controlRecoveryFrame.cancel();
  };

  /**
   * Moves focus back to the item once a focused control has left the DOM,
   * unless something else took focus in the meantime. `recover` moves it
   * elsewhere in the row first, such as to what replaced the control, and
   * returns whether it did. Focus never goes back into a row that can't take it.
   */
  public recoverFocusFromRemovedControl(itemValue: TreeItemValue, recover?: () => boolean) {
    this.scheduleFocusRecovery((_rootElement, focusLocation) => {
      // Leave focus alone when something already took it deliberately.
      if (focusLocation === 'lost' && selectors.canItemBeFocused(this.store.state, itemValue)) {
        if (!recover?.()) {
          this.store.focus.focusItem(itemValue);
        }
      }
    }, this.controlRecoveryFrame);
  }

  /** Called once `useVisibleItems` committed the items in view, and the app's refs are set. */
  public handleVisibleItemsCommit(visibleItems: readonly unknown[]): void {
    this.renderedVisibleItems = visibleItems;
    const pending = this.pendingHighlight;
    if (pending == null || visibleItems !== selectors.visibleItemModels(this.store.state)) {
      return;
    }
    this.pendingHighlight = null;
    if (this.store.state.focusedItemValue === pending.itemValue) {
      this.reportHighlight(pending.itemValue, pending.reason, pending.event);
    }
  }

  /** Gives the tree the typeahead that its key handler sends typed keys to. */
  public registerTypeahead(typeahead: TreeTypeahead) {
    this.typeahead = typeahead;
    return () => {
      if (this.typeahead === typeahead) {
        this.typeahead = null;
        this.typing = false;
      }
    };
  }

  /** Called by the typeahead as a search starts and ends. */
  public readonly setTyping = (typing: boolean) => {
    this.typing = typing;
  };

  /** Focuses the row in view at `index`, which the typed keys matched. */
  public readonly handleTypeaheadMatch = (index: number, event: React.KeyboardEvent) => {
    // The key did something, so it doesn't also trigger a shortcut outside the tree.
    stopEvent(event);
    const itemValue = selectors.flatList(this.store.state)[index];
    this.store.focus.focusItem(itemValue, event.nativeEvent);
    // A held Shift types an uppercase letter here, so the selection still follows.
    if (this.store.state.multiple === 'opt-in') {
      this.store.selection.moveTo(itemValue, REASONS.listNavigation, event.nativeEvent);
    }
  };

  private handleKeyDown(event: React.KeyboardEvent, itemValue: TreeItemValue) {
    this.store.focus.handleKeyDown(event);
    const ctrlPressed = event.ctrlKey || event.metaKey;
    const key = event.key;
    const { multiple } = this.store.state;
    const mac = platform.os.mac;
    // With multiple selection, Option+Space toggles the focused item on macOS, which
    // reserves Ctrl+Space and Cmd+Space. Option+Space types a non-breaking space, so
    // the physical key is matched.
    const macToggle =
      mac &&
      multiple !== false &&
      event.altKey &&
      !ctrlPressed &&
      event.nativeEvent.code === 'Space';
    const verticalArrow = key === 'ArrowDown' || key === 'ArrowUp';
    // With `multiple="opt-in"`, Ctrl+Arrow moves focus without moving the selection.
    // macOS reserves Ctrl+Arrow, so Option+Arrow does it there.
    const moveFocusOnly =
      verticalArrow &&
      multiple === 'opt-in' &&
      !event.shiftKey &&
      (mac ? event.altKey && !ctrlPressed : ctrlPressed && !event.altKey);
    // Alt on any key, and Ctrl/Cmd on an arrow, are left to the browser unless
    // they make one of the gestures above.
    const arrow = verticalArrow || key === 'ArrowLeft' || key === 'ArrowRight';
    if (!moveFocusOnly && ((event.altKey && !macToggle) || (ctrlPressed && arrow))) {
      return;
    }
    const isRtl = this.store.state.direction === 'rtl';
    const expandKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const collapseKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    // Ignore OS key auto-repeat for the activation keys so holding Space/Enter
    // doesn't rapidly re-toggle selection or expansion. Navigation keys (arrows,
    // typeahead) are intentionally left repeatable below.
    if (event.repeat && (key === ' ' || key === 'Enter' || macToggle)) {
      event.preventDefault();
      return;
    }

    // Select the item when pressing "Space" — unless a typeahead is in progress,
    // where an unmodified Space belongs to a multi-word label ("New Folder") and
    // falls through to the typeahead branch below. Ctrl+Space, and Shift+Space with
    // multiple selection, never type.
    const modifiedSpace = ctrlPressed || (event.shiftKey && multiple !== false);
    if (macToggle || (key === ' ' && (modifiedSpace || !this.typing))) {
      this.activateItem(itemValue, event, ctrlPressed, macToggle);
      // Even on an item that can't be selected, so the page doesn't scroll.
      event.preventDefault();
    } else if (
      key === 'Enter' &&
      // As on a button, a keydown whose default was prevented does nothing.
      !event.defaultPrevented
    ) {
      if (
        this.store.expansion.toggleItemExpansion(itemValue, REASONS.itemPress, event.nativeEvent)
      ) {
        event.preventDefault();
        this.revealHeldItem(itemValue, event);
      } else if (
        !this.activateItem(itemValue, event, ctrlPressed) &&
        !selectors.isItemDisabled(this.store.state, itemValue) &&
        this.store.items.hasRendered(itemValue)
      ) {
        // Without another action, Enter follows the item's link, as on a link
        // that has focus itself, with the modifiers held. A disabled item doesn't forward it,
        // nor does a row that never rendered, whose link the user hasn't seen.
        this.actOnCells(itemValue, event, () => {
          const link = this.store.grid?.getLink(itemValue);
          if (link != null) {
            event.preventDefault();
            dispatchClickWithModifiers(link, event);
          }
        });
      }
    } else if (verticalArrow) {
      event.preventDefault();
      const targetItem = (key === 'ArrowDown' ? getNextNavigableItem : getPreviousNavigableItem)(
        this.store.state,
        itemValue,
      );
      if (targetItem != null) {
        this.navigateTo(targetItem, event);
        // Shift extends the range from the item focus left.
        if (multiple && event.shiftKey) {
          this.store.selection.extendTo(
            targetItem,
            itemValue,
            REASONS.listNavigation,
            event.nativeEvent,
          );
        }
      }
    } else if (key === expandKey) {
      const expanded = selectors.isItemExpanded(this.store.state, itemValue);
      if (!expanded && this.store.expansion.canToggleItemExpansion(itemValue)) {
        this.store.expansion.setItemExpansion(
          itemValue,
          true,
          REASONS.listNavigation,
          event.nativeEvent,
        );
        this.revealHeldItem(itemValue, event);
      } else {
        this.actOnCells(itemValue, event, () => {
          if (
            !this.store.grid?.focusFirstCell(itemValue) &&
            selectors.isItemExpanded(this.store.state, itemValue)
          ) {
            const firstFocusableChild = getFirstNavigableChild(this.store.state, itemValue);
            if (firstFocusableChild != null) {
              this.navigateTo(firstFocusableChild, event);
            }
          }
        });
      }
      event.preventDefault();
    } else if (key === collapseKey) {
      if (
        this.store.expansion.canToggleItemExpansion(itemValue) &&
        selectors.isItemExpanded(this.store.state, itemValue)
      ) {
        this.store.expansion.setItemExpansion(
          itemValue,
          false,
          REASONS.listNavigation,
          event.nativeEvent,
        );
        this.revealHeldItem(itemValue, event);
      } else {
        const parent = selectors.itemParentValue(this.store.state, itemValue);
        if (parent != null) {
          this.navigateTo(parent, event);
        }
      }
      event.preventDefault();
    } else if (key === 'Home' || key === 'End') {
      const edgeItem = (key === 'Home' ? getFirstNavigableItem : getLastNavigableItem)(
        this.store.state,
      );
      if (edgeItem != null) {
        // The range skips the rows that can't be selected, the focused one included.
        if (!this.store.state.disabled && multiple && ctrlPressed && event.shiftKey) {
          this.store.selection.selectRangeTo(
            itemValue,
            edgeItem,
            REASONS.listNavigation,
            event.nativeEvent,
          );
        }
        this.navigateTo(edgeItem, event);
      }
      event.preventDefault();
    } else if ((key === 'PageDown' || key === 'PageUp') && !ctrlPressed && !event.shiftKey) {
      // Moves by as many rows as the scroll container shows, stopping at the
      // first or last row.
      const pageSize = this.store.items.getPageSize(itemValue);
      if (pageSize > 0) {
        const step = key === 'PageDown' ? getNextNavigableItem : getPreviousNavigableItem;
        let targetItem = itemValue;
        for (let i = 0; i < pageSize; i += 1) {
          const nextItem = step(this.store.state, targetItem);
          if (nextItem == null) {
            break;
          }
          targetItem = nextItem;
        }
        this.navigateTo(targetItem, event);
        event.preventDefault();
      }
    } else if (key === '*') {
      this.store.expansion.expandAllSiblings(itemValue, REASONS.listNavigation, event.nativeEvent);
      this.revealHeldItem(itemValue, event);
      event.preventDefault();
    } else if (
      ctrlPressed &&
      multiple &&
      // On a layout without Latin letters, the key in the position of A selects everything.
      (key === 'a' || key === 'A' || (event.nativeEvent.code === 'KeyA' && !/^[a-z]$/i.test(key)))
    ) {
      this.store.selection.selectAll(REASONS.listNavigation, event.nativeEvent);
      event.preventDefault();
    }

    // A held Shift (used to type uppercase letters) must not disqualify a
    // printable-character keypress. Only real modifier combos (ctrl/meta, and
    // alt which is handled at the top of this method) are excluded.
    //
    // A Space reaches here only mid-query, where it is the separator in a
    // multi-word label ("New Folder"); an idle Space was taken as selection above.
    else if (!ctrlPressed && (isPrintableKey(key) || key === ' ')) {
      // With a filter input, typing on a row continues the query instead: focus
      // moves before the key's default action, which then types into the input.
      if (isPrintableKey(key) && this.store.filtering?.focusInput()) {
        return;
      }
      this.typeahead?.onKeyDown(event);
    }
  }

  /**
   * Selects the item with Space or Enter, and returns whether it can be selected. As
   * on a button, a keydown whose default was prevented doesn't activate it.
   */
  private activateItem(
    itemValue: TreeItemValue,
    event: React.KeyboardEvent,
    ctrlPressed: boolean,
    macToggle = false,
  ) {
    if (!selectors.canItemBeSelected(this.store.state, itemValue)) {
      return false;
    }
    if (event.defaultPrevented) {
      return true;
    }
    event.preventDefault();
    const element = this.store.items.getItemDOMElement(itemValue);
    // While the list holds focus for a row that isn't rendered, the key acts on the item
    // directly, as in Listbox: the row's handlers don't run. Handle the key on the list to
    // opt out.
    if (element == null) {
      this.store.selection.press(
        itemValue,
        { shiftKey: event.shiftKey, ctrlKey: ctrlPressed || macToggle },
        REASONS.itemPress,
        event.nativeEvent,
      );
      this.revealHeldItem(itemValue, event);
      return true;
    }
    // Otherwise the key presses the row through its click, as on a button, so the
    // item's `onClick` runs first and can call `preventBaseUIHandler()`. Option+Space
    // toggles the row like a Cmd+click.
    this.keyboardClick = true;
    try {
      dispatchClickWithModifiers(
        element,
        macToggle
          ? { shiftKey: event.shiftKey, ctrlKey: false, altKey: event.altKey, metaKey: true }
          : event,
      );
    } finally {
      this.keyboardClick = false;
    }
    return true;
  }

  /**
   * Reports the item again after a key acted on it while the list holds focus for its row,
   * which isn't rendered, so a virtualized list scrolls it back into view. The row then takes
   * focus, and the user hears its new state.
   */
  private revealHeldItem(itemValue: TreeItemValue, event: React.KeyboardEvent) {
    if (this.store.items.getItemDOMElement(itemValue) == null) {
      this.store.focus.focusItem(itemValue, event.nativeEvent);
    }
  }

  /**
   * Runs `action`, which reaches the cells of a row. They register as the row
   * renders, so for a row that isn't rendered, it runs once the row renders.
   */
  private actOnCells(itemValue: TreeItemValue, event: React.KeyboardEvent, action: () => void) {
    if (this.store.grid != null && this.store.items.getItemDOMElement(itemValue) == null) {
      event.preventDefault();
      this.store.focus.focusItem(itemValue, event.nativeEvent, action);
    } else {
      action();
    }
  }

  /**
   * Moves focus to an item the keyboard navigated to, and the selection with it.
   * `focusInRow` focuses an element of the row instead, such as a cell, and returns whether
   * it did. For a row that isn't rendered, it runs once the row renders and takes focus.
   */
  public navigateTo(
    itemValue: TreeItemValue,
    event: React.KeyboardEvent,
    focusInRow?: (cause?: Event) => boolean,
  ) {
    // A navigation key ends the search, so Space selects the row it reaches.
    this.typeahead?.endSession();
    this.store.focus.focusItem(itemValue, event.nativeEvent, focusInRow);
    this.moveSelectionWithFocus(itemValue, event);
  }

  /**
   * Moves the selection to an item the keyboard moved focus to, with `multiple="opt-in"`,
   * unless a modifier asked to move focus only.
   */
  private moveSelectionWithFocus(itemValue: TreeItemValue, event: React.KeyboardEvent) {
    const ctrlPressed = event.ctrlKey || event.metaKey;
    if (
      this.store.state.multiple === 'opt-in' &&
      !event.shiftKey &&
      !ctrlPressed &&
      !event.altKey
    ) {
      this.store.selection.moveTo(itemValue, REASONS.listNavigation, event.nativeEvent);
    }
  }

  private getItemIdFromEvent(event: React.SyntheticEvent): TreeItemValue | null {
    const itemKey = (event.currentTarget as HTMLElement).getAttribute(ITEM_KEY_ATTRIBUTE);
    if (itemKey == null) {
      return null;
    }
    return selectors.itemMetaLookup(this.store.state)[itemKey]?.value ?? null;
  }

  /**
   * Whether the event comes from interactive content of the row, such as the cell of a
   * control, which owns it: it doesn't select, expand, or sort the item.
   */
  private isEventFromInteractiveDescendant(event: React.SyntheticEvent): boolean {
    const target = getTarget(event.nativeEvent);
    return (
      isElement(target) &&
      isWithinInteractiveContent(
        target,
        event.currentTarget as Element,
        (node) => this.store.grid?.ownsEvents(node) === true,
      )
    );
  }

  /**
   * Whether the event bubbled through the row from content rendered outside it,
   * such as a portaled popup, which the row doesn't own.
   */
  private isEventFromOutsideItem(event: React.SyntheticEvent): boolean {
    const target = getTarget(event.nativeEvent);
    return isElement(target) && !contains(event.currentTarget as Element, target);
  }

  private readonly handleItemFocus = (event: React.FocusEvent) => {
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue == null || this.isEventFromOutsideItem(event)) {
      return;
    }
    const cause = this.store.focus.handleRowFocus(event);
    if (cause == null) {
      return;
    }
    const target = getTarget(event.nativeEvent);
    if (isElement(target) && this.store.grid?.handleFocus(target)) {
      // The grid passed focus on.
      return;
    }

    if (
      selectors.canItemBeFocused(this.store.state, itemValue) &&
      this.store.state.focusedItemValue !== itemValue
    ) {
      this.store.set('focusedItemValue', itemValue);
      this.reportHighlight(itemValue, getHighlightReason(cause), cause);
    }
  };

  private readonly handleItemMouseDown = (event: React.MouseEvent) => {
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue == null || this.isEventFromOutsideItem(event)) {
      return;
    }
    const itemDisabled = selectors.isItemDisabled(this.store.state, itemValue);

    // `mousedown` fires before the native focus event, so record the press
    // here. Setting it in `onClick` (which runs after focus) would be too late
    // for `onItemHighlighted`. Native focus on a nested Tree control bubbles
    // through the row too.
    //
    // Not for a disabled row: the press below is `preventDefault`ed, so no focus
    // follows it, and the latched press would then be read by whatever moved
    // focus next — tabbing to another row reported `pointer`.
    if (!itemDisabled) {
      this.store.focus.recordPress(event.nativeEvent);
    }

    const fromInteractiveDescendant = this.isEventFromInteractiveDescendant(event);
    // The tree can't track focus inside a row that can't be focused, so a press
    // focuses nothing in it, not even a control that stays focusable while disabled.
    if (itemDisabled && !selectors.canItemBeFocused(this.store.state, itemValue)) {
      event.preventDefault();
    }
    // The control, or the label editor's input, owns its press, such as a
    // shift-click selecting text.
    if (fromInteractiveDescendant) {
      return;
    }

    const hasModifier = event.shiftKey || event.ctrlKey || event.metaKey;

    // Prevent text selection when using modifier keys for multi-select.
    // Also prevent default for disabled items to avoid browser focus.
    if (hasModifier || itemDisabled) {
      event.preventDefault();
    }

    // preventDefault above blocks the browser's native focus, so a modifier press
    // focuses the row itself, as a plain press would. A disabled row takes no
    // focus from a press, with or without a modifier.
    if (hasModifier && !itemDisabled) {
      const rootElement = this.store.context.rootRef.current;
      if (rootElement != null) {
        const active = activeElement(ownerDocument(rootElement));
        const itemElement = this.store.items.getItemDOMElement(itemValue);
        if (active !== itemElement) {
          (itemElement ?? rootElement).focus();
        }
      }
    }
  };

  public readonly rootEventHandlers = {
    onBlur: (event: React.FocusEvent) => {
      // Check if focus moved outside the tree entirely. The tab stop goes back to the
      // first selected row, or the first row, where focus returns when it comes back in.
      const rootElement = this.store.context.rootRef.current;
      if (rootElement && !contains(rootElement, event.relatedTarget as Element)) {
        // Typing after coming back starts a new search, and a row that renders
        // later doesn't pull focus back in.
        this.typeahead?.endSession();
        this.store.focus.dropRequest();
        const focusedItemValue = this.store.state.focusedItemValue;
        const target = getTarget(event.nativeEvent);
        if (focusedItemValue != null && isElement(target)) {
          this.store.grid?.handleFocusLeave(focusedItemValue, target);
        }
        this.store.update({
          focusedItemValue: null,
          lastFocusedItemValue: focusedItemValue ?? this.store.state.lastFocusedItemValue,
        });
        if (focusedItemValue != null) {
          this.reportHighlight(undefined, REASONS.none, event.nativeEvent);
        }
      }
    },
    onKeyDown: (event: MaybeBaseUIEvent<React.KeyboardEvent>) => {
      // A row or control handler that calls `preventBaseUIHandler()` opts out of
      // the tree's handling, which is delegated to the root.
      if (event.baseUIHandlerPrevented) {
        return;
      }
      const target = getTarget(event.nativeEvent);
      if (
        !isElement(target) ||
        this.handleExpansionAction(event, target) ||
        this.store.grid?.handleTabKeyDown(event, target)
      ) {
        return;
      }
      // The list holds focus for a row that isn't rendered, so it takes the row's keys.
      // After a press on the list, nothing is highlighted, and the keys start from the tab stop.
      const onList = target === event.currentTarget;
      const focusedId =
        this.store.state.focusedItemValue ??
        (onList ? selectors.tabbableItemValue(this.store.state) : null);
      if (focusedId == null) {
        return;
      }
      const itemElement = this.store.items.getItemDOMElement(focusedId);
      if (target === itemElement || onList) {
        this.handleKeyDown(event, focusedId);
        return;
      }
      // In a grid, the cells share the row's navigation keys. Anything else, such as
      // popups rendered from the row, keeps all of its keys.
      if (
        itemElement != null &&
        contains(itemElement, target) &&
        this.store.grid?.handleCellKeyDown(event, focusedId, itemElement, target)
      ) {
        this.handleKeyDown(event, focusedId);
      }
    },
  };

  /**
   * Handles the Expand and Collapse actions of TalkBack, which Chrome sends to a row as
   * an Arrow Right or Arrow Left key press without focusing it, whatever the text
   * direction. A key press from a keyboard goes to the focused element, so one on a
   * row that doesn't have focus is such an action. On the focused row, the two can't
   * be told apart, so the keys follow the text direction there.
   */
  private handleExpansionAction(event: React.KeyboardEvent, target: Element): boolean {
    if (
      (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return false;
    }
    const itemKey = target.getAttribute(ITEM_KEY_ATTRIBUTE);
    if (itemKey == null || target === activeElement(ownerDocument(target))) {
      return false;
    }
    const itemValue = selectors.itemMetaLookup(this.store.state)[itemKey]?.value;
    // A nested tree's row is handled by its own root.
    if (itemValue == null || this.store.items.getItemDOMElement(itemValue) !== target) {
      return false;
    }
    event.preventDefault();
    const expand = event.key === 'ArrowRight';
    if (
      this.store.expansion.canToggleItemExpansion(itemValue) &&
      selectors.isItemExpanded(this.store.state, itemValue) !== expand
    ) {
      this.store.expansion.setItemExpansion(
        itemValue,
        expand,
        REASONS.listNavigation,
        event.nativeEvent,
      );
    }
    // Focus follows the screen reader to the row, unless it is outside the tree, such
    // as in a filter input.
    const rootElement = this.store.context.rootRef.current;
    if (rootElement != null && this.getFocusLocation(rootElement) !== 'outside') {
      this.store.focus.focusItem(itemValue, event.nativeEvent);
    }
    return true;
  }

  private readonly handleItemPointerDown = (event: React.PointerEvent): void => {
    // A double tap with TalkBack or VoiceOver on iOS presses the row with a pointer that has no
    // size or pressure. Desktop screen readers press the same way, but their users can use
    // Ctrl+Space or Option+Space, so their presses act as clicks, as in Listbox.
    if ((platform.os.android || platform.os.ios) && isVirtualPointerEvent(event.nativeEvent)) {
      this.lastPress = 'virtual';
    } else {
      this.lastPress = event.pointerType === 'touch' ? 'touch' : null;
    }
    // A press ends the search, so Space selects the row it reaches. Not on `mousedown`,
    // which a press on the expansion trigger cancels.
    this.typeahead?.endSession();
  };

  private readonly handleItemPointerCancel = (): void => {
    this.lastPress = null;
  };

  private readonly handleItemClick = (event: React.MouseEvent): void => {
    // A touch tap is a click made by a pointer (`detail` counts its presses) after a touch
    // press, or the click that follows a mobile screen reader's press. A click from the
    // keyboard or a desktop screen reader isn't one.
    const touch =
      !this.keyboardClick &&
      (this.lastPress === 'virtual' || (this.lastPress === 'touch' && event.detail > 0));
    this.lastPress = null;
    if (this.isEventFromOutsideItem(event) || this.isEventFromInteractiveDescendant(event)) {
      return;
    }
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue == null) {
      return;
    }
    const { multiple } = this.store.state;
    const ctrlKey = event.ctrlKey || event.metaKey;
    const pressed = this.store.selection.press(
      itemValue,
      { shiftKey: event.shiftKey, ctrlKey, touch },
      REASONS.itemPress,
      event.nativeEvent,
    );
    // A Shift or Ctrl/Cmd click edits the selection without also expanding the item.
    if (pressed && multiple && (event.shiftKey || ctrlKey)) {
      return;
    }

    // The second click of a double-click must not toggle the row straight back.
    // Space only selects, and Enter tried to expand before it clicked.
    if (this.store.state.expandOnClick && event.detail <= 1 && !this.keyboardClick) {
      this.store.expansion.toggleItemExpansion(itemValue, REASONS.itemPress, event.nativeEvent);
    }
  };

  /**
   * Tells the grid which row rendered a popup whose keys bubble through it, as React events
   * do through portals, so Tab in it moves on from that row.
   */
  private readonly handleItemKeyDown = (event: React.KeyboardEvent) => {
    const itemValue = this.getItemIdFromEvent(event);
    if (itemValue != null && this.store.grid != null && this.isEventFromOutsideItem(event)) {
      this.store.grid.handlePopupKeyDown(event.nativeEvent, itemValue);
    }
  };

  public readonly itemEventHandlers = {
    onKeyDown: this.handleItemKeyDown,
    onMouseDown: this.handleItemMouseDown,
    onPointerDown: this.handleItemPointerDown,
    onPointerCancel: this.handleItemPointerCancel,
    onClick: this.handleItemClick,
    onFocus: this.handleItemFocus,
  };
}
