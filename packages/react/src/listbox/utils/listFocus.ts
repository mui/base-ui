import type * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement } from '@base-ui/utils/shadowDom';
import { resolveItemReference } from './itemReference';
import type { ItemReference, ItemReferenceSource } from './itemReference';

/** The list that `ListFocus` moves focus in. `ListboxStore` is one. */
export interface ListFocusStore<E> extends ItemReferenceSource {
  readonly state: Readonly<{
    activeIndex: number | null;
    itemFocused: boolean;
    listElement: HTMLElement | null;
    disabled?: boolean | undefined;
  }>;
  readonly context: {
    readonly elementsRef: React.RefObject<Array<HTMLElement | null>>;
  };
  /** Highlights the item that is about to receive focus. */
  highlightItem: (index: number, event: E | undefined) => void;
  unhighlightItem: () => void;
  setActiveIndex: (index: number) => void;
  /** The item that receives focus when the list does. */
  getTabStopIndex: () => number;
}

interface PendingFocus {
  /** The item the list holds focus for. */
  item: ItemReference;
  /** Where the item last was, which is where focus stays when the item is removed. */
  lastIndex: number;
}

/**
 * Decides where focus and the tab stop go in a list whose items come and go.
 *
 * When items are added, removed or reordered, focus and the tab stop follow the item they were
 * on. When the focused item stops rendering, the list holds focus in its place until the items
 * have registered again: the item takes it back when it rendered again, and otherwise focus
 * stays at its position, and the tab stop falls back to the item that receives focus by default.
 */
export class ListFocus<E = Event> {
  declare private readonly store: ListFocusStore<E>;

  private pending: PendingFocus | null = null;

  /** Whether the list received focus before any item was available to take it. */
  private awaitingItem: { fromPress: boolean } | null = null;

  /** The position of the item that focus is being moved to, while its element takes focus. */
  private focusingIndex: number | null = null;

  constructor(store: ListFocusStore<E>) {
    this.store = store;
  }

  /** Moves focus to the item if it exists. */
  moveTo(index: number, event: E | undefined) {
    const element = this.getElement(index);
    if (!element) {
      return false;
    }
    this.pending = null;
    this.awaitingItem = null;
    this.store.highlightItem(index, event);
    this.focusElement(element, index);
    return true;
  }

  /**
   * The list element received focus, such as from a label press, or from a press on a gap between
   * items. Focus passes on to the item that holds the tab stop. A press leaves the list where it's
   * scrolled to.
   */
  listFocused(fromPress: boolean) {
    // The list holds focus until the items have registered again.
    if (this.pending || this.store.state.disabled) {
      return;
    }
    const index = this.store.state.activeIndex ?? this.store.getTabStopIndex();
    const element = this.getElement(index);
    if (element) {
      this.awaitingItem = null;
      focusAndReveal(element, fromPress);
    } else {
      this.awaitingItem = { fromPress };
    }
  }

  /** Whether the list holds focus for an item that stopped rendering. */
  isPending() {
    return this.pending !== null;
  }

  /** An item rendered. It takes focus when the list held it for that item. */
  itemMounted(element: HTMLElement | null, value: any) {
    const pending = this.pending;
    // The item is matched by its value, not its position: while items mount, an item can report
    // a position it doesn't end up at, such as during React 18's Strict Mode double render.
    if (!pending || !element || !Object.is(pending.item.value, value)) {
      return;
    }
    const index = this.resolvePending(pending);
    if (index === -1) {
      return;
    }
    const listElement = this.store.state.listElement;
    if (!listElement || activeElement(listElement) !== listElement) {
      return;
    }
    // The user didn't ask to go back to the item, so the list stays where it was scrolled to.
    this.focusElement(element, index, true);
  }

  private focusElement(element: HTMLElement, index: number, preventScroll = false) {
    this.focusingIndex = index;
    try {
      focusAndReveal(element, preventScroll);
    } finally {
      this.focusingIndex = null;
    }
  }

  /**
   * The position of an item that is receiving focus. An item that moved when the items changed
   * can take focus before it renders with its new position, which `index` is then behind.
   */
  getFocusedIndex(index: number) {
    return this.focusingIndex ?? index;
  }

  /**
   * An item is about to stop rendering. When it has focus, the list takes it and holds it until
   * the item renders again, or another item takes its place.
   */
  itemUnmounting(element: HTMLElement | null, value: any) {
    const listElement = this.store.state.listElement;
    if (!element || !listElement || activeElement(element) !== element) {
      return;
    }
    // A disabled list takes focus without forwarding it. When the window has lost focus,
    // the list waits until the window regains focus to pass it on to the tab stop.
    if (this.store.state.disabled || !this.store.state.itemFocused) {
      // The unmounting item's blur handler may no longer run.
      this.store.unhighlightItem();
      listElement.focus({ preventScroll: true });
      this.awaitingItem = null;
      return;
    }
    const index = this.store.indexOfValue(value);
    this.pending = {
      item: { index, value },
      // An item that's no longer recorded has already given up its position, which is the tab
      // stop's, since the item has focus.
      lastIndex: index === -1 ? (this.store.state.activeIndex ?? -1) : index,
    };
    listElement.focus({ preventScroll: true });
    // A list that can't take focus has nothing to hold.
    if (activeElement(listElement) !== listElement) {
      this.pending = null;
    }
  }

  /** An item received focus, however it got there. */
  itemFocused() {
    this.pending = null;
    this.awaitingItem = null;
  }

  /** Stops waiting for an item, such as when focus leaves the list. */
  cancel() {
    this.pending = null;
    this.awaitingItem = null;
  }

  /**
   * The rendered items or the selection changed. Keeps the tab stop on an item that
   * exists: the item that receives focus by default while no item has focus, and the focused item
   * otherwise, wherever it moved to. `getIndex` returns the position of a rendered item's element.
   */
  itemsChanged(getIndex: (element: Element) => number | undefined) {
    const { store } = this;
    const listElement = store.state.listElement;
    // A focused slotted item belongs to the light DOM, so the list's shadow root can report no focus.
    const focusedElement = listElement
      ? (activeElement(listElement) ?? activeElement(ownerDocument(listElement)))
      : null;

    if (!store.state.itemFocused) {
      const tabStopIndex = store.getTabStopIndex();
      store.setActiveIndex(tabStopIndex);
      if (
        this.awaitingItem &&
        !store.state.disabled &&
        listElement != null &&
        focusedElement === listElement
      ) {
        const element = this.getElement(tabStopIndex);
        if (element) {
          const { fromPress } = this.awaitingItem;
          this.awaitingItem = null;
          this.focusElement(element, tabStopIndex, fromPress);
        }
      }
      return;
    }

    // Items can move around the focused item, such as when reordering them, so the tab stop
    // follows the focused item to its new position.
    const focusedIndex = focusedElement ? getIndex(focusedElement) : undefined;
    if (focusedIndex != null) {
      store.setActiveIndex(focusedIndex);
      return;
    }

    const listHasFocus = focusedElement != null && focusedElement === listElement;
    // The list holds focus for an item that stopped rendering, and items were added or removed
    // around it, so the tab stop follows it to its new position.
    let pendingRemoved = false;
    if (listHasFocus && this.pending) {
      const pending = this.pending;
      const pendingIndex = this.resolvePending(pending);
      if (pendingIndex === -1) {
        this.pending = null;
        pendingRemoved = true;
        // The item was removed, so focus goes to the one that took its position, or to the last
        // item when it was the last one.
        const neighborIndex = this.findItemAtOrBefore(pending.lastIndex);
        if (neighborIndex !== null) {
          this.moveTo(neighborIndex, undefined);
          return;
        }
      } else if (pendingIndex !== store.state.activeIndex) {
        store.setActiveIndex(pendingIndex);
        this.itemMounted(this.getElement(pendingIndex) ?? null, pending.item.value);
        return;
      }
    }

    const activeIndex = pendingRemoved ? -1 : (store.state.activeIndex ?? -1);
    if (this.getElement(activeIndex)) {
      // The list held focus for this item, which rendered at another position.
      if (listHasFocus) {
        this.moveTo(activeIndex, undefined);
      }
      return;
    }

    // The item that held the tab stop was removed and nothing took its position.
    const tabStopIndex = store.getTabStopIndex();
    if (listHasFocus && this.getElement(tabStopIndex)) {
      this.moveTo(tabStopIndex, undefined);
    } else {
      this.pending = null;
      store.setActiveIndex(tabStopIndex);
    }
  }

  private getElement(index: number) {
    return this.store.context.elementsRef.current[index];
  }

  /** The position of the item at `index`, or of the closest one before it, or `null`. */
  private findItemAtOrBefore(index: number): number | null {
    if (index < 0) {
      return null;
    }
    for (let position = index; position >= 0; position -= 1) {
      if (this.getElement(position)) {
        return position;
      }
    }
    return null;
  }

  /** Looks up where a pending item is now, updating its remembered index. */
  private resolvePending(pending: PendingFocus): number {
    pending.item.index = resolveItemReference(this.store, pending.item);
    if (pending.item.index !== -1) {
      pending.lastIndex = pending.item.index;
    }
    return pending.item.index;
  }
}

/**
 * Focuses an item and scrolls it into view by the smallest amount, since browsers choose their own
 * position for an element that `focus()` reveals, such as the middle of the list.
 */
function focusAndReveal(element: HTMLElement, preventScroll: boolean) {
  element.focus({ preventScroll: true });
  if (!preventScroll) {
    // Not available in JSDOM.
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
}
