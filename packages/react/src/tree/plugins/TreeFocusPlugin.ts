import type * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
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
import { getItemKey, ITEM_KEY_ATTRIBUTE, ITEM_SELECTOR } from '../utils/itemKey';
import { hasEntries } from '../utils/lookup';
import type { RowKey } from './TreeRowNavigation';

/** Where focus is relative to an element: lost to `<body>`, inside the element, or elsewhere. */
export type FocusLocation = 'lost' | 'inside' | 'outside';

/** Where focus is relative to `element`, such as the list of the tree. */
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
  /** The element that had focus then, which must still have it for the row to take it. */
  activeElement: Element | null;
  /** What runs on the row once it takes focus, such as focusing one of its controls. */
  then?: ((row: HTMLElement) => void) | undefined;
  /**
   * Whether the row had focus before it rendered again, which it takes back where it is,
   * without scrolling, as the user may have scrolled since.
   */
  renderedAgain?: boolean | undefined;
  /**
   * Whether the item waits to become a focus target through a controlled `items` or
   * `expandedValue`, such as one the same handler added or expanded into view.
   */
  awaitingParent?: boolean | undefined;
  /** Whether the parent passed back a controlled change since. */
  parentAnswered?: boolean | undefined;
  /**
   * The request this one replaced while it waits for the parent, such as a focused row
   * scrolled away, which still takes focus back if this one doesn't take it.
   */
  previous?: FocusRequest | null | undefined;
}

/**
 * Moves focus to the rows of the tree, and to the elements inside them.
 *
 * Each move puts a row the keyboard reaches in its final place first, ending the expand
 * transition it renders in, records the event that moved focus for the row's focus handler to
 * report, and brings what it focused into view.
 *
 * A row that isn't rendered takes focus once it renders, such as one a key moved to in a
 * virtualized list, or one the same handler added or expanded into view. Meanwhile, a
 * virtualized list holds focus for it, so keys keep acting on the item. The focused row takes
 * focus back as it renders again, on the element inside it that had it, such as once a
 * virtualized list scrolls back to it, or once an expand transition ends.
 */
export class TreeFocusPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /**
   * The keydown or press that moves focus next, which the highlight reason derives
   * from. `undefined` when nothing the tree saw caused it, such as tabbing into the
   * tree or focus recovery, so the focus event itself is reported.
   */
  private cause: Event | undefined = undefined;

  /**
   * The row asked to take focus before it rendered, which takes it once it mounts. Dropped
   * once something else takes focus.
   */
  private request: FocusRequest | null = null;

  /** Stops watching focus for the `focusItem()` call waiting for its parent. */
  private parentWaitCleanup: (() => void) | null = null;

  /** Whether the list is taking focus to hold it for a row, which its focus handler ignores. */
  private holding = false;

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

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /**
   * Focuses the row of an item. `event` is the keydown or press that moves focus, when there's
   * one. `inRow` focuses a place in the row instead, such as a cell, and returns whether it did.
   * A row that isn't rendered takes focus once it renders, and `inRow` runs then.
   */
  public focusItem(itemValue: TreeItemValue, event?: Event, inRow?: RowKey['inRow']): void {
    if (!selectors.isItemFocusTarget(this.store.state, itemValue)) {
      return;
    }
    // The keyboard can move faster than a group expands: put the row in its final
    // place first, so it keeps focus once the transition ends.
    if (getHighlightReason(event) === REASONS.keyboard) {
      this.store.expansion.settleItem(itemValue);
    }
    this.cancelPendingFocus();
    const element = this.store.rows.getItemDOMElement(itemValue);
    if (element) {
      // The viewport brings the focused row into view (see `revealItem`).
      if (!inRow?.(itemValue, event)) {
        this.focusElement(element, event);
      }
      return;
    }
    // A virtualized list renders the row once the app scrolls to the index it reports.
    // Meanwhile, the list holds focus, and keys act on the item. The index is reported even
    // for the item already highlighted, such as one scrolled away, so the app scrolls back to it.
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

  /** Focuses the row with the tab stop, and returns `false` when there's none. */
  public focusTabStop(event?: Event): boolean {
    const tabbableItemValue = selectors.tabbableItemValue(this.store.state);
    if (tabbableItemValue == null) {
      return false;
    }
    this.focusItem(tabbableItemValue, event);
    return true;
  }

  /**
   * Runs `action`, which a key applies to the item the keyboard is on, such as expanding it,
   * and returns what it returns: `false` when it did nothing. While the list holds focus for
   * the item, as its row isn't rendered, an action that did something reports the item again,
   * so a virtualized list scrolls it back into view, where its row takes focus and the user
   * hears its new state.
   */
  public actOnItem<T>(itemValue: TreeItemValue, event: React.KeyboardEvent, action: () => T): T {
    const result = action();
    if (result !== false && this.store.rows.getItemDOMElement(itemValue) == null) {
      this.focusItem(itemValue, event.nativeEvent);
    }
    return result;
  }

  /**
   * Focuses a row, or an element inside it, so the row's focus handler reports `event` as the
   * cause, and brings it into view: the list reveals a row when focus moves to another one,
   * so this reveals a row focus comes back to, and an element inside a row along both axes.
   * Without `reveal`, it leaves the scroll as it is.
   */
  public focusElement(element: HTMLElement, event?: Event, reveal = true): void {
    // Calling .focus() synchronously triggers the onFocus handler, which updates
    // focusedItemValue and calls onItemHighlighted with the cause set here — but only
    // when focus actually moves. A no-op focus() on the already active element
    // fires no onFocus event, so setting the cause would leave it stale for the
    // next genuine focus.
    if (element !== activeElement(ownerDocument(element))) {
      this.cause = event;
      const previousFocusedItemId = this.store.state.focusedItemValue;
      element.focus({ preventScroll: true });
      // The viewport reveals a row when focus moves to another one. Focus coming
      // back to the row from inside it, such as from a control, keeps the same
      // focused item, so the row is revealed here, in case it was scrolled away.
      if (
        reveal &&
        previousFocusedItemId != null &&
        this.store.state.focusedItemValue === previousFocusedItemId &&
        this.store.rows.getItemDOMElement(previousFocusedItemId) === element
      ) {
        this.store.rows.revealItem(previousFocusedItemId);
      }
    }
    // Without the browser's focus scroll, which scrolls every ancestor: an element inside a
    // row can sit outside the visible part of the row, or the row may have been scrolled away.
    if (reveal && !element.hasAttribute(ITEM_KEY_ATTRIBUTE)) {
      this.store.rows.revealElement(element);
    }
  }

  /**
   * Puts the row that has focus in its final place when focus is on an element inside it, such
   * as a control pressed while the group the row renders in expands. The row rendered there
   * takes focus back on the same element (see `handleRowUnmount`), before anything is typed in
   * the element that goes away once the transition ends.
   */
  public settleFocusInRow = (): void => {
    const itemValue = this.store.state.focusedItemValue;
    const row = itemValue == null ? null : this.store.rows.getItemDOMElement(itemValue);
    if (itemValue == null || row == null) {
      return;
    }
    const active = activeElement(ownerDocument(row));
    if (active === row || !contains(row, active)) {
      return;
    }
    // A label can focus its control before forwarding the click. Leave native form
    // controls in place through activation, including the submit or reset event.
    const win = ownerWindow(row);
    if (active instanceof win.HTMLInputElement || active instanceof win.HTMLButtonElement) {
      if (
        active.type === 'checkbox' ||
        active.type === 'radio' ||
        (active.form &&
          (active.type === 'submit' || active.type === 'reset' || active.type === 'image'))
      ) {
        return;
      }
    }
    this.store.expansion.settleItem(itemValue);
  };

  /**
   * Records a press that focuses a row, or the list, to report it as `pointer`. Cleared after
   * the event turn, since a press can move no focus at all (a row that already has it, a
   * disabled control, a prevented default), and the next focus, such as tabbing back into the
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

  /** Called as focus lands in a row, on the row or an element inside it. */
  public handleRowFocus(itemValue: TreeItemValue, event: React.FocusEvent): void {
    // A focus handler below the row can move focus on, such as the focus guard of a popup
    // opened from a control. The event then reaches the row stale, after the element that
    // has focus now updated the tree.
    const doc = ownerDocument(event.currentTarget as Element);
    const active = activeElement(doc);
    if (active != null && active !== doc.body && active !== getTarget(event.nativeEvent)) {
      // The cause was for this focus: a later one, such as tabbing back in, has its own.
      this.cause = undefined;
      return;
    }
    const cause = this.cause ?? event.nativeEvent;
    // A focus event consumes the pending cause even when focus only moved from
    // a control back to its existing row. Otherwise that press leaks into the
    // next item reached with the keyboard.
    this.cause = undefined;
    this.cancelPendingFocus();
    // Focus the keyboard, or the app, moves inside a row settles it, as a press does once its
    // click lands: settling on the press would replace what it pressed before the click. Right
    // after this handler, which can run while React renders, such as for an `autoFocus` input.
    if (
      hasEntries(this.store.state.animatingGroups) &&
      getTarget(event.nativeEvent) !== event.currentTarget &&
      getHighlightReason(cause) !== REASONS.pointer
    ) {
      queueMicrotask(this.settleFocusInRow);
    }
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

  /** Remember the row that lost focus when leaving the tree, and clear its highlight. */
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

  /** The user acting again in the tree supersedes a `focusItem()` call waiting for its parent. */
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
      // Only handle focus if it's on the root element itself (not bubbled from
      // children), and give it to the row that carries the tab stop. A row that
      // isn't rendered gets it once it renders.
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

  /**
   * Moves focus to the list, which holds it for a row that isn't rendered, while a component
   * renders the items in view itself, such as a virtualized list. Returns whether the list has
   * focus.
   */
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

  /** Gives focus to a row that was asked to take it before it rendered, now that it has. */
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
    // Focus that moved meanwhile stays, so the list only passes on the focus it held for
    // the row. So does focus still in the row, as when StrictMode reattaches it with its
    // elements.
    if (
      this.hasFocusStayed(request, element) &&
      !contains(element, activeElement(ownerDocument(element)))
    ) {
      this.focusElement(element, undefined, !request.renderedAgain);
      request.then?.(element);
    }
  }

  /**
   * Called as the element of a row detaches. The focused row takes focus back once it renders
   * again, on the element inside it that had it: a virtualized list unmounts it once it's
   * scrolled away, and the list holds focus meanwhile, so keys keep acting on the item, and a
   * row moved out of an expand transition renders again at once. A row that left the view,
   * such as a removed or collapsed one, goes through focus recovery instead.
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
    // A `focusItem()` call waiting for its parent goes first: the row takes focus back if
    // the call doesn't.
    if (this.request?.awaitingParent) {
      this.request.previous = request;
    } else {
      this.request = request;
    }
  }

  /**
   * Remembers where focus is in the row of `itemValue`: on `element`, inside `row`, which
   * detaches. Returns what puts focus back there once the row renders again: on the element at
   * the same place, the same one when StrictMode reattaches the row with its elements, if the
   * row navigation finds it's where focus was, or else on what the row navigation finds stands
   * for it, such as the cell in the same column of a grid.
   */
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
   * Updates the request of a row that isn't rendered as the state changes, dropping it once
   * the row can't take focus. Returns the item that a controlled change a `focusItem()` call
   * waited for made a focus target, to focus once the state settled.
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
      // A pending row that went away, or can't take focus anymore, doesn't take it later.
      if (!isTarget) {
        this.request = null;
      }
      return null;
    }
    // The row it replaced takes focus back later only while it can.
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

  /**
   * Ends the wait of a `focusItem()` call for its parent, giving back the request it
   * replaced if that row can still take focus.
   */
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
   * Whether focus is where it was when a row was asked to take it, in the document of
   * `element`. Focus lost to `<body>` counts as unmoved when the element that had it was
   * removed, such as a closed menu's item.
   */
  private hasFocusStayed(request: FocusRequest, element: Element): boolean {
    const previous = request.activeElement;
    return (
      activeElement(ownerDocument(element)) === previous ||
      (previous != null && !previous.isConnected && getFocusLocation(element) === 'lost')
    );
  }

  /** The element that has focus in the document of the tree. */
  private getActiveElement(): Element | null {
    const rootElement = this.store.context.rootRef.current;
    return rootElement == null ? null : activeElement(ownerDocument(rootElement));
  }

  /** Track focus while the tree is mounted. A controlled move takes priority over recovery. */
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
      this.cancelPendingFocus();
      this.pendingHighlight = null;
    };
  }

  /** A new move supersedes both a row waiting to render and any scheduled recovery. */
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
          this.recoverFocusLeavingWithItem(lastFocusedId);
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
        this.focusItem(target);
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
      // As for a focused row, a collapse hands focus to the shallowest collapsed ancestor.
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
        this.focusItem(target);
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

  /**
   * Clears the focused item once no row can take focus, and moves DOM focus to
   * the tree container on the next frame unless it is outside the tree, or,
   * with `onlyWhenLost`, anywhere at all.
   */
  private releaseFocusToRoot(onlyWhenLost: boolean): void {
    this.scheduleFocusRecovery((rootElement, focusLocation) => {
      if (onlyWhenLost ? focusLocation === 'lost' : focusLocation !== 'outside') {
        rootElement.focus({ preventScroll: true });
      }
    });
    this.clearFocusedItem();
  }

  /**
   * Focuses the row recovery chose. When the update that triggered the recovery
   * also added that row, it is focused once React has rendered it.
   */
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
        callback(rootElement, getFocusLocation(rootElement));
      }
    });
  }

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
          this.focusItem(itemValue);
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
      // A controlled change, such as adding the item or expanding its parent, reaches the
      // tree once the parent passes it back, which can take a while, such as in a transition.
      // The call is dropped once the user acts again in the tree, focus moves, or the parent
      // passes back a value without the item, so it doesn't take focus on some later change.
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
        // The first focus move drops the call for good, even one that comes back to where
        // focus was, such as tabbing away and back. Only the latest call has a listener, which
        // goes even when the call ended already.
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
