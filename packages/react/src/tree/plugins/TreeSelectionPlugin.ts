import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type {
  TreeItemValue,
  TreeRootSelectionChangeEventReason,
  TreeMultiple,
  TreeDefaultItem,
  TreeState,
} from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import {
  normalizeSelectedItems,
  projectedChildrenLookupSelector,
  selectors,
} from '../store/selectors';
import { getFirstNavigableItem } from '../store/treeNavigation';
import { setItemChecked } from '../store/checkboxHierarchy';
import { TreeControlledValue } from '../store/controlledValue';
import { forEachDescendant } from '../utils/forEachDescendant';
import { haveSameMembers } from '../utils/haveSameMembers';

/** Which modifiers a press was made with. */
export interface PressModifiers {
  shiftKey?: boolean | undefined;
  /** Ctrl, or Cmd on macOS. */
  ctrlKey?: boolean | undefined;
  /** Touch has no modifier keys, so opt-in multiple selection toggles on tap. */
  touch?: boolean | undefined;
}

/** The anchor a change sets once committed, and the item that has focus then. */
interface SelectionAnchor {
  itemValue: TreeItemValue | null;
  focus: TreeItemValue | null;
  /** The range the change selects from `itemValue`. */
  range?: SelectionRange | undefined;
}

interface SelectionRange {
  /** The selection the range adds to. */
  baseline: readonly TreeItemValue[];
  /** The selection with the range. */
  result: readonly TreeItemValue[];
}

const NO_ANCHOR: SelectionAnchor = { itemValue: null, focus: null };

export class TreeSelectionPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /**
   * The last pressed or selected item, which a Shift+press extends a range from, with the
   * item that had focus when it was last set or kept.
   */
  private anchor: SelectionAnchor = NO_ANCHOR;

  /**
   * The selection and `selectedValue`. A change carries the anchor it sets once it takes
   * effect: at once while uncontrolled, or once a controlled parent passes it back.
   */
  declare public value: TreeControlledValue<
    SelectionModel,
    SelectionAnchor,
    TreeRootSelectionChangeEventReason
  >;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    this.value = new TreeControlledValue(store, {
      key: 'selectedValue',
      report: (model, details) => store.context.onSelectedValueChange?.(model, details),
      write: (model) => store.set('selectedValue', model),
      // The app can leave selected items out of the items, such as when it filters them itself.
      getKeptMissingValues: () => null,
    });
    // For the lifetime of the store, like the value itself.
    void this.value.subscribe(({ proposal }) => {
      if (proposal == null) {
        // The parent replaced the selection. An anchor from the previous one would make the
        // next Shift interaction start from an item that no longer anchors the selection.
        this.anchor = NO_ANCHOR;
      } else if (proposal.payload !== undefined) {
        // A change that sets none, such as Ctrl+A or a removal, keeps the current one.
        this.anchor = proposal.payload;
      }
    });
  }

  /**
   * Selects or deselects an item, or toggles it when `selected` is `undefined`. With
   * multiple selection, the rest of the selection stays as it is. With `propagate`, as
   * for a checkbox, the change spreads through the hierarchy following
   * `checkboxSelectionPropagation`.
   */
  public setItemSelected = (
    itemValue: TreeItemValue,
    selected: boolean | undefined,
    propagate: boolean,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) => {
    const { state } = this.store;
    let newSelected: TreeItemValue[] | TreeItemValue | null;

    if (state.multiple !== false) {
      const selectedIds = normalizeSelectedItems(state.selectedValue);
      if (propagate) {
        newSelected = setItemChecked(state, selectedIds, itemValue, selected);
      } else {
        const isSelectedBefore = selectors.isItemSelected(state, itemValue);
        const select = selected ?? !isSelectedBefore;
        if (!select) {
          newSelected = selectedIds.filter((id) => id !== itemValue);
        } else if (isSelectedBefore) {
          newSelected = selectedIds.slice();
        } else {
          newSelected = [...selectedIds, itemValue];
        }
      }
    } else {
      const select = selected ?? !selectors.isItemSelected(state, itemValue);
      // Deselecting another item than the selected one leaves the selection as it is.
      if (!select && state.selectedValue !== itemValue) {
        return;
      }
      newSelected = select ? itemValue : null;
    }

    this.propose(newSelected, reason, event, { itemValue, focus: itemValue });
  };

  /**
   * A click, tap, or Space/Enter on an item, as the APG selection models describe:
   * - Shift+press selects the range from the anchor. With `multiple`, the range adds to the
   *   selection, and with `multiple="opt-in"`, it replaces the selection unless Ctrl/Cmd is
   *   held too.
   * - `multiple` toggles the item on every press, and `multiple="opt-in"` does with
   *   Ctrl/Cmd or on touch, which has no modifier keys.
   * - Otherwise, the press makes the item the selection.
   *
   * A press on a checkbox toggles its item in every mode, and only that press
   * propagates through the hierarchy.
   *
   * Returns `false` when the item can't be selected, and the press does nothing.
   */
  public press = (
    itemValue: TreeItemValue,
    modifiers: PressModifiers,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ): boolean => {
    if (!selectors.canItemBeSelected(this.store.state, itemValue)) {
      return false;
    }
    const { shiftKey = false, ctrlKey = false, touch = false } = modifiers;
    const { multiple } = this.store.state;
    // Also known for a row that isn't rendered, such as in a virtualized list.
    const toggle = this.store.items.isCheckboxItem(itemValue);
    const replaceOnPress = multiple === 'opt-in' && !touch;

    if (shiftKey && multiple) {
      const anchor = this.resolveAnchor();
      const start = anchor ?? this.getDefaultAnchor();
      if (start == null) {
        return true;
      }
      if (replaceOnPress && ctrlKey && !toggle) {
        this.propose(this.addRange(start, itemValue), reason, event, {
          itemValue,
          focus: itemValue,
        });
      } else {
        this.selectRange(start, itemValue, anchor != null, reason, event);
      }
      return true;
    }

    if (toggle || (multiple && (!replaceOnPress || ctrlKey))) {
      this.setItemSelected(itemValue, undefined, toggle, reason, event);
      return true;
    }

    this.propose(multiple ? this.replaceWith([itemValue]) : itemValue, reason, event, {
      itemValue,
      focus: itemValue,
    });
    return true;
  };

  /**
   * Moves the selection to an item, as focus moves to it with `multiple="opt-in"`. A disabled
   * item can't be selected, so the selection stays where it was while focus is on one.
   */
  public moveTo = (
    itemValue: TreeItemValue,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) => {
    // An item with a checkbox only changes through it, as with `multiple`.
    if (this.store.items.isCheckboxItem(itemValue)) {
      return;
    }
    const anchor = { itemValue, focus: itemValue };
    if (!selectors.canItemBeSelected(this.store.state, itemValue)) {
      this.anchor = anchor;
      return;
    }
    this.propose(this.replaceWith([itemValue]), reason, event, anchor);
  };

  /**
   * Selects the range from the anchor to an item as focus moves to it from `focusedItemValue`,
   * so the range grows and shrinks as focus moves.
   */
  public extendTo = (
    itemValue: TreeItemValue,
    focusedItemValue: TreeItemValue,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) => {
    if (!this.store.state.multiple) {
      return;
    }
    // The anchor holds while focus is still on the item that set or kept it. Once focus
    // moved another way, such as by typing, a new range starts at the focused item.
    const anchor = this.anchor.focus === focusedItemValue ? this.resolveAnchor() : null;
    this.selectRange(anchor ?? focusedItemValue, itemValue, anchor != null, reason, event);
  };

  /**
   * Adds the rows from `itemValue` to `edgeItemId`, such as the first or last row, to the selection.
   * With `multiple`, the range starts at `itemValue`, so a Shift+Arrow key can shrink it back.
   */
  public selectRangeTo = (
    itemValue: TreeItemValue,
    edgeItemId: TreeItemValue,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) => {
    const { multiple } = this.store.state;
    if (multiple === true) {
      this.selectRange(itemValue, edgeItemId, false, reason, event);
    } else if (multiple) {
      this.propose(this.addRange(itemValue, edgeItemId), reason, event, {
        itemValue: edgeItemId,
        focus: edgeItemId,
      });
    }
  };

  /** Converts an uncontrolled selection to the shape of a new `multiple` value. */
  public handleMultipleChange = (multiple: TreeMultiple) => {
    const { selectedValue, selectedValueProp } = this.store.state;
    if (selectedValueProp !== undefined) {
      return;
    }
    if (multiple) {
      if (!Array.isArray(selectedValue)) {
        this.store.set(
          'selectedValue',
          selectedValue == null ? EMPTY_ARRAY : [selectedValue as TreeItemValue],
        );
      }
    } else if (Array.isArray(selectedValue)) {
      this.store.set('selectedValue', selectedValue[0] ?? null);
    }
  };

  /**
   * Selects every item, in tree order, including the ones under collapsed parents. While
   * filtering, selects the items the filter shows. As with any change that replaces the
   * selection, selected items that users can't deselect stay selected.
   */
  public selectAll = (reason: TreeRootSelectionChangeEventReason, event?: Event) => {
    const state = this.store.state;
    if (state.disabled || !state.multiple) {
      return;
    }
    const selectedSet = selectors.selectedValueSet(state);
    const itemValues: TreeItemValue[] = [];
    // Selected items that can't be selected keep their place in tree order.
    forEachDescendant(projectedChildrenLookupSelector(state), null, (itemValue) => {
      if (selectedSet.has(itemValue) || selectors.canItemBeSelected(state, itemValue)) {
        itemValues.push(itemValue);
      }
    });
    // The walk has every selected item the filter shows, so only the hidden ones are left.
    for (const itemValue of normalizeSelectedItems(state.selectedValue)) {
      if (selectors.hasItem(state, itemValue) && selectors.isItemFilteredOut(state, itemValue)) {
        itemValues.push(itemValue);
      }
    }
    this.propose(itemValues, reason, event);
  };

  private isItemRendered(itemValue: TreeItemValue): boolean {
    return selectors.flatListIndex(this.store.state, itemValue) !== -1;
  }

  /** The anchor, or `null` when there's none or its row isn't shown, such as under a collapsed parent. */
  private resolveAnchor(): TreeItemValue | null {
    const { itemValue } = this.anchor;
    return itemValue != null && this.isItemRendered(itemValue) ? itemValue : null;
  }

  /**
   * Where a range starts when nothing was pressed or selected before it, such as with a
   * selection from `defaultSelectedValue`: the first selected row, or the first row.
   */
  private getDefaultAnchor(): TreeItemValue | null {
    const state = this.store.state;
    return selectors.firstSelectedRow(state) ?? getFirstNavigableItem(state);
  }

  /**
   * Replaces the selection with `itemValues`. Selected items that users can't deselect stay
   * selected: the ones that can't be selected anymore, such as disabled ones, and the ones
   * the filter hides. Ids the tree doesn't know are dropped.
   */
  private replaceWith(itemValues: TreeItemValue[]): TreeItemValue[] {
    const state = this.store.state;
    const kept = normalizeSelectedItems(state.selectedValue).filter(
      (id) =>
        selectors.hasItem(state, id) &&
        (!selectors.canItemBeSelected(state, id) || selectors.isItemFilteredOut(state, id)),
    );
    if (kept.length === 0) {
      return itemValues;
    }
    const replacement = new Set(itemValues);
    return [...itemValues, ...kept.filter((id) => !replacement.has(id))];
  }

  /** The rows between two rows that can be selected, in tree order. */
  private selectableRowsBetween(from: TreeItemValue, to: TreeItemValue): TreeItemValue[] {
    const state = this.store.state;
    const flatList = selectors.flatList(state);
    const indexA = selectors.flatListIndex(state, from);
    const indexB = selectors.flatListIndex(state, to);
    const rows: TreeItemValue[] = [];
    if (indexA === -1 || indexB === -1) {
      return rows;
    }
    for (let index = Math.min(indexA, indexB); index <= Math.max(indexA, indexB); index += 1) {
      if (selectors.canItemBeSelected(state, flatList[index])) {
        rows.push(flatList[index]);
      }
    }
    return rows;
  }

  /** Adds the rows between two rows to `baseline`, which is the selection by default. */
  private addRange(
    from: TreeItemValue,
    to: TreeItemValue,
    baseline: readonly TreeItemValue[] = normalizeSelectedItems(this.store.state.selectedValue),
  ): TreeItemValue[] {
    return [...new Set([...baseline, ...this.selectableRowsBetween(from, to)])];
  }

  /**
   * Selects the range from `anchor` to `itemValue`, keeping `anchor` for the next range.
   * `continued` tells whether `anchor` is the current anchor, whose last range this one replaces.
   */
  private selectRange(
    anchor: TreeItemValue,
    itemValue: TreeItemValue,
    continued: boolean,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) {
    const baseline = this.getRangeBaseline(continued);
    const result = this.replaceWith(this.addRange(anchor, itemValue, baseline));
    this.propose(result, reason, event, {
      itemValue: anchor,
      focus: itemValue,
      range: { baseline, result },
    });
  }

  /**
   * The selection a range adds to. With `multiple="opt-in"`, ranges replace the selection. With
   * `multiple`, a range that continues the last one starts over from its baseline while that range
   * is still the selection, so it can grow or shrink without deselecting the items selected before
   * it. Any other range adds to the selection, such as after a press, Ctrl+A, or once focus moved
   * without Shift.
   */
  private getRangeBaseline(continued: boolean): readonly TreeItemValue[] {
    const { multiple, selectedValue } = this.store.state;
    if (multiple !== true) {
      return EMPTY_ARRAY;
    }
    const { range } = this.anchor;
    return continued && range != null && haveSameMembers(range.result, selectedValue)
      ? range.baseline
      : normalizeSelectedItems(selectedValue);
  }

  public actions = {
    // A copy, so the caller can't change the tree's own set.
    getSelectedValues: () => new Set(selectors.selectedValueSet(this.store.state)),
    isItemSelected: (itemValue: TreeItemValue) =>
      selectors.isItemSelected(this.store.state, itemValue),
    // Toggle this one item: in multiple mode the action must leave the rest of
    // the selection alone. Single mode has nothing to keep — selecting one item
    // there does replace the selection.
    setItemSelection: (itemValue: TreeItemValue, selected: boolean) =>
      this.value.run(() => {
        // An unknown id may be an item added in the same handler, which renders later.
        // Unlike a press, the action still changes a disabled item.
        const meta = selectors.itemMeta(this.store.state, itemValue);
        if (meta == null || meta.selectable) {
          this.setItemSelected(itemValue, selected, true, REASONS.imperativeAction);
        }
      }),
  };

  /** Proposes a selection, with the anchor it sets once it takes effect. */
  private propose(
    model: SelectionModel,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
    anchor?: SelectionAnchor,
  ): void {
    this.value.propose(model, createChangeEventDetails(reason, event), anchor);
  }
}

export type SelectionModel = TreeState['selectedValue'];
