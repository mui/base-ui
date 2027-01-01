import { REASONS } from '../../internals/reasons';
import type { ListboxStore } from '../store';

/** Which modifiers were held during a press. */
export interface PressModifiers {
  shiftKey?: boolean | undefined;
  /** Ctrl, or Cmd on macOS. */
  ctrlKey?: boolean | undefined;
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

/** An item remembered by its value, so it's found again after the items around it change. */
interface Anchor {
  value: any;
}

interface KeyboardRange {
  anchorIndex: number;
  previousRange: any[] | null;
}

/**
 * The selection gestures of a list of options, as the APG listbox pattern describes them. Turns
 * presses and keyboard commands into the next selected values, and remembers the item that
 * Shift+press extends a range from.
 */
export class ListSelection {
  declare private readonly store: ListboxStore;

  /** The last pressed or selected item, which Shift+press extends a range from. */
  private pressAnchor: Anchor | null = null;

  /** The item that had focus when `pressAnchor` was last set or kept. */
  private anchorFocus: Anchor | null = null;

  /** Enabled values in the last range. Filtering or reordering can change what's between its endpoints. */
  private activeRange: any[] | null = null;

  constructor(store: ListboxStore) {
    this.store = store;
  }

  /** A click, tap, or Enter/Space on an item. */
  press(index: number, modifiers: PressModifiers, event: SelectionEvent) {
    const { shiftKey = false, ctrlKey = false } = modifiers;
    const { store } = this;
    const { multiple, value } = store.state;

    let nextValue: any[];
    let nextAnchor = index;
    let nextRange: any[] | null = null;
    if (shiftKey && multiple) {
      // Before the first press, extend from the item that receives focus on Tab.
      const anchor = this.resolveAnchor(this.pressAnchor);
      nextAnchor = anchor ?? store.getTabStopIndex();
      const range = enabledValuesBetween(store, nextAnchor, index);
      if (ctrlKey) {
        // Ctrl+Shift+click only adds to the selection.
        nextValue = addRange(value, range);
      } else {
        nextRange = range;
        nextValue = resizeRange(store, anchor === null ? null : this.activeRange, range);
      }
      // A press that changes nothing mustn't start or reset the active range.
      if (nextValue === value) {
        return;
      }
    } else if (multiple === true || (multiple === 'opt-in' && ctrlKey)) {
      // `multiple` toggles on every press; opt-in mode toggles with Ctrl/Cmd.
      nextValue = toggle(value, store, index);
    } else {
      nextValue = select(value, store, index);
    }

    this.commit(nextValue, REASONS.itemPress, event, nextAnchor, index, nextRange);
  }

  /**
   * Selects or deselects one item and leaves the rest of the selection as it is. The next
   * Shift+press extends a range from the item.
   */
  setSelected(index: number, selected: boolean, event: SelectionEvent) {
    const { store } = this;
    const { value } = store.state;
    const itemValue = enabledValueAt(store, index);
    if (itemValue === undefined) {
      return;
    }
    if (getSelectedValueSet(value).has(itemValue) === selected) {
      this.pressAnchor = this.createAnchor(index);
      this.anchorFocus = this.createAnchor(index);
      this.activeRange = null;
    } else {
      this.commit(toggle(value, store, index), REASONS.itemPress, event, index, index, null);
    }
  }

  /** Remembers the item at a position as an anchor. */
  private createAnchor(index: number): Anchor {
    return { value: this.store.getValueAt(index) };
  }

  /** Commits a selection and moves the anchors to the items it was made from. */
  private commit(
    nextValue: any[],
    reason: SelectionReason,
    event: SelectionEvent,
    anchorIndex: number,
    focusIndex: number,
    range: any[] | null,
  ) {
    const { store } = this;
    const details = store.commitSelection(nextValue, reason, event);
    // A rejected change leaves the anchor where it was, with the selection it belongs to.
    if (!details.isCanceled) {
      this.pressAnchor = this.createAnchor(anchorIndex);
      this.anchorFocus = this.createAnchor(focusIndex);
      this.activeRange = range;
    }
    return details;
  }

  /** Where an anchor's item is now, or `null` when there's no anchor or its item is gone. */
  private resolveAnchor(anchor: Anchor | null): number | null {
    const index = anchor === null ? -1 : this.store.indexOfValue(anchor.value);
    return index === -1 ? null : index;
  }

  /**
   * Where a range extended from the focused item starts: the anchor while focus is still on the
   * item that set or kept it, so Shift+Arrow continues a range, and the focused item once focus
   * has moved another way, such as by typing.
   */
  getKeyboardRange(focusedIndex: number): KeyboardRange {
    const pressIndex = this.resolveAnchor(this.pressAnchor);
    const continuing = pressIndex !== null && this.resolveAnchor(this.anchorFocus) === focusedIndex;
    return {
      anchorIndex: continuing ? pressIndex : focusedIndex,
      previousRange: continuing ? this.activeRange : null,
    };
  }

  /** Moving focus ends Shift+Arrow continuation but keeps the anchor for Shift+press. */
  endKeyboardRange() {
    this.anchorFocus = null;
  }

  /** Moves the selection with keyboard focus, clearing it when focus lands on a disabled item. */
  moveTo(index: number, event: SelectionEvent) {
    const { store } = this;
    let nextValue: any[];
    if (store.isItemDisabled(index)) {
      // The root tracks an empty single selection as [null].
      nextValue = store.state.multiple ? [] : [null];
    } else {
      nextValue = select(store.state.value, store, index);
    }
    return this.commit(nextValue, REASONS.listNavigation, event, index, index, null);
  }

  /** Extends the keyboard range, keeping its anchor for Shift+press. */
  extendTo(index: number, range: KeyboardRange, event: SelectionEvent) {
    const { store } = this;
    const { anchorIndex, previousRange } = range;
    const nextRange = enabledValuesBetween(store, anchorIndex, index);
    const nextValue = resizeRange(store, previousRange, nextRange);
    this.commit(nextValue, REASONS.listNavigation, event, anchorIndex, index, nextRange);
  }

  /** Adds a range to the selection. `anchorIndex` is where the next Shift+press extends from. */
  selectRange(from: number, to: number, anchorIndex: number, event: SelectionEvent) {
    const { store } = this;
    const nextValue = addRange(store.state.value, enabledValuesBetween(store, from, to));
    this.commit(nextValue, REASONS.listNavigation, event, anchorIndex, anchorIndex, null);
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
    if (!this.store.commitSelection(nextValue, REASONS.listNavigation, event).isCanceled) {
      this.activeRange = null;
    }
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
  const selectedDisabled = currentValue.filter((value) => {
    const index = store.indexOfValue(value);
    return index !== -1 && store.isItemDisabled(index);
  });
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

/** Shift+click and Shift+Arrow deselect every enabled item that leaves the range. */
function resizeRange(store: ListboxStore, previousRange: any[] | null, range: any[]) {
  const { value } = store.state;
  const leaving = new Set(previousRange);
  for (const item of range) {
    leaving.delete(item);
  }

  // Keep filtered-out and disabled selections.
  const removed = new Set<any>();
  for (const item of leaving) {
    const index = store.indexOfValue(item);
    if (index !== -1 && !store.isItemDisabled(index)) {
      removed.add(item);
    }
  }
  const retained = removed.size === 0 ? value : value.filter((item) => !removed.has(item));
  return addRange(retained, range);
}

function addRange(currentValue: any[], range: any[]): any[] {
  const selected = getSelectedValueSet(currentValue);
  const added = range.filter((value) => !selected.has(value));
  return added.length === 0 ? currentValue : currentValue.concat(added);
}
