import type * as React from 'react';
import { SelectorStore } from '@base-ui/utils/store';
import { error } from '@base-ui/utils/error';
import type { ListboxRoot } from './root/ListboxRoot';
import type { ListboxItems } from './items/createItems';
import { createChangeEventDetails } from '../internals/createBaseUIEventDetails';
import { shouldScrollItemIntoView } from '../internals/list/scrollActivation';
import { createVirtualizerRegistry } from '../virtualizer/host';
import type { VirtualizerRegistry } from '../virtualizer/host';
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
  activateOnFocus: boolean;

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
   * Whether focus is on an item, or on the list in place of one. Unlike `itemFocused`, it stays
   * set while the window doesn't have focus, since the document keeps its focused element.
   */
  focusInside: boolean;
  /**
   * Every item, including those that aren't rendered, when they're passed to `Listbox.Root`.
   */
  items: ListboxItems | undefined;
  /** Whether the item that holds the tab stop is rendered. */
  activeItemRendered: boolean;

  listElement: HTMLElement | null;

  orientation: 'vertical' | 'horizontal';

  disabled: boolean;
};

/** The part of the state that the root owns and keeps in sync with its props. */
type RootState = Pick<
  State,
  'id' | 'multiple' | 'activateOnFocus' | 'value' | 'orientation' | 'disabled' | 'items'
>;

export type Context = {
  /** Whether a pointer press is passing focus from the list to an item. */
  pointerPressed: boolean;
  setValue: (nextValue: any[], eventDetails: ListboxRoot.ChangeEventDetails) => void;
  /** The event that caused the current highlight update, read by `onItemHighlighted`. */
  highlightEvent: Event | undefined;
  /**
   * Reports the highlighted item to `onItemHighlighted` when it changed, or even when it didn't
   * with `again`. Called once the rendered items have registered, when the highlighted item may
   * have another position without the state changing.
   */
  reportHighlightedItem: ((again?: boolean) => void) | undefined;
  /** Schedules a single list render when item props change independently of the list. */
  requestItemSync: () => void;
  /** Runs list-level keydown cleanup after an item handles a key with `preventBaseUIHandler()`. */
  finishPreventedKeyDown: () => void;
  /** The rendered items' elements, by position. */
  elementsRef: React.RefObject<Array<HTMLElement | null>>;
  /** Holds the `<Virtualizer>` rendered in the list, if there is one. */
  virtualizationRegistry: VirtualizerRegistry;
};

/**
 * Stands for no item where the state holds an item's value. Items are identified by their value,
 * which can be anything, so no value an item can have is free to mean that there's none.
 */
const NONE = Symbol('no item');

/** The value of the highlighted item, or `NONE`. */
function getHighlightedValue(state: State) {
  return state.itemFocused && !state.disabled ? state.activeValue : NONE;
}

export const selectors = {
  isActive: (state: State, itemValue: any) => Object.is(state.activeValue, itemValue),
  isHighlighted: (state: State, itemValue: any) => Object.is(getHighlightedValue(state), itemValue),
  isSelected: (state: State, itemValue: any) => getSelectedValueSet(state.value).has(itemValue),

  /**
   * The position in `items` of the item that focus is on, rendered or not, or `null`. Takes the
   * `items` of the current render, which the state doesn't have until it commits.
   */
  focusedIndex: (state: State, items: ListboxItems | undefined) => {
    const index = state.focusInside && items ? items.indexOf(state.activeValue) : -1;
    return index === -1 ? null : index;
  },
};

export class ListboxStore extends SelectorStore<Readonly<State>, Context, typeof selectors> {
  constructor(rootState: RootState) {
    super(
      {
        ...rootState,
        labelId: undefined,
        activeValue: NONE,
        itemFocused: false,
        focusInside: false,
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

  /** Moves focus to items, waiting in the list for those that aren't rendered. */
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

  /** Whether the item with a value holds the tab stop. */
  isActiveValue(value: any): boolean {
    return Object.is(this.state.activeValue, value);
  }

  private itemsDirty = false;

  /**
   * Record props immediately for typeahead, but recalculate the tab stop only once per commit.
   * The rendered record is only the list's data when the root has no `items`. The tab stop stays
   * on an item that has another value now, which `wasActive` tells from the previous one.
   */
  itemPropsChanged(index: number, item: RenderedItem, wasActive: boolean, affectsTabStop: boolean) {
    if (!this.state.items) {
      this.rendered.set(index, item);
    }
    if (wasActive) {
      this.update({ activeValue: item.value });
    }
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
  private getItemValueAt(index: number | null): any {
    return index !== null && this.hasItemAt(index) ? this.data.valueAt(index) : NONE;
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
   * did while holding focus for it. A disabled item ignores it, and so does one that's still
   * rendered after it was removed from `items`.
   */
  pressItem(index: number, modifiers: PressModifiers, event: MouseEvent | KeyboardEvent) {
    if (!this.hasItemAt(index)) {
      return;
    }
    // Only the keyboard or assistive technology can press an item that's out of view. Bring it back
    // so that the user can tell which item they pressed.
    if (this.isScrolledAway(index)) {
      this.scrollToItem(index);
    }
    if (!this.isItemDisabled(index)) {
      this.selection.press(index, modifiers, event);
    }
  }

  /**
   * Scrolls to an item, rendered or not, when the list has a `<Virtualizer>`. Returns `false` when
   * it doesn't, so the item's own element is the only way to scroll to it.
   */
  scrollToItem(index: number): boolean {
    const registry = this.context.virtualizationRegistry;
    if (shouldScrollItemIntoView(registry)) {
      return false;
    }
    registry.virtualizer?.scrollToIndex(index);
    return true;
  }

  /**
   * Whether an item is entirely out of view in the `<Virtualizer>` in the list, which keeps the
   * focused item rendered when the user scrolls away from it.
   */
  isScrolledAway(index: number | null): boolean {
    const { virtualizer } = this.context.virtualizationRegistry;
    const scrollElement = virtualizer?.enabled ? virtualizer.getScrollElement() : null;
    const metrics = index === null ? null : virtualizer?.getItemMetrics(index);
    if (!scrollElement || !metrics) {
      return false;
    }
    const { scrollTop, clientHeight } = scrollElement;
    return metrics.offset + metrics.size <= scrollTop || metrics.offset >= scrollTop + clientHeight;
  }

  /** Whether an element is the one the `<Virtualizer>` in the list scrolls. */
  isScrollElement(element: EventTarget): boolean {
    return this.context.virtualizationRegistry.virtualizer?.getScrollElement() === element;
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
          this.navigateToItem(command.index, event);
        }
        break;
      case 'extend': {
        // The command extends from the item that has focus, so there is one.
        const range = this.selection.getKeyboardRange(this.getActiveIndex() as number);
        if (this.focus.moveTo(command.index, event)) {
          this.selection.extendTo(command.index, range, event);
        }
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
    if (this.focus.moveTo(index, event) && this.state.activateOnFocus) {
      return this.selection.moveTo(index, event);
    }
    return undefined;
  }

  /**
   * Handles Space, Enter, or Option+Space while the list holds focus for an item that isn't
   * rendered. Brings the item into view, so that the user can tell which item the key pressed.
   */
  pressHeldItem(modifiers: PressModifiers, event: KeyboardEvent) {
    const heldIndex = this.getActiveIndex();
    if (heldIndex === null) {
      return;
    }
    this.reportHighlightAgain(event);
    this.pressItem(heldIndex, modifiers, event);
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
      this.set('focusInside', false);
      this.setActiveIndex(this.getTabStopIndex(), event);
    }
  }

  /** An item received DOM focus. */
  focusItem(value: any, event: FocusEvent) {
    // Before the highlight is reported, since a handler can render synchronously. The list would
    // otherwise hold focus for the item it was waiting for if this one stopped rendering.
    this.focus.cancel();
    this.highlightValue(value, event);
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
    if (process.env.NODE_ENV !== 'production') {
      if (map || this.itemsDirty) {
        this.rendered.reportDuplicates();
      }
      if (map && this.state.items) {
        this.reportRenderOrder(map);
      }
    }
    this.itemsDirty = false;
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
              'items appear in. Render the items in the order of the data in `items`, or of ' +
              'the `groups` of a grouped collection.',
          );
          return;
        }
        previous = item;
      }
    }
  }

  /** An item rendered. It takes focus when the list held it for that item. */
  itemMounted(element: HTMLElement | null, value: any) {
    this.focus.itemMounted(element, value);
  }

  /** An item is about to stop rendering. Holds focus in the list if it was focused. */
  itemUnmounting(element: HTMLElement | null, value: any) {
    this.focus.itemUnmounting(element, value);
  }

  /** Highlights the item that is about to receive focus. */
  highlightItem(index: number, event?: Event) {
    const value = this.getItemValueAt(index);
    if (Object.is(value, getHighlightedValue(this.state)) && !this.isItemRendered(index)) {
      this.reportHighlightAgain(event);
    }
    this.highlightValue(value, event);
  }

  /**
   * Reports the highlighted item again, so that a virtualized list scrolls it into view, where it
   * takes focus.
   */
  private reportHighlightAgain(event: Event | undefined) {
    this.context.highlightEvent = event;
    this.context.reportHighlightedItem?.(true);
    this.context.highlightEvent = undefined;
  }

  private highlightValue(value: any, event?: Event) {
    if (!Object.is(value, this.state.activeValue)) {
      this.selection.endKeyboardRange();
    }
    this.updateWithEvent(
      {
        activeValue: value,
        activeItemRendered: this.isItemRendered(this.getIndexOrNull(value)),
        itemFocused: true,
        focusInside: true,
      },
      event,
    );
  }

  private isItemRendered(index: number | null): boolean {
    return index !== null && this.context.elementsRef.current[index]?.isConnected === true;
  }

  /** Removes the highlight when focus leaves the items. */
  unhighlightItem(event?: Event) {
    this.updateWithEvent({ itemFocused: false }, event);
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
    virtualizationRegistry: createVirtualizerRegistry(),
  };
}
