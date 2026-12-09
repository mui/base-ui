import type * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement } from '@base-ui/utils/shadowDom';
import { createItemReference, resolveItemReference } from './itemReference';
import type { ItemReference, ItemReferenceSource } from './itemReference';

/** The list that `ListFocus` moves focus in. `ListboxStore` is one. */
export interface ListFocusStore<E> extends ItemReferenceSource {
  readonly state: Readonly<{
    activeIndex: number | null;
    itemFocused: boolean;
    listElement: HTMLElement | null;
    items: { readonly size: number } | undefined;
  }>;
  readonly context: {
    readonly elementsRef: React.RefObject<Array<HTMLElement | null>>;
  };
  /** Highlights the item that is about to receive focus. */
  highlightItem: (index: number, event: E | undefined) => void;
  /** Called once an item that the user navigated to has focus. */
  itemNavigated: (index: number, event: E) => void;
  setActiveIndex: (index: number) => void;
  /** The item that receives focus when the list does. */
  getTabStopIndex: () => number;
}

interface PendingFocus<E> {
  /** The item the list holds focus for. */
  item: ItemReference;
  /** Where the item last was, which is where focus stays when the item is removed. */
  lastIndex: number;
  /** Set when the user navigated to the item, to report it once the item has focus. */
  event: E | undefined;
  /**
   * Whether the item had focus and stopped rendering, as opposed to focus moving to an item that
   * isn't rendered yet.
   */
  held: boolean;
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

  private pending: PendingFocus<E> | null = null;

  /** The position of the item that focus is being moved to, while its element takes focus. */
  private focusingIndex: number | null = null;

  constructor(store: ListFocusStore<E>) {
    this.store = store;
  }

  /**
   * Moves focus to an item the user navigated to, such as with an arrow key or by typing.
   * `onNavigate` runs once the item has focus, which is right away when it's rendered.
   */
  navigateTo(index: number, event: E) {
    this.focusItem(index, event, true);
  }

  /** Moves focus to an item without it counting as navigation. */
  moveTo(index: number, event: E | undefined) {
    this.focusItem(index, event, false);
  }

  private focusItem(index: number, event: E | undefined, navigation: boolean) {
    const { store } = this;
    this.pending = null;
    store.highlightItem(index, event);

    const element = this.getElement(index);
    if (element) {
      this.focusElement(element, index);
      if (navigation) {
        store.itemNavigated(index, event as E);
      }
      return;
    }

    this.pending = {
      item: createItemReference(this.store, index),
      lastIndex: index,
      event: navigation ? event : undefined,
      held: false,
    };
    this.store.state.listElement?.focus({ preventScroll: true });
  }

  /**
   * The list element received focus, such as from a label press, or from a press on a gap between
   * items. Focus passes on to the item that holds the tab stop. A press leaves the list where it's
   * scrolled to.
   */
  listFocused(event: E, fromPress: boolean) {
    // The list holds focus until the item it's waiting for renders.
    if (this.pending) {
      return;
    }
    const index = this.store.state.activeIndex ?? this.store.getTabStopIndex();
    const element = this.getElement(index);
    if (element) {
      focusAndReveal(element, fromPress);
    } else if (!fromPress && this.getDataCount() > 0) {
      // The item isn't rendered, so highlight it to have it scrolled into view.
      this.moveTo(index, event);
    }
  }

  /** Whether the list holds focus for an item that isn't rendered. */
  isPending() {
    return this.pending !== null;
  }

  /** An item rendered. It takes focus when the list held it for that item. */
  itemMounted(index: number, element: HTMLElement | null) {
    const pending = this.pending;
    // Another item may have taken the position of the one the list holds focus for.
    if (!pending || this.resolvePending(pending) !== index || !element) {
      return;
    }
    const listElement = this.store.state.listElement;
    if (activeElement(ownerDocument(listElement)) !== listElement) {
      return;
    }
    // The user didn't ask to go back to an item that the list held focus for, so the list stays
    // where it was scrolled to.
    this.focusElement(element, index, pending.held);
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
    if (!element || !listElement || activeElement(ownerDocument(element)) !== element) {
      return;
    }
    // The window lost focus, which leaves the document's focus on the item. The list takes it
    // without holding it, and passes it on to the tab stop when the window gets focus back.
    if (!this.store.state.itemFocused) {
      listElement.focus({ preventScroll: true });
      return;
    }
    const index = this.store.indexOfValue(value);
    this.pending = {
      item: { index, value },
      // A rendered item that isn't in the data has already given up its position, which is the
      // tab stop's, since the item has focus.
      lastIndex: index === -1 ? (this.store.state.activeIndex ?? -1) : index,
      event: undefined,
      held: true,
    };
    listElement.focus({ preventScroll: true });
    // A list that can't take focus, such as a disabled one, has nothing to hold.
    if (activeElement(ownerDocument(listElement)) !== listElement) {
      this.pending = null;
    }
  }

  /** An item received focus, however it got there. */
  itemFocused(index: number) {
    const pending = this.pending;
    const pendingIndex = pending ? this.resolvePending(pending) : undefined;
    this.pending = null;
    if (pending?.event !== undefined && pendingIndex === index) {
      this.store.itemNavigated(index, pending.event);
    }
  }

  /**
   * The user navigated to an item that the list is still waiting for, then changed the selection
   * another way, so the item takes focus without it counting as navigation.
   */
  forgetNavigation() {
    if (this.pending) {
      this.pending.event = undefined;
    }
  }

  /** Stops waiting for an item, such as when focus leaves the list. */
  cancel() {
    this.pending = null;
  }

  /**
   * The rendered items, the data or the selection changed. Keeps the tab stop on an item that
   * exists: the item that receives focus by default while no item has focus, and the focused item
   * otherwise, wherever it moved to. `getIndex` returns the position of a rendered item's element.
   */
  itemsChanged(getIndex: (element: Element) => number | undefined) {
    const { store } = this;
    const listElement = store.state.listElement;
    const focusedElement = listElement ? activeElement(ownerDocument(listElement)) : null;

    if (!store.state.itemFocused) {
      // While the window doesn't have focus, the list keeps the document's focus for an item that
      // stopped rendering, so the tab stop stays on that item while it's still in the data.
      const tabStopIndex = store.state.activeIndex;
      const keepsTabStop =
        focusedElement != null &&
        focusedElement === listElement &&
        tabStopIndex != null &&
        tabStopIndex < this.getDataCount();
      if (!keepsTabStop) {
        store.setActiveIndex(store.getTabStopIndex());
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
    // The list holds focus for an item that isn't rendered, and items were added or removed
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
        this.itemMounted(pendingIndex, this.getElement(pendingIndex) ?? null);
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
    // An item in the data that isn't rendered still exists.
    const dataCount = this.getDataCount();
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

  /** Looks up where a pending item is now, updating its remembered index. */
  private resolvePending(pending: PendingFocus<E>): number {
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
