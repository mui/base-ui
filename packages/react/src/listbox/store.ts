import type * as React from 'react';
import { ReactStore } from '@base-ui/utils/store';
import { error } from '@base-ui/utils/error';
import type { ListboxRoot } from './root/ListboxRoot';
import type { ListboxItems } from './items/createItems';
import { createChangeEventDetails } from '../internals/createBaseUIEventDetails';
import { ListFocus } from './utils/listFocus';
import type { ListKeyCommand } from './utils/listKeyCommand';
import { ListSelection, getSelectedValueSet } from './utils/listSelection';
import { RenderedItems } from './utils/renderedItems';
import type { ItemSource } from './utils/itemSource';
import type { PressModifiers, SelectionReason } from './utils/listSelection';
import type { RenderedItem } from './utils/renderedItems';

export type State = {
  id: string | undefined;
  labelId: string | undefined;
  /** `'opt-in'` when pressing an item without a modifier replaces the selection. */
  multiple: boolean | 'opt-in';

  /** The selected values. An array even when `multiple` is `false`. */
  value: any[];

  /**
   * The value of the item that holds the tab stop, or `NONE`. It stays set when focus leaves the
   * list.
   */
  activeValue: any;
  /** Whether an item has focus. Only then is the active item highlighted. */
  itemFocused: boolean;
  /**
   * The value of the item under the pointer, which is highlighted until a key press or focus
   * leaving clears it to `NONE`. `OFF_ITEMS` once the pointer moved off the items, onto other
   * content of the list such as a group label or out of the list, when nothing is highlighted.
   */
  hoveredValue: any;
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
  /** The event that caused the current highlight update, read by `onItemHighlighted`. */
  highlightEvent: Event | undefined;
  /**
   * Reports the highlighted item to `onItemHighlighted` when it changed, or even when it didn't
   * with `again`. Called when the highlighted item may have another position without the state
   * changing, such as once the rendered items have registered.
   */
  reportHighlightedItem: ((again?: boolean) => void) | undefined;
  /** The rendered items' elements, by position. */
  elementsRef: React.RefObject<Array<HTMLElement | null>>;
};

/**
 * Stands for no item where the state holds an item's value. Items are identified by their value,
 * which can be anything, so no value an item can have is free to mean that there's none.
 */
const NONE = Symbol('no item');

/** The hovered value once the pointer moved off the items. */
const OFF_ITEMS = Symbol('off the items');

/**
 * The value of the highlighted item, or `NONE`: the item under the pointer, or the focused item
 * when the pointer hasn't taken the highlight away. Nothing is highlighted once the pointer moved
 * off the items, onto other content of the list or out of the list.
 */
function getHighlightedValue(state: State) {
  // The pointer has no say once hovering stops highlighting items.
  const hoveredValue = state.highlightItemOnHover ? state.hoveredValue : NONE;
  if (hoveredValue === OFF_ITEMS) {
    return NONE;
  }
  if (hoveredValue !== NONE) {
    return hoveredValue;
  }
  return state.itemFocused ? state.activeValue : NONE;
}

export const selectors = {
  id: (state: State) => state.id,
  labelId: (state: State) => state.labelId,
  multiple: (state: State) => state.multiple,

  value: (state: State) => state.value,

  isActive: (state: State, itemValue: any) => Object.is(state.activeValue, itemValue),
  isHighlighted: (state: State, itemValue: any) => Object.is(getHighlightedValue(state), itemValue),

  isSelected: (state: State, itemValue: any) => getSelectedValueSet(state.value).has(itemValue),

  items: (state: State) => state.items,
  activeItemRendered: (state: State) => state.activeItemRendered,

  orientation: (state: State) => state.orientation,

  disabled: (state: State) => state.disabled,
};

export class ListboxStore extends ReactStore<Readonly<State>, Context, typeof selectors> {
  constructor(rootState: RootState) {
    super(
      {
        ...rootState,
        labelId: undefined,
        activeValue: NONE,
        itemFocused: false,
        hoveredValue: NONE,
        activeItemRendered: false,
        listElement: null,
      },
      createInitialContext(),
      selectors,
    );
  }

  /** The rendered items, which are the list's data when the root has no `items`. */
  private rendered = new RenderedItems();

  /** Every item, from `items` or else from the rendered items. */
  private get data(): ItemSource {
    return this.state.items ?? this.rendered;
  }

  /** The selection gestures. They commit the next selected values through `commitSelection`. */
  private selection = new ListSelection(this);

  /** Moves focus to items, waiting for those that aren't rendered yet. */
  private focus = new ListFocus<Event>(this);

  /**
   * Passes the next selected values to the root, even when they're the same as the current ones.
   * Returns `false` when the change was canceled.
   */
  commitSelection(nextValue: any[], reason: SelectionReason, event: MouseEvent | KeyboardEvent) {
    const accepted = this.context.setValue(nextValue, createChangeEventDetails(reason, event));
    if (accepted) {
      // The selection no longer follows focus to an item the list is still waiting for.
      this.focus.forgetNavigation();
    }
    return accepted;
  }

  /**
   * An item that the user navigated to has focus. In opt-in mode, the selection follows focus (the
   * APG alternative multiple selection model), however the user navigated to the item.
   */
  itemNavigated(index: number, event: Event) {
    if (this.state.multiple === 'opt-in') {
      this.selection.moveTo(index, event as MouseEvent | KeyboardEvent);
    }
  }

  /**
   * The item that receives focus when the list does: the first selected item, or the first item
   * that isn't disabled when nothing is selected, as the APG listbox pattern describes.
   */
  getTabStopIndex(): number {
    const tabStopIndex = this.getFirstSelectedIndex();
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
   * The position of the first selected item, or `-1`. It's kept for the same `items` and
   * selection, since a virtualized list asks for it whenever the rendered items change, and
   * finding it looks up every selected value. Rendered items change in place, so it isn't kept
   * for them.
   */
  private getFirstSelectedIndex(): number {
    const { items, value } = this.state;
    const cached = this.firstSelected;
    if (cached !== undefined && cached.items === items && cached.value === value) {
      return cached.index;
    }
    let index = -1;
    for (const selectedValue of value) {
      const selectedIndex = this.data.indexOf(selectedValue);
      if (selectedIndex !== -1 && (index === -1 || selectedIndex < index)) {
        index = selectedIndex;
      }
    }
    this.firstSelected = items && { items, value, index };
    return index;
  }

  /** Whether the item with a value holds the tab stop, and whether it's the hovered item. */
  getItemRoles(value: any) {
    return {
      active: Object.is(this.state.activeValue, value),
      hovered: Object.is(this.state.hoveredValue, value),
    };
  }

  /**
   * A rendered item's value, disabled state or label changed. Updates the rendered record when the
   * root has no `items`, and keeps the hover and the tab stop on the item when it has another
   * value now, given the `roles` it had with its previous one. Unless an item has focus, the tab
   * stop moves back to the item that should hold it.
   */
  itemPropsChanged(
    index: number,
    item: RenderedItem,
    roles: ReturnType<ListboxStore['getItemRoles']>,
  ) {
    if (!this.state.items) {
      this.rendered.set(index, item);
    }
    // With `items`, the hover belongs to the data item, which another element may render now.
    if (roles.hovered && !this.state.items) {
      this.hoverItem(item.value);
    }
    if (!this.state.itemFocused) {
      this.setActiveIndex(this.getTabStopIndex());
    } else if (roles.active) {
      this.update({ activeValue: item.value });
    }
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
  setActiveIndex(index: number, event?: Event) {
    this.updateWithEvent(
      { activeValue: this.getItemValueAt(index), activeItemRendered: this.isItemRendered(index) },
      event,
    );
  }

  /** The position of the item that holds the tab stop, or `null` when no item in the list does. */
  getActiveIndex(): number | null {
    return this.getIndexOrNull(this.state.activeValue);
  }

  /** The position of the highlighted item, or `null` when no item in the list is highlighted. */
  getHighlightedIndex(): number | null {
    return this.getIndexOrNull(getHighlightedValue(this.state));
  }

  /** Whether an item is highlighted, including one that isn't in the list yet. */
  hasHighlightedValue(): boolean {
    return getHighlightedValue(this.state) !== NONE;
  }

  /**
   * Calls a listener when another item is highlighted. It isn't called while the highlighted item
   * only moves to another position.
   */
  subscribeToHighlightedValue(listener: () => void) {
    let lastValue = getHighlightedValue(this.state);
    return this.subscribe((state) => {
      const value = getHighlightedValue(state);
      if (!Object.is(value, lastValue)) {
        lastValue = value;
        listener();
      }
    });
  }

  private getIndexOrNull(value: any): number | null {
    const index = this.indexOfValue(value);
    return index === -1 ? null : index;
  }

  /** The value of the item at a position, or `NONE` when the position has no item. */
  private getItemValueAt(index: number): any {
    return this.hasItemAt(index) ? this.data.valueAt(index) : NONE;
  }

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
    return this.data.has(index);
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
    const label = this.data.getLabel(index);
    return label === undefined ? getItemText(this.context.elementsRef.current[index]) : label;
  }

  /** The position of the item with a value, or `-1`. */
  indexOfValue(value: any): number {
    return this.data.indexOf(value);
  }

  /** Whether the list holds focus for an item that isn't rendered. */
  isHoldingFocus(): boolean {
    return this.state.activeValue !== NONE && this.focus.isPending();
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
        const focusedIndex = this.getActiveIndex() as number;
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
    const heldIndex = this.getActiveIndex();
    if (heldIndex === null) {
      return;
    }
    // The item is reported as highlighted again to have it scrolled into view, where it takes
    // focus, so that the user can tell which item the key pressed. Taking the highlight back from
    // a hovered item reports it too.
    if (Object.is(getHighlightedValue(this.state), this.state.activeValue)) {
      this.reportHighlightedItemAgain(event);
    } else {
      this.hoverItem(NONE, event);
    }
    this.pressItem(heldIndex, modifiers, event);
  }

  /** The list element received focus; passes it on to the tab stop item. */
  focusList(event: Event, fromPress: boolean) {
    this.focus.listFocused(event, fromPress);
  }

  /**
   * Focus left the list, from an item, from the list while it held focus for an item that isn't
   * rendered, or from another control inside the list. Cancels any pending handoff, removes the
   * highlight, and moves the tab stop back to the item that receives focus by default when
   * `resetTabStop` is set.
   */
  leaveList(resetTabStop: boolean, event: Event) {
    this.focus.cancel();
    this.unhighlightItem(event);
    if (resetTabStop) {
      this.setActiveIndex(this.getTabStopIndex(), event);
    }
  }

  /** An item received DOM focus. */
  focusItem(value: any, event: Event) {
    this.highlightValue(value, event);
    this.focus.itemFocused(value);
  }

  /**
   * Records pointer movement over an item. Returns `true` when the item should also take focus
   * (focus is already inside the list and selection isn't opt-in).
   */
  hoverItemByPointer(
    value: any,
    options: { isFocused: boolean; focusInList: boolean },
    event: MouseEvent,
  ): boolean {
    const { multiple, hoveredValue, itemFocused, activeValue } = this.state;
    // The pointer moved within the item that already has focus and the highlight.
    if (
      options.isFocused &&
      multiple !== 'opt-in' &&
      hoveredValue === NONE &&
      itemFocused &&
      Object.is(activeValue, value)
    ) {
      return false;
    }
    // Hovering only moves focus once focus is in the list, so it never takes focus from another
    // control. Until then, the hovered item is highlighted without focus. Opt-in mode never moves
    // focus on hover, since arrow keys move the selection from the focused item.
    if (options.focusInList && multiple !== 'opt-in') {
      this.highlightValue(value, event);
      return true;
    }
    this.hoverItem(value, event);
    return false;
  }

  /**
   * The pointer moved off the items, onto other content of the list or out of the list, so no
   * item is highlighted until the pointer reaches one, a key is pressed, or focus moves.
   */
  hoverNoItem(event: Event) {
    if (getHighlightedValue(this.state) !== NONE) {
      this.hoverItem(OFF_ITEMS, event);
    }
  }

  /** Returns the highlight to the focused item if the pointer changed it. */
  clearHover(event?: Event) {
    if (this.state.hoveredValue !== NONE) {
      this.hoverItem(NONE, event);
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
    if (process.env.NODE_ENV !== 'production' && map && this.state.items) {
      this.reportRenderOrder(map);
    }
    // The pointer hasn't moved onto the item that took the place of a hovered item that's gone.
    const { hoveredValue } = this.state;
    if (
      hoveredValue !== NONE &&
      hoveredValue !== OFF_ITEMS &&
      this.indexOfValue(hoveredValue) === -1
    ) {
      this.hoverItem(NONE);
    }
    this.focus.itemsChanged((element) => map?.get(element)?.index);
    this.set('activeItemRendered', this.isItemRendered(this.getActiveIndex()));
    this.context.reportHighlightedItem?.();
  }

  /**
   * Logs a development error when the rendered items aren't in the order of `items`. Only some
   * items may be rendered, so their positions can have gaps, but they have to increase.
   */
  private reportRenderOrder(map: Map<Element, RenderedItem & { index: number }>) {
    let previous: (RenderedItem & { index: number }) | undefined;
    const elements = this.state.listElement?.querySelectorAll('[role="option"]') ?? [];
    for (const element of elements) {
      const item = map.get(element);
      // An item whose value isn't in `items` is reported on its own.
      if (item && item.index !== -1) {
        if (previous && item.index < previous.index) {
          error(
            `The <Listbox.Item> with the value ${String(item.value)} is rendered after the one ` +
              `with the value ${String(previous.value)}, but it comes before it in the \`items\` ` +
              'of <Listbox.Root>, so keyboard navigation moves in a different order than the ' +
              'items appear in. Render the items in the order of the collection: iterate the ' +
              'collection, its `groups` or its `rows`.',
          );
          return;
        }
        previous = item;
      }
    }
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
  highlightItem(index: number, event?: Event) {
    this.highlightValue(this.getItemValueAt(index), event);
  }

  private highlightValue(value: any, event?: Event) {
    this.updateWithEvent(
      {
        activeValue: value,
        activeItemRendered: this.isItemRendered(this.getIndexOrNull(value)),
        itemFocused: true,
        hoveredValue: NONE,
      },
      event,
    );
  }

  /**
   * Records the value of the item under the pointer, `OFF_ITEMS` when the pointer moved off the
   * items, or `NONE` when the focused item has the highlight.
   */
  private hoverItem(value: any, event?: Event) {
    this.updateWithEvent({ hoveredValue: value }, event);
  }

  /**
   * Removes the highlight when focus leaves the items. The hovered item is forgotten too, so
   * nothing is highlighted until the pointer moves again.
   */
  unhighlightItem(event?: Event) {
    this.updateWithEvent({ itemFocused: false, hoveredValue: NONE }, event);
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

function createInitialContext(): Context {
  return {
    setValue: () => true,
    highlightEvent: undefined,
    reportHighlightedItem: undefined,
    elementsRef: { current: [] },
  };
}
