import { EMPTY_ARRAY } from '@base-ui/utils/empty';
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
  getSelectedValues,
  normalizeSelectedItems,
  projectedChildrenLookupSelector,
  selectors,
} from '../store/selectors';
import { getFirstNavigableItem } from '../store/treeNavigation';
import { setItemChecked } from '../store/checkboxHierarchy';
import { TreeControlledValue } from '../store/controlledValue';
import { forEachDescendant } from '../utils/forEachDescendant';
import { haveSameMembers } from '../utils/haveSameMembers';

export interface PressModifiers {
  shiftKey?: boolean | undefined;
  /** Ctrl, or Cmd on macOS. */
  ctrlKey?: boolean | undefined;
}

/** `focus` is the item that had focus when the anchor was last set or kept. */
interface SelectionAnchor {
  itemValue: TreeItemValue | null;
  focus: TreeItemValue | null;
  range?: SelectionRange | undefined;
}

interface SelectionRange {
  baseline: readonly TreeItemValue[];
  result: readonly TreeItemValue[];
}

const NO_ANCHOR: SelectionAnchor = { itemValue: null, focus: null };

export class TreeSelectionPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private anchor: SelectionAnchor = NO_ANCHOR;

  /**
   * A change carries the anchor it sets once it takes effect, which can wait for a controlled
   * parent to pass it back.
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
      report: (model, details) => {
        // Pruning starts from the old selection. The same transaction can also
        // change which of the remaining items support selection.
        const selection =
          details.reason === REASONS.missing && Array.isArray(model)
            ? getSelectedValues(store.state, model)
            : model;
        store.context.onSelectedValueChange?.(selection, details);
      },
      write: (model) => store.set('selectedValue', model),
      // The app can leave selected items out of the items, such as when it filters them itself.
      getKeptMissingValues: () => null,
    });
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

  /** Toggles the item when `selected` is `undefined`. */
  public setItemSelected = (
    itemValue: TreeItemValue,
    selected: boolean | undefined,
    propagate: boolean,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) => {
    const state = this.value.getActionState(this.store.state, reason);
    let newSelected: TreeItemValue[] | TreeItemValue | null;

    if (state.multiple !== false) {
      newSelected = setItemChecked(state, getSelectedValues(state), itemValue, selected, {
        propagate,
        selectedSet: selectors.selectedValueSet(state),
      });
    } else {
      const select = selected ?? !selectors.isItemSelected(state, itemValue);
      if (!select && state.selectedValue !== itemValue) {
        return;
      }
      newSelected = select ? itemValue : null;
    }

    this.value.propose(newSelected, reason, event, { itemValue, focus: itemValue });
  };

  /** A click, tap, or Space/Enter on an item, as the APG selection models describe. */
  public press = (
    itemValue: TreeItemValue,
    modifiers: PressModifiers,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ): boolean => {
    if (!selectors.canItemBeSelected(this.store.state, itemValue)) {
      return false;
    }
    const { shiftKey = false, ctrlKey = false } = modifiers;
    const { multiple } = this.store.state;
    const toggle = this.store.rows.isCheckboxItem(itemValue);

    if (shiftKey && multiple) {
      const anchor = this.resolveAnchor();
      const start = anchor ?? this.getDefaultAnchor();
      if (start == null) {
        return true;
      }
      if (multiple === 'opt-in' && ctrlKey) {
        this.value.propose(this.addRange(start, itemValue), reason, event, {
          itemValue,
          focus: itemValue,
        });
      } else {
        this.selectRange(start, itemValue, anchor != null, reason, event);
      }
      return true;
    }

    if (toggle || multiple === true || (multiple === 'opt-in' && ctrlKey)) {
      this.setItemSelected(itemValue, undefined, toggle, reason, event);
      return true;
    }

    this.value.propose(multiple ? this.replaceWith([itemValue]) : itemValue, reason, event, {
      itemValue,
      focus: itemValue,
    });
    return true;
  };

  public moveTo = (
    itemValue: TreeItemValue,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) => {
    const { state } = this.store;
    // Checkbox items only toggle on a press. Items such as links can opt out of selection.
    if (
      this.store.rows.isCheckboxItem(itemValue) ||
      !selectors.isItemSelectionSupported(state, itemValue)
    ) {
      return;
    }
    let selection: SelectionModel;
    if (selectors.isItemDisabled(state, itemValue)) {
      selection = state.multiple ? EMPTY_ARRAY : null;
    } else {
      selection = state.multiple ? this.replaceWith([itemValue]) : itemValue;
    }
    this.value.propose(selection, reason, event, { itemValue, focus: itemValue });
  };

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

  /** With `multiple`, the range starts at `itemValue`, so a Shift+Arrow key can shrink it back. */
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
      this.value.propose(this.addRange(itemValue, edgeItemId), reason, event, {
        itemValue: edgeItemId,
        focus: edgeItemId,
      });
    }
  };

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

  public selectAll = (reason: TreeRootSelectionChangeEventReason, event?: Event) => {
    const state = this.store.state;
    if (state.disabled || !state.multiple) {
      return;
    }
    const itemValues: TreeItemValue[] = [];
    // Selected disabled items keep their place in tree order.
    forEachDescendant(projectedChildrenLookupSelector(state), null, (itemValue) => {
      if (
        selectors.canItemBeSelected(state, itemValue) ||
        selectors.isItemSelected(state, itemValue)
      ) {
        itemValues.push(itemValue);
      }
    });
    // The walk has every selected item the filter shows, so only the hidden ones are left.
    for (const itemValue of getSelectedValues(state)) {
      if (selectors.hasItem(state, itemValue) && selectors.isItemFilteredOut(state, itemValue)) {
        itemValues.push(itemValue);
      }
    }
    this.value.propose(itemValues, reason, event);
  };

  private isItemRendered(itemValue: TreeItemValue): boolean {
    return selectors.flatListIndex(this.store.state, itemValue) !== -1;
  }

  private resolveAnchor(): TreeItemValue | null {
    const { itemValue } = this.anchor;
    return itemValue != null && this.isItemRendered(itemValue) ? itemValue : null;
  }

  private getDefaultAnchor(): TreeItemValue | null {
    const state = this.store.state;
    return selectors.firstSelectedRow(state) ?? getFirstNavigableItem(state);
  }

  /** Keeps the selected items that users can't deselect: disabled, or hidden by the filter. */
  private replaceWith(itemValues: TreeItemValue[]): TreeItemValue[] {
    const state = this.store.state;
    const kept = normalizeSelectedItems(state.selectedValue).filter(
      (id) =>
        selectors.isItemSelectionSupported(state, id) &&
        (!selectors.canItemBeSelected(state, id) || selectors.isItemFilteredOut(state, id)),
    );
    if (kept.length === 0) {
      return itemValues;
    }
    const replacement = new Set(itemValues);
    return [...itemValues, ...kept.filter((id) => !replacement.has(id))];
  }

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

  private addRange(
    from: TreeItemValue,
    to: TreeItemValue,
    baseline: readonly TreeItemValue[] = getSelectedValues(this.store.state),
  ): TreeItemValue[] {
    return [...new Set([...baseline, ...this.selectableRowsBetween(from, to)])];
  }

  /** With `continued`, `anchor` is the current anchor, whose last range this one replaces. */
  private selectRange(
    anchor: TreeItemValue,
    itemValue: TreeItemValue,
    continued: boolean,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
  ) {
    const baseline = this.getRangeBaseline(continued);
    const result = this.replaceWith(this.addRange(anchor, itemValue, baseline));
    this.value.propose(result, reason, event, {
      itemValue: anchor,
      focus: itemValue,
      range: { baseline, result },
    });
  }

  /**
   * With `multiple`, a range that continues the last one starts over from its baseline while that
   * range is still the selection, so it can grow or shrink without deselecting the items selected
   * before it.
   */
  private getRangeBaseline(continued: boolean): readonly TreeItemValue[] {
    const { multiple, selectedValue } = this.store.state;
    if (multiple !== true) {
      return EMPTY_ARRAY;
    }
    const { range } = this.anchor;
    return continued && range != null && haveSameMembers(range.result, selectedValue)
      ? getSelectedValues(this.store.state, range.baseline)
      : getSelectedValues(this.store.state);
  }

  public actions = {
    // A copy, so the caller can't change the tree's own set.
    getSelectedValues: () => new Set(getSelectedValues(this.store.state)),
    isItemSelected: (itemValue: TreeItemValue) =>
      selectors.isItemSelected(this.store.state, itemValue),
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
}

export type SelectionModel = TreeState['selectedValue'];
