import { REASONS } from '../../internals/reasons';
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

interface KeyboardRange {
  anchorIndex: number;
  focusedIndex: number;
  initialValue: any[];
}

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

  /** The last range survives focus moving to the next item before a Shift+click. */
  private activeRange: { end: ItemReference; initialValue: any[] } | null = null;

  constructor(store: ListboxStore) {
    this.store = store;
  }

  /** A click, tap, or Enter/Space on an item. */
  press(index: number, modifiers: PressModifiers, event: SelectionEvent) {
    const { shiftKey = false, ctrlKey = false, touch = false } = modifiers;
    const { store } = this;
    const { multiple, value } = store.state;
    const replaceOnPress = multiple === 'opt-in' && !touch;

    let nextValue: any[];
    let nextAnchor = index;
    let rangeStartValue: any[] | null = null;
    if (shiftKey && multiple) {
      // Before the first press, extend from the item that receives focus on Tab.
      const anchor = this.resolveAnchor(this.pressAnchor);
      const anchorIndex = anchor ?? store.getTabStopIndex();
      const range = enabledValuesBetween(store, anchorIndex, index);
      // Only Ctrl/Cmd+Shift in opt-in mode starts a new range at the pressed item.
      if (!replaceOnPress || !ctrlKey) {
        nextAnchor = anchorIndex;
      }
      if (ctrlKey) {
        nextValue = addRange(value, range);
      } else if (replaceOnPress) {
        nextValue = replaceWith(value, store, range);
      } else {
        const selected = getSelectedValueSet(value);
        const previousEnd = this.activeRange && this.resolveAnchor(this.activeRange.end);
        if (anchor !== null && previousEnd !== null && previousEnd !== index) {
          // Moving the endpoint resizes the range, even if the new range is fully selected.
          const previousRange = enabledValuesBetween(store, anchor, previousEnd);
          nextValue = resizeRange(value, previousRange, range);
          rangeStartValue = this.activeRange?.initialValue ?? value;
        } else if (range.every((item) => selected.has(item))) {
          const removed = new Set(range);
          removed.delete(store.getValueAt(index));
          nextValue = value.filter((item) => !removed.has(item));
        } else {
          nextValue = addRange(value, range);
          rangeStartValue = value;
        }
      }
    } else if (multiple && (!replaceOnPress || ctrlKey)) {
      // `multiple` toggles on every press; opt-in mode toggles with Ctrl/Cmd.
      nextValue = toggle(value, store, index);
    } else {
      nextValue = select(value, store, index);
    }

    // A rejected change leaves the anchor where it was, with the selection it belongs to.
    if (this.store.commitSelection(nextValue, REASONS.itemPress, event).isCanceled) {
      return;
    }

    this.pressAnchor = this.createAnchor(nextAnchor);
    this.anchorFocus = this.createAnchor(index);
    this.activeRange = rangeStartValue && { end: this.anchorFocus, initialValue: rangeStartValue };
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
  getKeyboardRange(focusedIndex: number): KeyboardRange {
    const pressIndex = this.resolveAnchor(this.pressAnchor);
    const continuing = pressIndex !== null && this.resolveAnchor(this.anchorFocus) === focusedIndex;
    return {
      anchorIndex: continuing ? pressIndex : focusedIndex,
      focusedIndex,
      initialValue:
        continuing && this.activeRange ? this.activeRange.initialValue : this.store.state.value,
    };
  }

  /** Moving focus ends Shift+Arrow continuation but keeps the anchor for Shift+press. */
  endKeyboardRange() {
    this.anchorFocus = null;
  }

  /**
   * Moves the selection to an item, as focus moves to it in opt-in mode. A disabled item can't be
   * selected, so the selection stays where it was while focus is on one.
   */
  moveTo(index: number, event: SelectionEvent) {
    const { store } = this;
    const itemValue = enabledValueAt(store, index);
    const details =
      itemValue === undefined
        ? undefined
        : store.commitSelection(
            replaceWith(store.state.value, store, [itemValue]),
            REASONS.listNavigation,
            event,
          );
    if (!details?.isCanceled) {
      this.pressAnchor = this.createAnchor(index);
      this.anchorFocus = this.pressAnchor;
      this.activeRange = null;
    }
    return details;
  }

  /** Extends the keyboard range, keeping its anchor for Shift+press. */
  extendTo(index: number, range: KeyboardRange, event: SelectionEvent) {
    const { store } = this;
    const { multiple, value } = store.state;
    const { anchorIndex, focusedIndex, initialValue } = range;
    const values = enabledValuesBetween(store, anchorIndex, index);
    let nextValue: any[];
    if (multiple === 'opt-in') {
      nextValue = replaceWith(value, store, values);
    } else {
      // Each arrow moves one step. On the way back, only the previous endpoint leaves
      // the range, and only if this gesture added it.
      const previous = enabledValueAt(store, focusedIndex);
      const shrinking = Math.abs(index - anchorIndex) < Math.abs(focusedIndex - anchorIndex);
      const removePrevious =
        shrinking && previous !== undefined && !getSelectedValueSet(initialValue).has(previous);
      const retained = removePrevious ? value.filter((v) => !Object.is(v, previous)) : value;
      nextValue = addRange(retained, values);
    }
    if (store.commitSelection(nextValue, REASONS.listNavigation, event).isCanceled) {
      return;
    }
    this.pressAnchor = this.createAnchor(anchorIndex);
    this.anchorFocus = this.createAnchor(index);
    this.activeRange = multiple === true ? { end: this.anchorFocus, initialValue } : null;
  }

  /** Adds a range to the selection. `anchorIndex` is where the next Shift+press extends from. */
  selectRange(from: number, to: number, anchorIndex: number, event: SelectionEvent) {
    const { store } = this;
    if (
      store.commitSelection(
        addRange(store.state.value, enabledValuesBetween(store, from, to)),
        REASONS.listNavigation,
        event,
      ).isCanceled
    ) {
      return;
    }
    this.pressAnchor = this.createAnchor(anchorIndex);
    this.anchorFocus = this.createAnchor(anchorIndex);
    this.activeRange = null;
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
  // Looking each selected value up would scan the items every time, so they're walked once.
  const disabledValues = new Set<any>();
  const count = store.getCount();
  for (let i = 0; i < count; i += 1) {
    if (store.isItemDisabled(i)) {
      disabledValues.add(store.getValueAt(i));
    }
  }
  const selectedDisabled = currentValue.filter((value) => disabledValues.has(value));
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

/** Remove items that left the range, including ones selected before the range began. */
function resizeRange(currentValue: any[], previousRange: any[], range: any[]): any[] {
  const removed = new Set(previousRange);
  for (const item of range) {
    removed.delete(item);
  }
  const retained = removed.size ? currentValue.filter((item) => !removed.has(item)) : currentValue;
  return addRange(retained, range);
}

function addRange(currentValue: any[], range: any[]): any[] {
  const selected = getSelectedValueSet(currentValue);
  return currentValue.concat(range.filter((value) => !selected.has(value)));
}
