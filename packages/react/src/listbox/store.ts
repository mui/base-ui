import type * as React from 'react';
import { ReactStore } from '@base-ui/utils/store';
import type { ListboxRoot } from './root/ListboxRoot';
import { createChangeEventDetails } from '../internals/createBaseUIEventDetails';
import { ListFocus } from './utils/listFocus';
import type { ListKeyCommand } from './utils/listKeyCommand';
import { ListSelection, getSelectedValueSet } from './utils/listSelection';
import { RenderedItems } from './utils/renderedItems';
import type { PressModifiers, SelectionReason } from './utils/listSelection';
import { resolveItemReference } from './utils/itemReference';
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
  /**
   * The item under the pointer. It's highlighted until a key press or focus leaving clears it.
   * `-1` once the pointer moved off the items, onto other content of the list such as a group
   * label or out of the list, when nothing is highlighted.
   */
  hoveredIndex: number | null;
  listElement: HTMLElement | null;

  orientation: 'vertical' | 'horizontal';

  disabled: boolean;
  highlightItemOnHover: boolean;
};

/** The part of the state that the root owns and keeps in sync with its props. */
type RootState = Pick<
  State,
  'id' | 'multiple' | 'value' | 'orientation' | 'disabled' | 'highlightItemOnHover'
>;

export type Context = {
  /** A pointer press on the list can pass focus to an item without hovering it. */
  pointerPressed: boolean;
  setValue: (nextValue: any[], eventDetails: ListboxRoot.ChangeEventDetails) => void;
  /** The event that caused the current `activeIndex` update, read by `onItemHighlighted`. */
  highlightEvent: Event | undefined;
  /**
   * Reports the highlighted item to `onItemHighlighted` when it changed. Called once the rendered
   * items have registered, which a report made while they change waits for.
   */
  reportHighlightedItem: (() => void) | undefined;
  /** Schedules a single list render when item props change independently of the list. */
  requestItemSync: () => void;
  /** Runs list-level keydown cleanup after an item handles a key with `preventBaseUIHandler()`. */
  finishPreventedKeyDown: (event: KeyboardEvent) => void;
  /** The rendered items' elements, by position. */
  elementsRef: React.RefObject<Array<HTMLElement | null>>;
};

const NO_ITEM = -1;

/**
 * The highlighted item: the item under the pointer, or the focused item when the pointer hasn't
 * taken the highlight away. Nothing is highlighted once the pointer moved off the items, onto
 * other content of the list or out of the list.
 */
export function getHighlightedIndex(state: State) {
  // The pointer has no say once hovering stops highlighting items.
  const hoveredIndex = state.highlightItemOnHover ? state.hoveredIndex : null;
  if (state.disabled || hoveredIndex === NO_ITEM) {
    return null;
  }
  return hoveredIndex ?? (state.itemFocused ? state.activeIndex : null);
}

export const selectors = {
  id: (state: State) => state.id,
  labelId: (state: State) => state.labelId,
  multiple: (state: State) => state.multiple,

  value: (state: State) => state.value,

  isActive: (state: State, index: number) => state.activeIndex === index,
  isHighlighted: (state: State, index: number) => getHighlightedIndex(state) === index,

  isSelected: (state: State, itemValue: any) => getSelectedValueSet(state.value).has(itemValue),

  orientation: (state: State) => state.orientation,

  disabled: (state: State) => state.disabled,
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
        listElement: null,
      },
      createInitialContext(),
      selectors,
    );
  }

  /** The value, disabled state and label of each item, by position. */
  private rendered = new RenderedItems();

  /** The selection gestures. They commit the next selected values through `commitSelection`. */
  private selection = new ListSelection(this);

  /** Moves focus to items, and keeps it in the list when the focused item stops rendering. */
  private focus = new ListFocus<Event>(this);

  /**
   * Passes the next selected values to the root, even when they're the same as the current ones.
   */
  commitSelection(nextValue: any[], reason: SelectionReason, event: MouseEvent | KeyboardEvent) {
    const details = createChangeEventDetails(reason, event);
    this.context.setValue(nextValue, details);
    return details;
  }

  /**
   * The item that receives focus when the list does: the first selected item, or the first item
   * that isn't disabled when nothing is selected, as the APG listbox pattern describes.
   */
  getTabStopIndex(): number {
    const { value } = this.state;
    let tabStopIndex = -1;
    if (value.length > 0) {
      const selectedValues = getSelectedValueSet(value);
      tabStopIndex = this.rendered.findIndex((itemValue) => selectedValues.has(itemValue));
    }
    if (tabStopIndex !== -1) {
      return tabStopIndex;
    }
    const count = this.getCount();
    for (let index = 0; index < count; index += 1) {
      // A position without an item isn't one that can hold the tab stop.
      if (this.hasItemAt(index) && !this.rendered.isDisabled(index)) {
        return index;
      }
    }
    return 0;
  }

  private itemsDirty = false;

  /** Record props immediately for typeahead, but recalculate the tab stop only once per commit. */
  itemPropsChanged(index: number, item: RenderedItem, affectsTabStop: boolean) {
    this.rendered.set(index, item);
    if (affectsTabStop && !this.itemsDirty) {
      this.itemsDirty = true;
      this.context.requestItemSync();
    }
  }

  flushItemChanges() {
    if (this.itemsDirty) {
      this.syncRenderedItems();
    }
  }

  /**
   * Moves the tab stop without changing whether an item has focus, and records the event that
   * caused it, so `onItemHighlighted` can report the reason.
   */
  setActiveIndex(index: number | null, event?: Event) {
    this.updateWithEvent({ activeIndex: index }, event);
  }

  /** Whether the item at a position is disabled, by the root or on its own. */
  isItemDisabled(index: number): boolean {
    return this.state.disabled || this.rendered.isDisabled(index);
  }

  /** A press on an item, from a pointer or the keyboard. A disabled item ignores it. */
  pressItem(index: number, modifiers: PressModifiers, event: MouseEvent | KeyboardEvent) {
    if (!this.isItemDisabled(index)) {
      this.selection.press(index, modifiers, event);
    }
  }

  /** The value of the item at a position. */
  getValueAt(index: number): any {
    return this.rendered.valueAt(index);
  }

  /** Whether there's an item at a position. */
  hasItemAt(index: number): boolean {
    return this.rendered.has(index);
  }

  /** How many items the list has. */
  getCount(): number {
    return this.rendered.size;
  }

  /**
   * The label of the item at a position, used by typeahead: the item's `label`, or else its
   * current text, which changes as the item renders other content.
   */
  getLabelAt(index: number): string | null {
    return this.rendered.getLabel(index) ?? getItemText(this.context.elementsRef.current[index]);
  }

  /**
   * The position of a rendered item, given the position it rendered with. React 18 renders twice
   * in Strict Mode, which leaves a position guessed from the render order wrong until the list
   * corrects it, so the item's value locates it meanwhile.
   */
  private getItemIndex(index: number, value: any): number {
    const resolvedIndex = resolveItemReference(this, { index, value });
    return resolvedIndex === -1 ? index : resolvedIndex;
  }

  /** The position of the item with a value, or `-1`. */
  indexOfValue(value: any): number {
    return this.rendered.indexOf(value);
  }

  /** Whether the list holds focus for an item that stopped rendering. */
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
          this.navigateToItem(command.index, event);
        }
        break;
      case 'extend': {
        // The command extends from the item that has focus, so there is one.
        const anchor = this.selection.getRangeAnchor(this.state.activeIndex as number);
        this.focus.moveTo(command.index, event);
        this.selection.extendTo(command.index, anchor, event);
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
  navigateToItem(index: number, event: KeyboardEvent) {
    if (this.focus.moveTo(index, event) && this.state.multiple === 'opt-in') {
      return this.selection.moveTo(index, event);
    }
    return undefined;
  }

  /** Passes focus from the list to its tab stop. */
  focusList() {
    this.focus.listFocused(this.context.pointerPressed);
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
  focusItem(index: number, value: any, event: FocusEvent) {
    const focusedIndex = this.focus.getFocusedIndex(this.getItemIndex(index, value));
    // A press on a gap or group label passes focus through the list without hovering an item.
    const fromListPress =
      this.context.pointerPressed && event.relatedTarget === this.state.listElement;
    this.highlightItem(focusedIndex, event, fromListPress ? NO_ITEM : null);
    this.focus.itemFocused();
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

  /**
   * The pointer moved off the items, onto other content of the list or out of the list, so no
   * item is highlighted until the pointer reaches one, a key is pressed, or focus moves.
   */
  hoverNoItem(event: Event) {
    if (getHighlightedIndex(this.state) !== null) {
      this.hoverItem(NO_ITEM, event);
    }
  }

  /** Returns the highlight to the focused item if the pointer changed it. */
  clearHover(event?: Event) {
    if (this.state.hoveredIndex !== null) {
      this.hoverItem(null, event);
    }
  }

  /**
   * Synchronizes the store with the rendered items and the selection.
   * Called from `CompositeList`'s `onMapChange` (with `map`) and when `value` changes.
   */
  syncRenderedItems(map?: Map<Element, RenderedItem & { index: number }>) {
    if (map) {
      this.rendered.replaceAll(map.values());
    }
    if (process.env.NODE_ENV !== 'production' && (map || this.itemsDirty)) {
      this.rendered.reportDuplicates();
    }
    this.itemsDirty = false;
    this.focus.itemsChanged((element) => map?.get(element)?.index);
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
  highlightItem(index: number, event?: Event, hoveredIndex: number | null = null) {
    if (index !== this.state.activeIndex) {
      this.selection.endKeyboardRange();
    }
    this.updateWithEvent({ activeIndex: index, itemFocused: true, hoveredIndex }, event);
  }

  /**
   * Records the item under the pointer, `NO_ITEM` when the pointer moved off the items, or `null`
   * when the focused item has the highlight.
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
    pointerPressed: false,
    requestItemSync: () => {},
    finishPreventedKeyDown: () => {},
    setValue: () => {},
    highlightEvent: undefined,
    reportHighlightedItem: undefined,
    elementsRef: { current: [] },
  };
}
