import type * as React from 'react';
import { ReactStore, createSelector } from '@base-ui/utils/store';
import type { ListboxRoot } from './root/ListboxRoot';
import type { ListboxItems } from './items/createItems';
import { createChangeEventDetails } from '../internals/createBaseUIEventDetails';
import { ListFocus } from './utils/listFocus';
import type { ListKeyCommand } from './utils/listKeyCommand';
import { ListSelection } from './utils/listSelection';
import { RenderedItems } from './utils/renderedItems';
import type { PressModifiers, SelectionItems } from './utils/listSelection';
import type { RenderedItem } from './utils/renderedItems';

export type State = {
  id: string | undefined;
  labelId: string | undefined;
  /** `'opt-in'` when pressing an item without a modifier replaces the selection. */
  multiple: boolean | 'opt-in';

  /** The selected values. An array even when `multiple` is `false`. */
  value: any[];

  /** The item that holds the tab stop. It stays set when focus leaves the list. */
  activeIndex: number | null;
  /** Whether an item has focus. Only then is the active item highlighted. */
  itemFocused: boolean;
  /** The item under the pointer. It's highlighted until a key press or focus leaving clears it. */
  hoveredIndex: number | null;
  /**
   * Every item, including those that aren't rendered, when they're passed to `Listbox.Root`.
   */
  items: ListboxItems | undefined;
  /** Whether the item that holds the tab stop is rendered. */
  activeItemRendered: boolean;

  listElement: HTMLElement | null;

  orientation: 'vertical' | 'horizontal';

  disabled: boolean;
  highlightItemOnHover: boolean;
};

/** The part of the state that the root owns and keeps in sync with its props. */
type RootState = Pick<
  State,
  'id' | 'multiple' | 'value' | 'orientation' | 'disabled' | 'highlightItemOnHover' | 'items'
>;

export type Context = {
  /** Returns `false` when the change was canceled. */
  setValue: (nextValue: any, eventDetails: ListboxRoot.ChangeEventDetails) => boolean;
  /** The event that caused the current `activeIndex` update, read by `onItemHighlighted`. */
  highlightEvent: Event | undefined;
  /**
   * Reports the highlighted item to `onItemHighlighted` when it changed, or even when it didn't
   * with `again`. Called once the rendered items have registered, which a report made while they
   * change waits for.
   */
  reportHighlightedItem: ((again?: boolean) => void) | undefined;
  /** The rendered items' elements, by position. */
  elementsRef: React.RefObject<Array<HTMLElement | null>>;
};

/**
 * The highlighted item: the item under the pointer, or the focused item when the pointer isn't
 * over an item.
 */
export function getHighlightedIndex(state: State) {
  return state.hoveredIndex ?? (state.itemFocused ? state.activeIndex : null);
}

const selectedValueSets = new WeakMap<any[], Set<any>>();

/**
 * The selected values as a set, built once per `value` array, so that checking whether an item is
 * selected doesn't scan the selection.
 */
export function getSelectedValueSet(value: any[]) {
  let set = selectedValueSets.get(value);
  if (!set) {
    set = new Set(value);
    selectedValueSets.set(value, set);
  }
  return set;
}

export const selectors = {
  id: createSelector((state: State) => state.id),
  labelId: createSelector((state: State) => state.labelId),
  multiple: createSelector((state: State) => state.multiple),

  value: createSelector((state: State) => state.value),

  isActive: createSelector((state: State, index: number) => state.activeIndex === index),
  isHighlighted: createSelector(
    (state: State, index: number) => getHighlightedIndex(state) === index,
  ),

  isSelected: createSelector((state: State, itemValue: any) =>
    getSelectedValueSet(state.value).has(itemValue),
  ),

  items: createSelector((state: State) => state.items),
  activeItemRendered: createSelector((state: State) => state.activeItemRendered),

  orientation: createSelector((state: State) => state.orientation),

  disabled: createSelector((state: State) => state.disabled),
};

export class ListboxStore extends ReactStore<Readonly<State>, Context, typeof selectors> {
  constructor(rootState: RootState) {
    super(
      {
        ...rootState,
        labelId: undefined,
        activeIndex: null,
        itemFocused: false,
        hoveredIndex: null,
        activeItemRendered: false,
        listElement: null,
      },
      createInitialContext(),
      selectors,
    );
  }

  /** The rendered items, which are the list's data when the root has no `items`. */
  private rendered = new RenderedItems();

  /** Every item's value and disabled state, from `items` or else from the rendered items. */
  private get data() {
    return this.state.items ?? this.rendered;
  }

  /** The selection gestures. They commit the next selected values through `setValue`. */
  private selection = new ListSelection<MouseEvent | KeyboardEvent>({
    getValue: () => this.state.value,
    getItems: () => this.selectionItems,
    getMultiple: () => this.state.multiple,
    getDefaultAnchor: () => this.getTabStopIndex(),
    commit: (nextValue, reason, event) => {
      const accepted = this.context.setValue(nextValue, createChangeEventDetails(reason, event));
      if (accepted) {
        // The selection no longer follows focus to an item the list is still waiting for.
        this.focus.forgetNavigation();
      }
      return accepted;
    },
  });

  /** Moves focus to items, waiting for those that aren't rendered yet. */
  private focus = new ListFocus<Event>(this, {
    highlight: (index, event) => this.highlightItem(index, event),
    // In opt-in mode, the selection follows focus (the APG alternative multiple selection
    // model), however the user navigated to the item.
    onNavigate: (index, event) => {
      if (this.state.multiple === 'opt-in') {
        this.selection.moveTo(index, event as MouseEvent | KeyboardEvent);
      }
    },
    setActiveIndex: (index) => this.setActiveIndex(index),
    getTabStopIndex: () => this.getTabStopIndex(),
  });

  /**
   * The item that receives focus when the list does: the first selected item, or the first item
   * that isn't disabled when nothing is selected, as the APG listbox pattern describes.
   */
  private getTabStopIndex(): number {
    const { items, value } = this.state;
    let tabStopIndex = -1;
    if (items) {
      tabStopIndex = this.getFirstSelectedIndex(items, value);
    } else if (value.length > 0) {
      const selectedValues = getSelectedValueSet(value);
      tabStopIndex = this.rendered.findIndex((itemValue) => selectedValues.has(itemValue));
    }
    if (tabStopIndex !== -1) {
      return tabStopIndex;
    }
    const count = this.getCount();
    for (let index = 0; index < count; index += 1) {
      // A position without an item isn't one that can hold the tab stop.
      if (this.hasItemAt(index) && !this.data.isDisabled(index)) {
        return index;
      }
    }
    return 0;
  }

  private firstSelected: { items: ListboxItems; value: any[]; index: number } | undefined;

  /**
   * The position in `items` of the first selected item, or `-1`. It's kept for the same items and
   * selection, since a virtualized list asks for it whenever the rendered items change, and
   * finding it looks up every selected value.
   */
  private getFirstSelectedIndex(items: ListboxItems, value: any[]): number {
    const cached = this.firstSelected;
    if (cached?.items === items && cached.value === value) {
      return cached.index;
    }
    let index = -1;
    for (const selectedValue of value) {
      const selectedIndex = items.indexOf(selectedValue);
      if (selectedIndex !== -1 && (index === -1 || selectedIndex < index)) {
        index = selectedIndex;
      }
    }
    this.firstSelected = { items, value, index };
    return index;
  }

  /**
   * A rendered item's value, disabled state or label changed. Updates the rendered record when the
   * root has no `items`, moves the tab stop back to the item that should hold it unless an item
   * has focus, and reports the highlighted item when it has another value now.
   */
  itemPropsChanged(index: number, item: RenderedItem) {
    if (!this.state.items) {
      this.rendered.set(index, item);
    }
    if (!this.state.itemFocused) {
      this.setActiveIndex(this.getTabStopIndex());
    }
    this.context.reportHighlightedItem?.();
  }

  /** Logs a development error when another connected rendered item has the same value. */
  reportDuplicateValue(index: number) {
    if (process.env.NODE_ENV !== 'production' && !this.state.items) {
      this.rendered.reportDuplicateOf(
        index,
        (otherIndex) => this.context.elementsRef.current[otherIndex]?.isConnected === true,
      );
    }
  }

  /**
   * Moves the tab stop without changing whether an item has focus, and records the event that
   * caused it, so `onItemHighlighted` can report the reason.
   */
  private setActiveIndex(index: number | null, event?: Event) {
    this.updateWithEvent(
      { activeIndex: index, activeItemRendered: this.isItemRendered(index) },
      event,
    );
  }

  /**
   * The items the selection gestures select from: the rendered items' values and disabled states,
   * and, with `items`, those of the items that aren't rendered.
   */
  private selectionItems = createSelectionItems(this);

  /**
   * Whether the item at a position is disabled, by the root or on its own. With `items`, the data
   * decides, so the answer is the same whether or not the item is rendered.
   */
  isItemDisabled(index: number): boolean {
    return this.state.disabled || this.data.isDisabled(index);
  }

  /**
   * A press on an item, from a pointer or the keyboard, whether the item handled it or the list
   * did while holding focus for it. A disabled item ignores it.
   */
  pressItem(index: number, modifiers: PressModifiers, event: MouseEvent | KeyboardEvent) {
    if (!this.isItemDisabled(index)) {
      this.selection.press(index, modifiers, event);
    }
  }

  /** The value of the item at a position. */
  getValueAt(index: number): any {
    return this.data.valueAt(index);
  }

  /** Whether there's an item at a position, rendered or not. */
  hasItemAt(index: number): boolean {
    const { items } = this.state;
    return items ? index >= 0 && index < items.size : this.rendered.has(index);
  }

  /** How many items the list has, including those that aren't rendered. */
  getCount(): number {
    return this.data.size;
  }

  /**
   * The label of the item at a position, used by typeahead. Without `items`, it's the item's
   * `label`, or else its current text, which changes as the item renders other content.
   */
  getLabelAt(index: number): string | null {
    const { items } = this.state;
    if (items) {
      return items.getLabel(index);
    }
    return this.rendered.getLabel(index) ?? getItemText(this.context.elementsRef.current[index]);
  }

  /**
   * The position of a rendered item, given the position it rendered with. React 18 renders twice
   * in Strict Mode, which leaves a position guessed from the render order wrong until the list
   * corrects it, so the item's value locates it meanwhile.
   */
  private getItemIndex(index: number, value: any): number {
    if (Object.is(this.getValueAt(index), value)) {
      return index;
    }
    const indexOfValue = this.indexOfValue(value);
    return indexOfValue === -1 ? index : indexOfValue;
  }

  /** The position of the item with a value, or `-1`. */
  indexOfValue(value: any): number {
    return this.data.indexOf(value);
  }

  /** Whether the list holds focus for an item that isn't rendered. */
  isHoldingFocus(): boolean {
    return this.state.activeIndex !== null && this.focus.isPending();
  }

  /** Executes a resolved keyboard command, coordinating focus and selection together. */
  runKeyCommand(command: ListKeyCommand, event: KeyboardEvent) {
    switch (command.type) {
      case 'move':
        if (command.focusOnly) {
          this.focus.moveTo(command.index, event);
        } else {
          this.focus.navigateTo(command.index, event);
        }
        break;
      case 'extend': {
        // The command extends from the item that has focus, so there is one.
        const focusedIndex = this.state.activeIndex as number;
        this.focus.moveTo(command.index, event);
        this.selection.extendTo(command.index, focusedIndex, event);
        break;
      }
      case 'selectRange':
        this.selection.selectRange(command.from, command.to, command.focusIndex, event);
        this.focus.moveTo(command.focusIndex, event);
        break;
      case 'selectAll':
        this.selection.selectAll(event);
        break;
      default:
    }
  }

  /** Moves focus to an item the user navigated to, such as by typing. */
  navigateToItem(index: number, event: Event) {
    this.focus.navigateTo(index, event);
  }

  /**
   * Handles Space, Enter, or Option+Space while the list holds focus for an item that isn't
   * rendered. Reports the item as highlighted again so a virtualized list scrolls it into view.
   */
  pressHeldItem(modifiers: PressModifiers, event: KeyboardEvent) {
    const heldIndex = this.state.activeIndex;
    if (heldIndex === null) {
      return;
    }
    // The item is reported as highlighted again to have it scrolled into view, where it takes
    // focus, so that the user can tell which item the key pressed. Taking the highlight back from
    // a hovered item reports it too.
    if (getHighlightedIndex(this.state) === heldIndex) {
      this.reportHighlightedItemAgain(event);
    } else {
      this.hoverItem(null, event);
    }
    this.pressItem(heldIndex, modifiers, event);
  }

  /** The list element received focus; passes it on to the tab stop item. */
  focusList(event: Event, fromPress: boolean) {
    this.focus.listFocused(event, fromPress);
  }

  /** Focus left the list. Cancels any pending handoff and updates highlight and tab stop. */
  leaveList(options: { unhighlight: boolean; resetTabStop: boolean }, event: Event) {
    this.focus.cancel();
    if (options.unhighlight) {
      this.unhighlightItem(event);
    }
    if (options.resetTabStop) {
      this.setActiveIndex(this.getTabStopIndex(), event);
    }
  }

  /** An item received DOM focus. */
  focusItem(index: number, value: any, event: Event) {
    const focusedIndex = this.focus.getFocusedIndex(this.getItemIndex(index, value));
    this.highlightItem(focusedIndex, event);
    this.focus.itemFocused(focusedIndex);
  }

  /** Highlights the focused item on a key press handled by the item itself. */
  itemKeyDown(index: number, event: KeyboardEvent) {
    this.highlightItem(index, event);
  }

  /**
   * Records pointer movement over an item. Returns `true` when the item should also take focus
   * (focus is already inside the list and selection isn't opt-in).
   */
  hoverItemByPointer(
    index: number,
    options: { isFocused: boolean; focusInList: boolean },
    event: MouseEvent,
  ): boolean {
    const { multiple, hoveredIndex, itemFocused, activeIndex } = this.state;
    // The pointer moved within the item that already has focus and the highlight.
    if (
      options.isFocused &&
      multiple !== 'opt-in' &&
      hoveredIndex === null &&
      itemFocused &&
      activeIndex === index
    ) {
      return false;
    }
    // Hovering only moves focus once focus is in the list, so it never takes focus from another
    // control. Until then, the hovered item is highlighted without focus. Opt-in mode never moves
    // focus on hover, since arrow keys move the selection from the focused item.
    if (options.focusInList && multiple !== 'opt-in') {
      this.highlightItem(index, event);
      return true;
    }
    this.hoverItem(index, event);
    return false;
  }

  /** Clears the hover highlight if one is active. */
  clearHover(event?: Event) {
    if (this.state.hoveredIndex !== null) {
      this.hoverItem(null, event);
    }
  }

  /**
   * Synchronizes the store with the rendered items, data, and selection.
   * Called from `CompositeList`'s `onMapChange` (with `map`) and when `value` or `items` change.
   */
  syncRenderedItems(map?: Map<Element, RenderedItem & { index: number }>) {
    // Without `items`, the rendered items are the data.
    if (map && !this.state.items) {
      this.rendered.replaceAll(map.values());
    }
    this.focus.itemsChanged((element) => map?.get(element)?.index);
    this.set('activeItemRendered', this.isItemRendered(this.state.activeIndex));
    this.context.reportHighlightedItem?.();
  }

  /** An item rendered. It takes focus when the list held it for that item. */
  itemMounted(index: number, element: HTMLElement | null) {
    this.focus.itemMounted(index, element);
  }

  /** An item is about to stop rendering. Holds focus in the list if it was focused. */
  itemUnmounting(element: HTMLElement | null, value: any) {
    this.focus.itemUnmounting(element, value);
  }

  /**
   * Highlights the item that has focus, or is about to receive it. The highlight moves with focus,
   * so the hovered item is forgotten until the pointer moves again.
   */
  private highlightItem(index: number, event?: Event) {
    this.updateWithEvent(
      {
        activeIndex: index,
        activeItemRendered: this.isItemRendered(index),
        itemFocused: true,
        hoveredIndex: null,
      },
      event,
    );
  }

  /**
   * Records the item under the pointer, or `null` when the pointer leaves the list.
   */
  private hoverItem(index: number | null, event?: Event) {
    this.updateWithEvent({ hoveredIndex: index }, event);
  }

  /**
   * Removes the highlight when focus leaves the items. The hovered item is forgotten too, so
   * nothing is highlighted until the pointer moves again.
   */
  unhighlightItem(event?: Event) {
    this.updateWithEvent({ itemFocused: false, hoveredIndex: null }, event);
  }

  /**
   * Reports the highlighted item to `onItemHighlighted` again though it didn't change, so that a
   * virtualized list scrolls an item that isn't rendered into view.
   */
  private reportHighlightedItemAgain(event: Event) {
    this.context.highlightEvent = event;
    this.context.reportHighlightedItem?.(true);
    this.context.highlightEvent = undefined;
  }

  private isItemRendered(index: number | null): boolean {
    return index !== null && this.context.elementsRef.current[index]?.isConnected === true;
  }

  /** Updates the state while `onItemHighlighted` can read the event that caused the change. */
  private updateWithEvent<Key extends keyof State>(
    values: Pick<State, Key>,
    event: Event | undefined,
  ) {
    this.context.highlightEvent = event;
    this.update(values);
    this.context.highlightEvent = undefined;
  }
}

/**
 * The text of an item as assistive technology reads it: without the content hidden from it, such
 * as a `Listbox.ItemIndicator`.
 */
function getItemText(element: HTMLElement | null | undefined): string | null {
  if (!element) {
    return null;
  }
  const text = element.querySelector('[aria-hidden="true"]')
    ? collectVisibleText(element)
    : element.textContent;
  return text.trim();
}

function collectVisibleText(node: Node): string {
  let text = '';
  node.childNodes.forEach((child) => {
    if (child.nodeType === 3) {
      text += child.nodeValue;
    } else if (child.nodeType === 1 && (child as Element).getAttribute('aria-hidden') !== 'true') {
      text += collectVisibleText(child);
    }
  });
  return text;
}

function createSelectionItems(store: ListboxStore): SelectionItems {
  return {
    get count() {
      return store.getCount();
    },
    getValue: (index) => store.getValueAt(index),
    indexOfValue: (value) => store.indexOfValue(value),
    isDisabled: (index) => store.isItemDisabled(index),
    get keepsDisabled() {
      return store.state.multiple !== false;
    },
    get indexed() {
      return store.state.items != null;
    },
  };
}

function createInitialContext(): Context {
  return {
    setValue: () => true,
    highlightEvent: undefined,
    reportHighlightedItem: undefined,
    elementsRef: { current: [] },
  };
}
