import type * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement } from '@base-ui/utils/shadowDom';

/** The list that `ListFocus` moves focus in. `ListboxStore` is one. */
export interface ListFocusStore<E> {
  readonly state: Readonly<{
    itemFocused: boolean;
    listElement: HTMLElement | null;
    disabled?: boolean | undefined;
    items: { readonly size: number } | undefined;
  }>;
  readonly context: {
    readonly elementsRef: React.RefObject<Array<HTMLElement | null>>;
  };
  getValueAt: (index: number) => any;
  /** The position of the item with a value, or `-1`. */
  indexOfValue: (value: any) => number;
  /** The position of the item that holds the tab stop, or `null` when no item in the list does. */
  getActiveIndex: () => number | null;
  /** Highlights the item that is about to receive focus. */
  highlightItem: (index: number, event: E | undefined) => void;
  unhighlightItem: () => void;
  setActiveIndex: (index: number) => void;
  /** The item that receives focus when the list does. */
  getTabStopIndex: () => number;
  /**
   * Scrolls to an item, rendered or not. Returns `false` when the list can't, and the item's own
   * element is scrolled into view instead.
   */
  scrollToItem: (index: number) => boolean;
}

interface PendingFocus {
  /** The value of the item the list holds focus for. */
  value: any;
  /** Where the item last was, which is where focus stays when the item is removed. */
  lastIndex: number;
  /**
   * Whether to scroll the item into view when it renders. The list stays where it is for an item
   * that had focus and stopped rendering, since the user didn't ask to go back to it.
   */
  reveal: boolean;
}

/**
 * Decides where focus and the tab stop go in a list whose items come and go.
 *
 * A virtualized list renders only some of its items. When focus moves to one that isn't rendered,
 * or the focused item stops rendering, the list holds focus in its place and the item takes it
 * once it renders. When items are added, removed or reordered, focus and the tab stop follow the
 * item they were on. When that item is removed, focus stays at its position, and the tab stop
 * falls back to the item that receives focus by default.
 */
export class ListFocus<E = Event> {
  declare private readonly store: ListFocusStore<E>;

  private pending: PendingFocus | null = null;

  /** Whether the list received focus before any item was available to take it. */
  private awaitingItem: { fromPress: boolean } | null = null;

  constructor(store: ListFocusStore<E>) {
    this.store = store;
  }

  /**
   * Moves focus to the item if it exists. The list holds focus for an item that isn't rendered,
   * which takes it once it renders. Returns whether the item is there to receive focus.
   */
  moveTo(index: number, event: E | undefined) {
    const { store } = this;
    let element = this.getElement(index);
    if (!element && !(index >= 0 && index < this.getDataCount())) {
      return false;
    }
    this.cancel();
    // Highlighting calls `onItemHighlighted`, which can render other items synchronously. Focus is
    // still on the previous item then, so the destination has to be known by that time.
    const pending: PendingFocus = {
      value: store.getValueAt(index),
      lastIndex: index,
      reveal: true,
    };
    this.pending = pending;
    store.highlightItem(index, event);
    if (this.pending !== pending) {
      // The item took focus as soon as it rendered.
      return true;
    }
    const destination = store.indexOfValue(pending.value);
    if (!element?.isConnected) {
      element = this.getElement(destination);
    }
    if (element) {
      this.pending = null;
      this.focusElement(element, destination, true);
    } else if (this.getDataCount() > 0 && destination !== -1) {
      pending.reveal = !store.scrollToItem(destination);
      store.state.listElement?.focus({ preventScroll: true });
    } else {
      // Highlighting the item removed it, so there's nothing to hold focus for.
      this.pending = null;
      return false;
    }
    return true;
  }

  /**
   * The list element received focus, such as from a label press, or from a press on a gap between
   * items. Focus passes on to the item that holds the tab stop. A press leaves the list where it's
   * scrolled to.
   */
  listFocused(fromPress: boolean) {
    // The list holds focus until the item it's waiting for renders.
    if (this.pending || this.store.state.disabled) {
      return;
    }
    const index = this.store.getActiveIndex() ?? this.store.getTabStopIndex();
    const element = this.getElement(index);
    if (element) {
      this.awaitingItem = null;
      this.focusElement(element, index, !fromPress);
    } else if (this.getDataCount() === 0) {
      this.awaitingItem = { fromPress };
    } else if (!fromPress) {
      // The item isn't rendered, so highlight it to have it scrolled into view.
      this.moveTo(index, undefined);
    }
  }

  /** Whether the list holds focus for an item that isn't rendered. */
  isPending() {
    return this.pending !== null;
  }

  /** An item rendered. It takes focus when the list held it for that item. */
  itemMounted(element: HTMLElement | null, value: any) {
    const pending = this.pending;
    // The item is matched by its value, not its position: while items mount, an item can report
    // a position it doesn't end up at, such as during React 18's Strict Mode double render.
    if (!pending || !element || !Object.is(pending.value, value)) {
      return;
    }
    const index = this.store.indexOfValue(value);
    if (index === -1) {
      return;
    }
    pending.lastIndex = index;
    const listElement = this.store.state.listElement;
    if (!listElement || activeElement(listElement) !== listElement) {
      return;
    }
    this.focusElement(element, index, pending.reveal);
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
    // Focus was about to move from this item to another one, which takes it once it renders.
    if (this.pending) {
      listElement.focus({ preventScroll: true });
      return;
    }
    const index = this.store.indexOfValue(value);
    this.pending = {
      value,
      // An item that's no longer recorded has already given up its position, which is the tab
      // stop's, since the item has focus.
      lastIndex: index === -1 ? (this.store.getActiveIndex() ?? -1) : index,
      reveal: false,
    };
    listElement.focus({ preventScroll: true });
    // A list that can't take focus has nothing to hold.
    if (activeElement(listElement) !== listElement) {
      this.pending = null;
    }
  }

  /** Stops waiting for an item, such as when one receives focus or focus leaves the list. */
  cancel() {
    this.pending = null;
    this.awaitingItem = null;
  }

  /**
   * The rendered items, the data or the selection changed. Keeps the tab stop on an item that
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

    const listHasFocus = focusedElement != null && focusedElement === listElement;
    const dataCount = this.getDataCount();

    if (!store.state.itemFocused) {
      const awaitingItem = listHasFocus && !store.state.disabled ? this.awaitingItem : null;
      // While the window doesn't have focus, the list keeps the document's focus for an item that
      // stopped rendering, so the tab stop stays on that item while it's still in the data.
      const activeIndex = store.getActiveIndex();
      if (!awaitingItem && listHasFocus && activeIndex !== null && activeIndex < dataCount) {
        return;
      }
      const tabStopIndex = store.getTabStopIndex();
      store.setActiveIndex(tabStopIndex);
      if (awaitingItem) {
        const element = this.getElement(tabStopIndex);
        if (element) {
          this.awaitingItem = null;
          this.focusElement(element, tabStopIndex, !awaitingItem.fromPress);
        } else if (dataCount > 0 && !awaitingItem.fromPress) {
          // The data loaded before the item rendered, so highlight it to have it scrolled into view.
          this.moveTo(tabStopIndex, undefined);
        }
      }
      return;
    }

    // Items can move around the focused item, such as when reordering them, so the tab stop
    // follows the focused item to its new position.
    const focusedIndex = focusedElement ? getIndex(focusedElement) : undefined;
    if (focusedIndex != null) {
      // Unless focus is about to move from it to an item that's in the list.
      if (this.pending && store.indexOfValue(this.pending.value) !== -1) {
        return;
      }
      store.setActiveIndex(focusedIndex);
      return;
    }

    if (listHasFocus && this.pending) {
      const pending = this.pending;
      const pendingIndex = store.indexOfValue(pending.value);
      if (pendingIndex !== -1) {
        pending.lastIndex = pendingIndex;
        // The item the list holds focus for takes it when it's rendered by now.
        this.itemMounted(this.getElement(pendingIndex) ?? null, pending.value);
        return;
      }
      this.pending = null;
      // The item was removed, so focus goes to the one that took its position, or to the last
      // item when it was the last one.
      const neighborIndex = this.findItemAtOrBefore(pending.lastIndex);
      if (neighborIndex !== null) {
        this.moveTo(neighborIndex, undefined);
        return;
      }
    }

    const activeIndex = store.getActiveIndex() ?? -1;
    if (this.getElement(activeIndex)) {
      // The list has focus without holding it for the item, which is rendered.
      if (listHasFocus) {
        this.moveTo(activeIndex, undefined);
      }
      return;
    }
    // An item in the data that isn't rendered still exists.
    if (activeIndex >= 0 && activeIndex < dataCount) {
      return;
    }

    // The item that held the tab stop was removed and nothing took its position.
    const tabStopIndex = store.getTabStopIndex();
    if (listHasFocus && (dataCount > 0 || this.getElement(tabStopIndex))) {
      this.moveTo(tabStopIndex, undefined);
    } else {
      this.pending = null;
      store.setActiveIndex(tabStopIndex);
    }
  }

  /**
   * Focuses an item, and scrolls it into view by the smallest amount with `reveal`, since browsers
   * choose their own position for an element that `focus()` reveals, such as the middle of the
   * list.
   */
  private focusElement(element: HTMLElement, index: number, reveal: boolean) {
    element.focus({ preventScroll: true });
    if (reveal && !this.store.scrollToItem(index)) {
      // Not available in JSDOM.
      element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  private getElement(index: number) {
    return this.store.context.elementsRef.current[index];
  }

  private getDataCount() {
    return this.store.state.items?.size ?? 0;
  }

  /** The position of the item at `index`, or of the closest one before it, or `null`. */
  private findItemAtOrBefore(index: number): number | null {
    if (index < 0) {
      return null;
    }
    const dataCount = this.getDataCount();
    if (dataCount > 0) {
      return Math.min(index, dataCount - 1);
    }
    // Without data, the rendered items are the whole list.
    for (let position = index; position >= 0; position -= 1) {
      if (this.getElement(position)) {
        return position;
      }
    }
    return null;
  }
}
