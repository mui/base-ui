import type * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { isElement, isHTMLElement } from '@floating-ui/utils/dom';
import { createGenericEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { getHighlightReason } from '../../utils/getHighlightReason';
import type {
  TreeDefaultItem,
  TreeItemValue,
  TreeMultiple,
  TreeRootHighlightEventReason,
  TreeState,
} from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import {
  getFirstNavigableItem,
  getNextNavigableItem,
  getPreviousNavigableItem,
} from '../store/treeNavigation';
import { followChildPath, getChildPath } from '../utils/childPath';
import { ITEM_KEY_ATTRIBUTE, ITEM_SELECTOR } from '../utils/itemKey';
import type { RowKey } from './TreeRowNavigation';

export type FocusLocation = 'lost' | 'inside' | 'outside';

export function getFocusLocation(element: Element): FocusLocation {
  const doc = ownerDocument(element);
  const active = activeElement(doc);
  if (active == null || active === doc.body) {
    return 'lost';
  }
  return contains(element, active) ? 'inside' : 'outside';
}

/** A row asked to take focus before it rendered, such as one scrolled away. */
interface FocusRequest {
  itemValue: TreeItemValue;
  activeElement: Element | null;
  then?: ((row: HTMLElement) => void) | undefined;
  /**
   * Whether the row had focus before it rendered again. It takes it back without scrolling, as the
   * user may have scrolled since.
   */
  renderedAgain?: boolean | undefined;
  /** Whether a controlled `items` or `expandedValue` has yet to make the item a focus target. */
  awaitingParent?: boolean | undefined;
  parentAnswered?: boolean | undefined;
  /** The request this one replaced, which still takes focus back if this one doesn't take it. */
  previous?: FocusRequest | null | undefined;
}

export class TreeFocusPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /**
   * The keydown or press that moves focus next. `undefined` when nothing the tree saw caused it,
   * such as tabbing into the tree, so the focus event itself is reported.
   */
  private cause: Event | undefined = undefined;

  private request: FocusRequest | null = null;

  private parentWaitCleanup: (() => void) | null = null;

  /** Whether the list is taking focus to hold it for a row, which its focus handler ignores. */
  private holding = false;

  private renderedVisibleItems: readonly unknown[] | null = null;

  private pendingHighlight: {
    itemValue: TreeItemValue;
    reason: TreeRootHighlightEventReason;
    event: Event | undefined;
  } | null = null;

  private focusRecoveryFrame = AnimationFrame.create();

  private controlRecoveryFrame = AnimationFrame.create();

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  public focusItem(itemValue: TreeItemValue, event?: Event, inRow?: RowKey['inRow']): void {
    if (!selectors.isItemFocusTarget(this.store.state, itemValue)) {
      return;
    }
    if (getHighlightReason(event) === REASONS.keyboard) {
      this.store.expansion.settleItem(itemValue);
    }
    this.cancelPendingFocus();
    const element = this.store.rows.getItemDOMElement(itemValue);
    if (element) {
      if (!inRow?.(itemValue, event)) {
        this.focusElement(element, event);
      }
      return;
    }
    // A virtualized list renders the row once the app scrolls to the index it reports. The index
    // is reported even for the item already highlighted, such as one scrolled away, so the app
    // scrolls back to it.
    const holding = this.holdFocus();
    // Read focus after the list takes it, and record the request before the highlight
    // callback, which can scroll the row into view and mount it synchronously.
    this.request = {
      itemValue,
      activeElement: this.getActiveElement(),
      then: inRow && (() => inRow(itemValue)),
    };
    if (holding) {
      this.store.set('focusedItemValue', itemValue);
      this.reportHighlight(itemValue, getHighlightReason(event), event);
    }
  }

  public focusTabStop(event?: Event): boolean {
    const tabbableItemValue = selectors.tabbableItemValue(this.store.state);
    if (tabbableItemValue == null) {
      return false;
    }
    this.focusItem(tabbableItemValue, event);
    return true;
  }

  /**
   * `action` returns `false` when it did nothing. Otherwise, a row that isn't rendered is focused
   * again, so a virtualized list scrolls it back into view and the user hears its new state.
   */
  public actOnItem<T>(itemValue: TreeItemValue, event: React.KeyboardEvent, action: () => T): T {
    const result = action();
    if (result !== false && this.store.rows.getItemDOMElement(itemValue) == null) {
      this.focusItem(itemValue, event.nativeEvent);
    }
    return result;
  }

  public focusElement(element: HTMLElement, event?: Event, reveal = true): void {
    // .focus() synchronously runs the focus handler, which reads the cause, but only when focus
    // moves. On the active element it fires nothing, which would leave the cause stale for the
    // next genuine focus.
    if (element !== activeElement(ownerDocument(element))) {
      this.cause = event;
      const previousFocusedItemId = this.store.state.focusedItemValue;
      element.focus({ preventScroll: true });
      // The viewport reveals a row when the focused item changes. Focus coming back to the row
      // from inside it, such as from a control, keeps the same item, so the row is revealed here.
      if (
        reveal &&
        previousFocusedItemId != null &&
        this.store.state.focusedItemValue === previousFocusedItemId &&
        this.store.rows.getItemDOMElement(previousFocusedItemId) === element
      ) {
        this.store.rows.revealItem(previousFocusedItemId);
      }
    }
    // The browser's focus scroll is prevented, as it scrolls every ancestor, so an element inside
    // a row is revealed here.
    if (reveal && !element.hasAttribute(ITEM_KEY_ATTRIBUTE)) {
      this.store.rows.revealElement(element);
    }
  }

  /**
   * Cleared after the event turn, since a press can move no focus at all (a row that already has
   * it, a disabled control, a prevented default), and the next focus, such as tabbing back into the
   * tree, would then be misreported as a press.
   */
  public recordPress(event: MouseEvent): void {
    this.cause = event;
    this.store.timeoutManager.start('press-focus-reason', 0, () => {
      if (this.cause === event) {
        this.cause = undefined;
      }
    });
  }

  public handleRowFocus(itemValue: TreeItemValue, event: React.FocusEvent): void {
    // A focus handler below the row can move focus on, such as the focus guard of a popup
    // opened from a control. The event then reaches the row stale.
    const doc = ownerDocument(event.currentTarget as Element);
    const active = activeElement(doc);
    if (active != null && active !== doc.body && active !== getTarget(event.nativeEvent)) {
      this.cause = undefined;
      return;
    }
    const cause = this.cause ?? event.nativeEvent;
    // A focus event consumes the pending cause even when focus only moved from
    // a control back to its existing row. Otherwise that press leaks into the
    // next item reached with the keyboard.
    this.cause = undefined;
    this.cancelPendingFocus();
    const target = getTarget(event.nativeEvent);
    if (isElement(target) && this.store.rowNavigation.handleFocus(target)) {
      return;
    }

    if (
      selectors.canItemBeFocused(this.store.state, itemValue) &&
      this.store.state.focusedItemValue !== itemValue
    ) {
      this.store.set('focusedItemValue', itemValue);
      this.reportHighlight(itemValue, getHighlightReason(cause), cause);
    }
  }

  public handleFocusLeave(event: React.FocusEvent): void {
    this.request = null;
    const focusedItemValue = this.store.state.focusedItemValue;
    const target = getTarget(event.nativeEvent);
    if (focusedItemValue != null && isElement(target)) {
      this.store.rowNavigation.handleFocusLeave(focusedItemValue, target);
    }
    this.store.update({
      focusedItemValue: null,
      lastFocusedItemValue: focusedItemValue ?? this.store.state.lastFocusedItemValue,
    });
    if (focusedItemValue != null) {
      this.reportHighlight(undefined, REASONS.none, event.nativeEvent);
    }
  }

  /** A later key wins over an action waiting for its row to render, such as following a link. */
  public handleKeyDown(event: React.KeyboardEvent): void {
    if (!event.repeat && this.request?.then !== undefined) {
      this.request.then = undefined;
    }
  }

  private readonly dropParentWait = () => {
    if (this.request?.awaitingParent) {
      this.endParentWait(this.request);
    }
  };

  public readonly rootEventHandlers = {
    // Captured, so a handler in the tree that calls `focusItem` for the key or press waits.
    onKeyDownCapture: this.dropParentWait,
    onPointerDownCapture: this.dropParentWait,
    onFocus: (event: React.FocusEvent) => {
      if (getTarget(event.nativeEvent) !== event.currentTarget || this.holding) {
        return;
      }
      // A press on the list outside the rows, such as on its scrollbar, leaves it where it's
      // scrolled to: focus goes back to the highlighted row without revealing it, or stays.
      if (getHighlightReason(this.cause) === REASONS.pointer) {
        const focusedItemValue = this.store.state.focusedItemValue;
        if (focusedItemValue != null) {
          this.store.rows.getItemDOMElement(focusedItemValue)?.focus({ preventScroll: true });
        }
        return;
      }
      this.focusTabStop();
    },
    onMouseDown: (event: React.MouseEvent) => {
      // Marks a press outside the rows, which focuses the list. Only a virtualized list can
      // take focus while a row has the tab stop.
      if (
        selectors.rendersVisibleItems(this.store.state) &&
        closest(getTarget(event.nativeEvent) as Node | null, ITEM_SELECTOR) == null
      ) {
        this.recordPress(event.nativeEvent);
      }
    },
  };

  /** Puts focus on the list for a row that isn't rendered, so keys keep acting on the item. */
  private holdFocus(): boolean {
    const rootElement = this.store.context.rootRef.current;
    if (rootElement == null || !selectors.rendersVisibleItems(this.store.state)) {
      return false;
    }
    const doc = ownerDocument(rootElement);
    if (activeElement(doc) !== rootElement) {
      this.holding = true;
      try {
        rootElement.focus({ preventScroll: true });
      } finally {
        this.holding = false;
      }
    }
    return activeElement(doc) === rootElement;
  }

  public handleRowMount(itemValue: TreeItemValue, element: HTMLElement): void {
    // A row still waiting for its parent isn't a focus target yet, but the one it replaced is.
    const request = this.request?.awaitingParent ? this.request.previous : this.request;
    if (
      request == null ||
      request.itemValue !== itemValue ||
      !selectors.isItemFocusTarget(this.store.state, itemValue)
    ) {
      return;
    }
    this.request = null;
    // Focus that moved meanwhile stays. So does focus still in the row, as when StrictMode
    // reattaches it with its elements.
    if (
      this.hasFocusStayed(request, element) &&
      !contains(element, activeElement(ownerDocument(element)))
    ) {
      this.focusElement(element, undefined, !request.renderedAgain);
      request.then?.(element);
    }
  }

  /**
   * The focused row takes focus back once it renders again. One that left the view, such as a
   * removed or collapsed one, goes through focus recovery instead.
   */
  public handleRowUnmount(itemValue: TreeItemValue, element: HTMLElement): void {
    const state = this.store.state;
    const active = activeElement(ownerDocument(element));
    // A background window can leave DOM focus in a blurred row. Controlled
    // items can unmount that row before the store sees the removal.
    if (
      state.focusedItemValue == null &&
      state.lastFocusedItemValue === itemValue &&
      contains(element, active)
    ) {
      this.recoverFocusLeavingWithItem(itemValue, element);
      return;
    }
    if (
      state.focusedItemValue !== itemValue ||
      !selectors.isItemFocusTarget(state, itemValue) ||
      !contains(element, active)
    ) {
      return;
    }
    // Remember the control while the cells are still in the row.
    const request: FocusRequest = {
      itemValue,
      activeElement: active,
      then: active === element ? undefined : this.rememberFocus(itemValue, element, active!),
      renderedAgain: true,
    };
    if (selectors.rendersVisibleItems(state)) {
      // A new callback ref detaches and reattaches the same row in one commit.
      // Moving focus even briefly would end an IME composition in its editor.
      queueMicrotask(() => {
        if (
          (this.request === request || this.request?.previous === request) &&
          this.hasFocusStayed(request, element) &&
          this.holdFocus()
        ) {
          request.activeElement = this.getActiveElement();
        }
      });
    }
    if (this.request?.awaitingParent) {
      this.request.previous = request;
    } else {
      this.request = request;
    }
  }

  private rememberFocus(
    itemValue: TreeItemValue,
    row: HTMLElement,
    element: Element,
  ): (renderedRow: HTMLElement) => void {
    const path = getChildPath(row, element);
    const memory = this.store.rowNavigation.rememberFocus(itemValue, row, element);
    return (renderedRow) => {
      const target = followChildPath(renderedRow, path);
      if (isHTMLElement(target) && (memory == null || memory.matches(target, renderedRow))) {
        this.focusElement(target);
      }
      if (memory != null && activeElement(ownerDocument(renderedRow)) !== target) {
        memory.fallback();
      }
    };
  }

  /**
   * Returns the item that a controlled change a `focusItem()` call waited for made a focus target,
   * to focus once the state settled.
   */
  private updateRequest(
    newState: TreeState<TItem>,
    previousState: TreeState<TItem>,
  ): TreeItemValue | null {
    const request = this.request;
    if (request == null) {
      return null;
    }
    const isTarget = selectors.isItemFocusTarget(newState, request.itemValue);
    if (!request.awaitingParent) {
      if (!isTarget) {
        this.request = null;
      }
      return null;
    }
    if (
      request.previous != null &&
      !selectors.isItemFocusTarget(newState, request.previous.itemValue)
    ) {
      request.previous = null;
    }
    if (
      !request.parentAnswered &&
      (newState.itemsProp !== previousState.itemsProp ||
        newState.expandedValueProp !== previousState.expandedValueProp)
    ) {
      request.parentAnswered = true;
      // The props a parent render passes back sync one after another, so the item gets
      // until they all have.
      queueMicrotask(() => this.endParentWait(request));
    }
    if (!isTarget) {
      return null;
    }
    this.stopWatchingParentWait();
    this.request = request.previous ?? null;
    // A change the tree made after the call doesn't count, as without a controlled prop.
    const rootElement = this.store.context.rootRef.current;
    return request.parentAnswered &&
      rootElement != null &&
      this.hasFocusStayed(request, rootElement)
      ? request.itemValue
      : null;
  }

  private endParentWait(request: FocusRequest): void {
    if (this.request !== request) {
      return;
    }
    this.stopWatchingParentWait();
    const previous = request.previous;
    this.request =
      previous != null && selectors.isItemFocusTarget(this.store.state, previous.itemValue)
        ? previous
        : null;
  }

  private stopWatchingParentWait(): void {
    this.parentWaitCleanup?.();
    this.parentWaitCleanup = null;
  }

  /**
   * Focus lost to `<body>` counts as unmoved when the element that had it was removed, such as a
   * closed menu's item.
   */
  private hasFocusStayed(request: FocusRequest, element: Element): boolean {
    const previous = request.activeElement;
    return (
      activeElement(ownerDocument(element)) === previous ||
      (previous != null && !previous.isConnected && getFocusLocation(element) === 'lost')
    );
  }

  private getActiveElement(): Element | null {
    const rootElement = this.store.context.rootRef.current;
    return rootElement == null ? null : activeElement(ownerDocument(rootElement));
  }

  public mount(): () => void {
    let previousState = this.store.state;
    const unsubscribe = this.store.subscribe((newState) => {
      // Moving focus can update the store again before this listener returns.
      const previous = previousState;
      previousState = newState;
      const answeredItemId = this.updateRequest(newState, previous);
      if (answeredItemId != null) {
        this.focusItem(answeredItemId);
      } else {
        this.recoverFocus(newState, previous);
      }
    });
    return () => {
      unsubscribe();
      // StrictMode runs this cleanup and mounts the tree again, so a row that is still to render
      // keeps the focus requested for it on mount.
      const request = this.request?.awaitingParent ? this.request.previous : this.request;
      this.cancelPendingFocus();
      this.request = request ?? null;
      this.pendingHighlight = null;
    };
  }

  private cancelPendingFocus(): void {
    this.request = null;
    this.stopWatchingParentWait();
    this.focusRecoveryFrame.cancel();
    this.controlRecoveryFrame.cancel();
  }

  private recoverFocus(newState: TreeState<TItem>, previousState: TreeState<TItem>): void {
    const newMetaLookup = newState.itemMetaLookup;
    const previousMetaLookup = previousState.itemMetaLookup;

    const focusedId = newState.focusedItemValue;
    if (focusedId == null) {
      const lastFocusedId = newState.lastFocusedItemValue;
      if (lastFocusedId != null) {
        const removed = !newMetaLookup.has(lastFocusedId) && previousMetaLookup.has(lastFocusedId);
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
          this.recoverFocusLeavingWithItem(lastFocusedId);
        }
      }
      this.recoverFocusFromContainer(newState, previousState);
      return;
    }

    if (newMetaLookup.has(focusedId)) {
      if (selectors.isItemVisible(newState, focusedId)) {
        if (!selectors.canItemBeFocused(newState, focusedId)) {
          this.focusNavigableItemNear(newState, focusedId);
        }
        return;
      }

      if (selectors.isItemFilteredOut(newState, focusedId)) {
        const rootElement = this.store.context.rootRef.current;
        // A filter input commonly lives outside the tree. Its focus must not
        // be stolen merely because the tree's logical focused item vanished.
        if (rootElement != null && getFocusLocation(rootElement) !== 'outside') {
          const target =
            this.store.filtering?.getFocusableMatch(newState, 'first') ??
            getFirstNavigableItem(newState);
          if (target == null) {
            this.releaseFocusToRoot(true);
          } else {
            this.scheduleFocusRecovery((_rootElement, focusLocation) => {
              if (focusLocation !== 'outside') {
                this.focusItem(target);
              }
            });
          }
        }
        return;
      }

      // An ancestor collapsed. The row unmounts once the group animation ends, and focus would fall
      // to <body>, so it moves to the collapsed ancestor, per the ARIA tree pattern.
      // `ancestorValues` is root-first, so this finds the shallowest collapsed one, whose row is
      // visible.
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
    if (newMetaLookup === previousMetaLookup || !previousMetaLookup.has(focusedId)) {
      return;
    }

    const itemToFocusId = this.getRemovedItemSuccessor(newState, previousState, focusedId);
    if (itemToFocusId == null) {
      this.releaseFocusToRoot(true);
      return;
    }
    this.scheduleFocusRecovery((rootElement, focusLocation) => {
      // If another element on the page already has focus, don't steal it, such as when an item is
      // moved to a different tree.
      if (focusLocation !== 'lost' && activeElement(ownerDocument(rootElement)) !== rootElement) {
        return;
      }
      const state = this.store.state;
      const target = selectors.isItemFocusTarget(state, itemToFocusId)
        ? itemToFocusId
        : getFirstNavigableItem(state);
      if (target != null) {
        this.focusItem(target);
      } else {
        this.clearFocusedItem();
        rootElement.focus({ preventScroll: true });
      }
    });
  }

  /**
   * Focus can leave with a row in two cases. It was in a menu opened from one of the row's
   * controls, which unmounts with the row and can't return focus to its trigger. Or the row kept
   * DOM focus while the window was in the background, whose blur left the tree without a focused
   * row.
   */
  private recoverFocusLeavingWithItem(
    itemValue: TreeItemValue,
    rowElement = this.store.rows.getItemDOMElement(itemValue),
  ): void {
    const rootElement = this.store.context.rootRef.current;
    if (rootElement == null) {
      return;
    }
    const isHeldByRow = () =>
      rowElement != null && contains(rowElement, activeElement(ownerDocument(rowElement)));
    const heldByRow = isHeldByRow();
    // Focus already lost before this update, or elsewhere in the tree, didn't leave with the row.
    if (getFocusLocation(rootElement) !== 'outside' && !heldByRow) {
      return;
    }
    this.scheduleFocusRecovery((root, location) => {
      // Focus that moved elsewhere, such as back to a trigger outside the tree, stays
      // there. A row that a collapse animates out still holds it.
      if (location !== 'lost' && !(heldByRow && isHeldByRow())) {
        return;
      }
      const state = this.store.state;
      const ancestor =
        !selectors.hasItem(state, itemValue) || selectors.isItemFilteredOut(state, itemValue)
          ? null
          : (selectors
              .ancestorValues(state, itemValue)
              .find((ancestorId) => !selectors.isItemExpanded(state, ancestorId)) ?? null);
      const lastFocusedId = state.lastFocusedItemValue;
      if (ancestor != null && selectors.isItemFocusTarget(state, ancestor)) {
        this.focusItem(ancestor);
      } else if (lastFocusedId != null && selectors.isItemFocusTarget(state, lastFocusedId)) {
        this.focusItem(lastFocusedId);
      } else if (!this.focusTabStop()) {
        root.focus({ preventScroll: true });
      }
    });
  }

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
   * The container leaves the tab order once a row can have the tab stop, such as when rows arrive
   * in an empty tree. The browser would then drop its focus.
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
        this.focusItem(target);
      }
    });
  }

  private clearFocusedItem(): void {
    if (this.store.state.focusedItemValue == null) {
      return;
    }
    this.store.set('focusedItemValue', null);
    this.reportHighlight(undefined, REASONS.none);
  }

  private reportHighlight(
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

  private releaseFocusToRoot(onlyWhenLost: boolean): void {
    this.scheduleFocusRecovery((rootElement, focusLocation) => {
      if (onlyWhenLost ? focusLocation === 'lost' : focusLocation !== 'outside') {
        rootElement.focus({ preventScroll: true });
      }
    });
    this.clearFocusedItem();
  }

  /** The update that triggered the recovery can also add the row, which React renders later. */
  private focusRecoveryTarget(itemValue: TreeItemValue): void {
    if (this.store.rows.getItemDOMElement(itemValue) != null) {
      this.focusItem(itemValue);
      return;
    }
    this.scheduleFocusRecovery((_rootElement, focusLocation) => {
      if (focusLocation !== 'outside') {
        this.focusItem(itemValue);
      }
    });
  }

  /**
   * Waits a frame, so React has committed the rows. Successive changes keep only the latest
   * callback, so no orphaned frame focuses a stale candidate.
   */
  private scheduleFocusRecovery(
    callback: (rootElement: HTMLElement, focusLocation: FocusLocation) => void,
    frame = this.focusRecoveryFrame,
  ): void {
    frame.request(() => {
      const rootElement = this.store.context.rootRef.current;
      if (rootElement != null) {
        callback(rootElement, getFocusLocation(rootElement));
      }
    });
  }

  /**
   * `recover` can focus something else in the row first, such as what replaced the control, and
   * returns whether it did.
   */
  public recoverFocusFromRemovedControl(itemValue: TreeItemValue, recover?: () => boolean) {
    this.scheduleFocusRecovery((_rootElement, focusLocation) => {
      if (focusLocation === 'lost' && selectors.canItemBeFocused(this.store.state, itemValue)) {
        if (!recover?.()) {
          this.focusItem(itemValue);
        }
      }
    }, this.controlRecoveryFrame);
  }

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

  public actions = {
    focusItem: (itemValue: TreeItemValue) => {
      const state = this.store.state;
      if (
        selectors.isItemFocusTarget(state, itemValue) ||
        (state.itemsProp === undefined && state.expandedValueProp === undefined)
      ) {
        this.focusItem(itemValue);
        return;
      }
      // A controlled change, such as adding the item or expanding its parent, reaches the tree once
      // the parent passes it back, which can take a while, such as in a transition. The call is
      // dropped once the user acts again in the tree, focus moves, or the parent passes back a
      // value without the item, so it doesn't take focus on some later change.
      const request: FocusRequest = {
        itemValue,
        activeElement: this.getActiveElement(),
        awaitingParent: true,
        previous: this.request?.awaitingParent ? this.request.previous : this.request,
      };
      this.request = request;
      this.stopWatchingParentWait();
      const rootElement = this.store.context.rootRef.current;
      if (rootElement != null) {
        // The first focus move drops the call for good, even one that comes back to where focus
        // was, such as tabbing away and back.
        this.parentWaitCleanup = addEventListener(
          ownerDocument(rootElement),
          'focusin',
          () => {
            this.stopWatchingParentWait();
            this.endParentWait(request);
          },
          true,
        );
      }
    },
    getFocusedValue: (): TreeItemValue | null => selectors.focusedItemValue(this.store.state),
  };
}
