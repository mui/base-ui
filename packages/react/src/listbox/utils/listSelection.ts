import { REASONS } from '../../internals/reasons';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { ListboxStore } from '../store';
import { createItemReference, resolveItemReference } from './itemReference';
import type { ItemReference } from './itemReference';

/** Which modifiers were held during a press, and whether it was a touch. */
export interface PressModifiers {
  shiftKey?: boolean | undefined;
  /** Ctrl, or Cmd on macOS. */
  ctrlKey?: boolean | undefined;
  /** Touch has no modifier keys, so opt-in multiple selection toggles on tap. */
  touch?: boolean | undefined;
}

/** What caused a selection change. */
export type SelectionReason = typeof REASONS.itemPress | typeof REASONS.listNavigation;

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

type SelectionEvent = MouseEvent | KeyboardEvent;

/**
 * The selection gestures of a list of options, as the APG listbox pattern describes them. Turns
 * presses and keyboard commands into the next selected values, and remembers the item that
 * Shift+press extends a range from.
 */
export class ListSelection {
  declare private readonly store: ListboxStore;

  /** The last pressed or selected item, which Shift+press extends a range from. */
  private pressAnchor: ItemReference | null = null;

  /** The item that had focus when `pressAnchor` was last set or kept. */
  private anchorFocus: ItemReference | null = null;

  constructor(store: ListboxStore) {
    this.store = store;
  }

  /**
   * Passes the next selected values to the root, even when they're the same as the current ones.
   * Returns `false` when the change was canceled.
   */
  private commit(nextValue: any[], reason: SelectionReason, event: SelectionEvent) {
    const { store } = this;
    const accepted = store.context.setValue(nextValue, createChangeEventDetails(reason, event));
    if (accepted) {
      // The selection no longer follows focus to an item the list is still waiting for.
      store.focus.forgetNavigation();
    }
    return accepted;
  }

  /** A click, tap, or Enter/Space on an item. */
  press(index: number, modifiers: PressModifiers, event: SelectionEvent) {
    const { shiftKey = false, ctrlKey = false, touch = false } = modifiers;
    const { store } = this;
    const { multiple, value } = store.state;
    const replaceOnPress = multiple === 'opt-in' && !touch;
    // A Shift+press with nothing pressed or selected before it extends from the default anchor.
    const anchorIndex =
      this.resolveAnchor(this.pressAnchor) ??
      (shiftKey && multiple ? store.getTabStopIndex() : index);

    let nextValue: any[];
    // Extending a range keeps its anchor, so the next Shift+press extends from the same item.
    let keepsAnchor = false;
    if (shiftKey && multiple) {
      if (replaceOnPress && ctrlKey) {
        // Ctrl/Cmd+Shift adds the range to the existing selection.
        nextValue = addRange(value, store, anchorIndex, index);
      } else {
        nextValue = replaceWithRange(value, store, anchorIndex, index);
        keepsAnchor = true;
      }
    } else if (multiple && (!replaceOnPress || ctrlKey)) {
      // `multiple` toggles on every press; opt-in mode toggles with Ctrl/Cmd.
      nextValue = toggle(value, store, index);
    } else {
      nextValue = select(value, store, index);
    }

    // A rejected change leaves the anchor where it was, with the selection it belongs to.
    if (!this.commit(nextValue, REASONS.itemPress, event)) {
      return;
    }

    this.pressAnchor = this.createAnchor(keepsAnchor ? anchorIndex : index);
    this.anchorFocus = this.createAnchor(index);
  }

  /** Remembers the item at a position as an anchor. */
  private createAnchor(index: number): ItemReference {
    return createItemReference(this.store, index);
  }

  /** Where an anchor's item is now, or `null` when there's no anchor or its item is gone. */
  private resolveAnchor(anchor: ItemReference | null): number | null {
    if (anchor === null) {
      return null;
    }
    const index = resolveItemReference(this.store, anchor);
    return index === -1 ? null : index;
  }

  /**
   * Where a range extended from the focused item starts: the anchor while focus is still on the
   * item that set or kept it, so Shift+Arrow continues a range, and the focused item once focus
   * has moved another way, such as by typing or hovering.
   */
  private getRangeAnchor(focusedIndex: number): number {
    const pressIndex = this.resolveAnchor(this.pressAnchor);
    return pressIndex !== null && this.resolveAnchor(this.anchorFocus) === focusedIndex
      ? pressIndex
      : focusedIndex;
  }

  /**
   * Moves the selection to an item, as focus moves to it in opt-in mode. A disabled item can't be
   * selected, so the selection stays where it was while focus is on one.
   */
  moveTo(index: number, event: SelectionEvent) {
    const { store } = this;
    const itemValue = enabledValueAt(store, index);
    if (
      itemValue !== undefined &&
      !this.commit(
        replaceWith(store.state.value, store, [itemValue]),
        REASONS.listNavigation,
        event,
      )
    ) {
      return;
    }
    this.pressAnchor = this.createAnchor(index);
    this.anchorFocus = this.createAnchor(index);
  }

  /**
   * Selects the range from the anchor to an item as focus moves to it from `focusedIndex`,
   * replacing the rest of the selection, so the range grows and shrinks as the item changes.
   * Shift+press extends from the same anchor.
   */
  extendTo(index: number, focusedIndex: number, event: SelectionEvent) {
    const anchorIndex = this.getRangeAnchor(focusedIndex);
    const { store } = this;
    if (
      !this.commit(
        replaceWithRange(store.state.value, store, anchorIndex, index),
        REASONS.listNavigation,
        event,
      )
    ) {
      return;
    }
    this.pressAnchor = this.createAnchor(anchorIndex);
    this.anchorFocus = this.createAnchor(index);
  }

  /** Adds a range to the selection. `anchorIndex` is where the next Shift+press extends from. */
  selectRange(from: number, to: number, anchorIndex: number, event: SelectionEvent) {
    const { store } = this;
    if (!this.commit(addRange(store.state.value, store, from, to), REASONS.listNavigation, event)) {
      return;
    }
    this.pressAnchor = this.createAnchor(anchorIndex);
    this.anchorFocus = this.createAnchor(anchorIndex);
  }

  /** Disabled items keep their state: the selected ones stay selected, and the others aren't. */
  selectAll(event: SelectionEvent) {
    const { store } = this;
    const selected = getSelectedValueSet(store.state.value);
    const count = store.getCount();
    const nextValue: any[] = [];
    for (let i = 0; i < count; i += 1) {
      const itemValue = store.getValueAt(i);
      if (itemValue !== undefined && (!store.isItemDisabled(i) || selected.has(itemValue))) {
        nextValue.push(itemValue);
      }
    }
    this.commit(nextValue, REASONS.listNavigation, event);
  }
}

/** The value of an item that can be selected, or `undefined` when it's disabled or missing. */
function enabledValueAt(store: ListboxStore, index: number): any {
  const itemValue = store.getValueAt(index);
  return itemValue === undefined || store.isItemDisabled(index) ? undefined : itemValue;
}

/** The values of the items between two positions that can be selected. */
function enabledValuesBetween(store: ListboxStore, from: number, to: number): any[] {
  const values: any[] = [];
  const end = Math.max(from, to);
  for (let i = Math.min(from, to); i <= end; i += 1) {
    const itemValue = enabledValueAt(store, i);
    if (itemValue !== undefined) {
      values.push(itemValue);
    }
  }
  return values;
}

/**
 * Replaces the selection with `values`, which are never disabled. With multiple selection, the
 * selected disabled items stay selected, since users can't deselect them.
 */
function replaceWith(currentValue: any[], store: ListboxStore, values: any[]): any[] {
  if (store.state.multiple === false || currentValue.length === 0) {
    return values;
  }
  let isDisabledValue: (value: any) => boolean;
  if (store.state.items) {
    isDisabledValue = (value) => {
      const index = store.indexOfValue(value);
      return index !== -1 && store.isItemDisabled(index);
    };
  } else {
    // Looking each selected value up would scan the items every time, so they're walked once.
    const disabledValues = new Set<any>();
    const count = store.getCount();
    for (let i = 0; i < count; i += 1) {
      if (store.isItemDisabled(i)) {
        disabledValues.add(store.getValueAt(i));
      }
    }
    isDisabledValue = (value) => disabledValues.has(value);
  }
  const selectedDisabled = currentValue.filter(isDisabledValue);
  return selectedDisabled.length === 0 ? values : [...values, ...selectedDisabled];
}

/** Makes an item the selection. Nothing changes when it can't be selected. */
function select(currentValue: any[], store: ListboxStore, index: number): any[] {
  const itemValue = enabledValueAt(store, index);
  return itemValue === undefined ? currentValue : replaceWith(currentValue, store, [itemValue]);
}

function toggle(currentValue: any[], store: ListboxStore, index: number): any[] {
  const itemValue = enabledValueAt(store, index);
  if (itemValue === undefined) {
    return currentValue;
  }
  const nextValue = currentValue.filter((v) => !Object.is(v, itemValue));
  return nextValue.length === currentValue.length ? [...currentValue, itemValue] : nextValue;
}

/** Makes the range from an anchor to an item the selection. */
function replaceWithRange(
  currentValue: any[],
  store: ListboxStore,
  anchorIndex: number,
  index: number,
): any[] {
  return replaceWith(currentValue, store, enabledValuesBetween(store, anchorIndex, index));
}

/** Adds the items between two positions to the selection. */
function addRange(currentValue: any[], store: ListboxStore, from: number, to: number): any[] {
  const nextValue = [...currentValue];
  const selectedValues = new Set(currentValue);
  for (const itemValue of enabledValuesBetween(store, from, to)) {
    if (!selectedValues.has(itemValue)) {
      selectedValues.add(itemValue);
      nextValue.push(itemValue);
    }
  }
  return nextValue;
}
