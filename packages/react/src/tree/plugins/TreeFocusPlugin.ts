import type * as React from 'react';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { REASONS } from '../../internals/reasons';
import { getHighlightReason } from '../../utils/getHighlightReason';
import type { TreeDefaultItem, TreeItemValue, TreeMultiple, TreeState } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { selectors } from '../store/selectors';
import { followChildPath, getChildPath } from '../utils/childPath';
import type { ChildPath } from '../utils/childPath';
import { ITEM_KEY_ATTRIBUTE, ITEM_SELECTOR } from '../utils/itemKey';

/**
 * Where focus is in a row: the path from the row to the element that has it, and in a grid,
 * the column of its cell, or `-1`.
 */
interface RowPosition {
  path: ChildPath | null;
  column: number;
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

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /**
   * Focuses the row of an item. `event` is the keydown or press that moves focus, when there's
   * one. `inRow` focuses a place in the row instead, such as a cell, and returns whether it did.
   * A row that isn't rendered takes focus once it renders, and `inRow` runs then.
   */
  public focusItem(
    itemValue: TreeItemValue,
    event?: Event,
    inRow?: (cause?: Event) => boolean | void,
  ): void {
    if (!selectors.isItemFocusTarget(this.store.state, itemValue)) {
      return;
    }
    // The keyboard can move faster than a group expands: put the row in its final
    // place first, so it keeps focus once the transition ends.
    if (getHighlightReason(event) === REASONS.keyboard) {
      this.store.expansion.settleItem(itemValue);
    }
    const element = this.store.items.getItemDOMElement(itemValue);
    if (element) {
      this.request = null;
      // The viewport brings the focused row into view (see `revealItem`).
      if (!inRow?.(event)) {
        this.focusElement(element, event);
      }
      return;
    }
    // A virtualized list renders the row once the app scrolls to the index it reports.
    // Meanwhile, the list holds focus, and keys act on the item. The index is reported even
    // for the item already highlighted, such as one scrolled away, so the app scrolls back to it.
    if (this.holdFocus()) {
      this.store.set('focusedItemValue', itemValue);
      this.store.interaction.reportHighlight(itemValue, getHighlightReason(event), event);
    }
    // Without `event`: by the time the row mounts, it may no longer be the cause. Read
    // after holding focus, so the row takes the focus the list holds.
    this.request = {
      itemValue,
      activeElement: this.getActiveElement(),
      then: inRow && (() => inRow()),
    };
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
    if (result !== false && this.store.items.getItemDOMElement(itemValue) == null) {
      this.focusItem(itemValue, event.nativeEvent);
    }
    return result;
  }

  /**
   * Runs `action`, which a key applies to the cells of the row of the item the keyboard is on,
   * such as following its link. The cells register as the row renders, so while the list holds
   * focus for a row that isn't rendered, the row takes focus once it renders, and `action`
   * runs then.
   */
  public actOnCells(itemValue: TreeItemValue, event: React.KeyboardEvent, action: () => void) {
    if (this.store.grid != null && this.store.items.getItemDOMElement(itemValue) == null) {
      event.preventDefault();
      this.focusItem(itemValue, event.nativeEvent, action);
    } else {
      action();
    }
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
        this.store.items.getItemDOMElement(previousFocusedItemId) === element
      ) {
        this.store.items.revealItem(previousFocusedItemId);
      }
    }
    // Without the browser's focus scroll, which scrolls every ancestor: an element inside a
    // row can sit outside the visible part of the row, or the row may have been scrolled away.
    if (reveal && !element.hasAttribute(ITEM_KEY_ATTRIBUTE)) {
      this.store.items.revealElement(element);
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
    const row = itemValue == null ? null : this.store.items.getItemDOMElement(itemValue);
    if (itemValue == null || row == null) {
      return;
    }
    const active = activeElement(ownerDocument(row));
    if (active !== row && contains(row, active)) {
      this.store.expansion.settleItem(itemValue);
    }
  };

  /** Remembers where focus is in the row of `itemValue`: on `element`, inside `row`. */
  private getRowPosition(
    itemValue: TreeItemValue,
    row: HTMLElement,
    element: Element,
  ): RowPosition {
    return {
      path: getChildPath(row, element),
      column: this.store.grid?.getColumn(itemValue, element, row) ?? -1,
    };
  }

  /**
   * Puts focus back at `position` in the row of `itemValue`, rendered again: on the element at
   * the same place, the same one when StrictMode reattaches the row with its elements, or else,
   * in a grid, on the cell in the same column, as a cell can't take focus once it lost it.
   */
  private focusRowPosition(itemValue: TreeItemValue, row: HTMLElement, position: RowPosition) {
    const grid = this.store.grid;
    const target = followChildPath(row, position.path);
    // In a grid, only in the same column, as the row may render other content before it.
    if (
      isHTMLElement(target) &&
      (grid == null || grid.getColumn(itemValue, target, row) === position.column)
    ) {
      this.focusElement(target);
    }
    if (position.column !== -1 && activeElement(ownerDocument(row)) !== target) {
      grid?.focusCellAt(itemValue, position.column);
    }
  }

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

  /**
   * Called as focus lands in a row, on the row or an element inside it. Returns the keydown or
   * press that moved it, else the focus event itself, or `null` when the event is stale.
   */
  public handleRowFocus(event: React.FocusEvent): Event | null {
    // A focus handler below the row can move focus on, such as the focus guard of a popup
    // opened from a control. The event then reaches the row stale, after the element that
    // has focus now updated the tree.
    const doc = ownerDocument(event.currentTarget as Element);
    const active = activeElement(doc);
    if (active != null && active !== doc.body && active !== getTarget(event.nativeEvent)) {
      // The cause was for this focus: a later one, such as tabbing back in, has its own.
      this.cause = undefined;
      return null;
    }
    const cause = this.cause ?? event.nativeEvent;
    // A focus event consumes the pending cause even when focus only moved from
    // a control back to its existing row. Otherwise that press leaks into the
    // next item reached with the keyboard.
    this.cause = undefined;
    // Another row took focus first.
    this.request = null;
    // Focus the keyboard, or the app, moves inside a row settles it, as a press does once its
    // click lands: settling on the press would replace what it pressed before the click. Right
    // after this handler, which can run while React renders, such as for an `autoFocus` input.
    if (
      getTarget(event.nativeEvent) !== event.currentTarget &&
      getHighlightReason(cause) !== REASONS.pointer
    ) {
      queueMicrotask(this.settleFocusInRow);
    }
    return cause;
  }

  /** Drops the request of a row that isn't rendered, such as once focus leaves the tree. */
  public dropRequest(): void {
    this.request = null;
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
          this.store.items.getItemDOMElement(focusedItemValue)?.focus({ preventScroll: true });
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
    const doc = ownerDocument(element);
    // Focus that moved meanwhile stays, so the list only passes on the focus it held for
    // the row. So does focus still in the row, as when StrictMode reattaches it with its
    // elements.
    if (this.hasFocusStayed(request, doc) && !contains(element, activeElement(doc))) {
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
    if (
      state.focusedItemValue !== itemValue ||
      !selectors.isItemFocusTarget(state, itemValue) ||
      !contains(element, active)
    ) {
      return;
    }
    // Read before the list takes focus, while the cells are still in the row.
    const position = active === element ? null : this.getRowPosition(itemValue, element, active!);
    this.holdFocus();
    const request: FocusRequest = {
      itemValue,
      activeElement: activeElement(ownerDocument(element)),
      then: position == null ? undefined : (row) => this.focusRowPosition(itemValue, row, position),
      renderedAgain: true,
    };
    // A `focusItem()` call waiting for its parent goes first: the row takes focus back if
    // the call doesn't.
    if (this.request?.awaitingParent) {
      this.request.previous = request;
    } else {
      this.request = request;
    }
  }

  /**
   * Updates the request of a row that isn't rendered as the state changes, dropping it once
   * the row can't take focus. Returns the item that a controlled change a `focusItem()` call
   * waited for made a focus target, to focus once the state settled.
   */
  public updateRequest(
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
      this.hasFocusStayed(request, ownerDocument(rootElement))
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
   * Whether focus is where it was when a row was asked to take it. Focus lost to `<body>`
   * counts as unmoved when the element that had it was removed, such as a closed menu's item.
   */
  private hasFocusStayed(request: FocusRequest, doc: Document): boolean {
    const active = activeElement(doc);
    const previous = request.activeElement;
    return (
      active === previous ||
      ((active == null || active === doc.body) && previous != null && !previous.isConnected)
    );
  }

  /** The element that has focus in the document of the tree. */
  private getActiveElement(): Element | null {
    const rootElement = this.store.context.rootRef.current;
    return rootElement == null ? null : activeElement(ownerDocument(rootElement));
  }

  /** Drops the request of a row that isn't rendered, as the tree unmounts. */
  public reset(): void {
    this.request = null;
    this.stopWatchingParentWait();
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
        // focus was, such as tabbing away and back.
        const doc = ownerDocument(rootElement);
        // Only the latest call has a listener, which goes even when the call ended already.
        const handleFocusIn = () => {
          this.stopWatchingParentWait();
          this.endParentWait(request);
        };
        doc.addEventListener('focusin', handleFocusIn, true);
        this.parentWaitCleanup = () => doc.removeEventListener('focusin', handleFocusIn, true);
      }
    },
    getFocusedValue: (): TreeItemValue | null => selectors.focusedItemValue(this.store.state),
  };
}
