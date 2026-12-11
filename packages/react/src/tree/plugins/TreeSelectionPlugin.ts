import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { EMPTY_ARRAY, NOOP } from '@base-ui/utils/empty';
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
import { forEachDescendant } from '../utils/forEachDescendant';
import { NestedChanges } from '../utils/NestedChanges';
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

  private pendingControlledAnchor: {
    anchor: SelectionAnchor;
    model: SelectionModel;
  } | null = null;

  /**
   * The ids a removal dropped from a controlled `selectedValue`, and the prop they were
   * dropped from. The prop holds them until the parent applies the removal, so a change
   * made meanwhile must not report them again.
   */
  private prunedIds: { prop: SelectionModel; ids: ReadonlySet<TreeItemValue> } | null = null;

  /** The actions called while a change is written, which run once it is. */
  private nestedChanges = new NestedChanges();

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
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

    this.setSelectedItems(newSelected, reason, event, {
      anchor: { itemValue, focus: itemValue },
    });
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
        this.setSelectedItems(this.addRange(start, itemValue), reason, event, {
          anchor: { itemValue, focus: itemValue },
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

    this.setSelectedItems(multiple ? this.replaceWith([itemValue]) : itemValue, reason, event, {
      anchor: { itemValue, focus: itemValue },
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
      this.applyAnchor(anchor);
      return;
    }
    this.setSelectedItems(this.replaceWith([itemValue]), reason, event, { anchor });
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
      this.setSelectedItems(this.addRange(itemValue, edgeItemId), reason, event, {
        anchor: { itemValue: edgeItemId, focus: edgeItemId },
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

  public handleControlledSelectedItemsChange(model: SelectionModel): void {
    const pending = this.pendingControlledAnchor;
    if (pending != null && haveSameMembers(pending.model, model)) {
      this.pendingControlledAnchor = null;
      this.applyAnchor(pending.anchor);
    } else if (!haveSameMembers(this.store.state.selectedValue, model)) {
      // The parent replaced the controlled model independently. Any anchor from
      // the previous model would make the next Shift interaction start from an
      // item that no longer anchors the selection.
      this.pendingControlledAnchor = null;
      this.applyAnchor(NO_ANCHOR);
    }
    // Otherwise, the parent passed a copy of the same selection, such as on a re-render.
  }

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
    this.setSelectedItems(itemValues, reason, event);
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

  private applyAnchor(anchor: SelectionAnchor) {
    this.anchor = anchor;
  }

  /**
   * Records the anchor a controlled change sets once the parent accepts its model. A change
   * that sets none, such as Ctrl+A or a removal, keeps the current one, as while uncontrolled.
   */
  private keepAnchorUntilAccepted(model: SelectionModel, anchor: SelectionAnchor | undefined) {
    if (this.store.state.selectedValueProp !== undefined) {
      this.pendingControlledAnchor = { anchor: anchor ?? this.anchor, model };
    }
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
    this.setSelectedItems(result, reason, event, {
      anchor: { itemValue: anchor, focus: itemValue, range: { baseline, result } },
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
      this.nestedChanges.run(() => {
        // An unknown id may be an item added in the same handler, which renders later.
        // Unlike a press, the action still changes a disabled item.
        const meta = selectors.itemMeta(this.store.state, itemValue);
        if (meta == null || meta.selectable) {
          this.setItemSelected(itemValue, selected, true, REASONS.imperativeAction);
        }
      }),
  };

  /**
   * @internal Drops removed items from the selection of `state`. Returns the
   * update to apply along with the removal, and a `dispatch` that reports the
   * change once it is applied. The removal already happened, so the change
   * can't be canceled.
   */
  public pruneRemovedItems(
    removedValues: ReadonlySet<TreeItemValue>,
    state: TreeState<TItem>,
  ): { updates: Partial<TreeState<TItem>>; dispatch: () => void } {
    const pruned = filterSelectionModel(state.selectedValue, (id) => !removedValues.has(id));
    if (pruned === state.selectedValue) {
      return { updates: {}, dispatch: NOOP };
    }
    if (state.selectedValueProp !== undefined) {
      const ids = new Set(
        this.prunedIds?.prop === state.selectedValueProp ? this.prunedIds.ids : undefined,
      );
      for (const id of normalizeSelectedItems(state.selectedValue)) {
        if (removedValues.has(id)) {
          ids.add(id);
        }
      }
      this.prunedIds = { prop: state.selectedValueProp, ids };
    }
    const { context } = this.store;
    return {
      updates: state.selectedValueProp === undefined ? { selectedValue: pruned } : {},
      dispatch: () => {
        // The prop may still hold the ids earlier removals pruned too.
        const reported = this.withoutPrunedIds(pruned);
        this.keepAnchorUntilAccepted(reported, undefined);
        context.onSelectedValueChange?.(
          copySelectionModel(reported),
          createChangeEventDetails(REASONS.missing),
        );
      },
    };
  }

  /**
   * The model without the removed ids a controlled parent still passes because it
   * hasn't re-rendered since their removal. The other ids missing from the tree stay.
   */
  private withoutPrunedIds(
    model: TreeItemValue[] | TreeItemValue | null,
  ): TreeItemValue[] | TreeItemValue | null;
  private withoutPrunedIds(model: SelectionModel): SelectionModel;
  private withoutPrunedIds(model: SelectionModel): SelectionModel {
    const { state } = this.store;
    if (this.prunedIds != null && this.prunedIds.prop !== state.selectedValueProp) {
      this.prunedIds = null;
    }
    const prunedIds = this.prunedIds?.ids;
    if (prunedIds == null || model == null) {
      return model;
    }
    return filterSelectionModel(
      model,
      (itemValue) => !prunedIds.has(itemValue) || selectors.hasItem(state, itemValue),
    );
  }

  /**
   * @internal Applies a new selection model, unless it's a no-op or
   * `onSelectedValueChange` cancels it.
   */
  public setSelectedItems(
    newModel: TreeItemValue[] | TreeItemValue | null,
    reason: TreeRootSelectionChangeEventReason,
    event?: Event,
    options: {
      /**
       * The range anchor the change sets once committed: at once while
       * uncontrolled, or once a controlled parent accepts the model.
       */
      anchor?: SelectionAnchor | undefined;
      /** Whether the tree makes the change on its own, so it isn't announced and can't be canceled. */
      automatic?: boolean | undefined;
    } = {},
  ): void {
    const { anchor, automatic = false } = options;
    newModel = this.withoutPrunedIds(newModel);

    // No-op guard: don't fire onSelectedValueChange (or churn state) when the
    // resulting model is identical to the current one — e.g. re-clicking the
    // already-selected item in single-select mode. The anchor still moves, as the
    // gesture that made it would have.
    if (selectionModelsEqual(this.store.state.selectedValue, newModel)) {
      if (anchor !== undefined) {
        this.applyAnchor(anchor);
      }
      return;
    }

    // An action called from `onSelectedValueChange` waits for the write, which would
    // overwrite it.
    this.nestedChanges.write(() => {
      this.keepAnchorUntilAccepted(newModel, anchor);

      const details = createChangeEventDetails(reason, event);
      // Recorded before the callback, which a controlled parent can apply synchronously.
      const { status } = this.store;
      status?.handleSelectionProposal(
        automatic || reason === REASONS.imperativeAction ? undefined : newModel,
      );
      // Reports the model the tree stores, so controlled and uncontrolled trees agree.
      this.store.context.onSelectedValueChange?.(copySelectionModel(newModel), details);
      if (details.isCanceled && !automatic) {
        if (this.pendingControlledAnchor?.model === newModel) {
          this.pendingControlledAnchor = null;
        }
        status?.discardUserSelection(newModel);
        return;
      }
      // Only persist internally when uncontrolled; when `selectedValue` is
      // controlled the prop drives the state (synced by the store observer).
      if (this.store.state.selectedValueProp === undefined) {
        this.store.set('selectedValue', newModel);
        // A canceled change leaves the anchor where it was.
        if (anchor !== undefined) {
          this.applyAnchor(anchor);
        }
      }
    });
  }
}

/**
 * Structural equality for selection models: scalar/null single-selection values,
 * and ordered arrays. Two arrays are equal only when they hold the same ids in the
 * same order (conservative — a reorder is reported as a change).
 */
function selectionModelsEqual(a: SelectionModel, b: SelectionModel): boolean {
  if (a === b) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return areArraysEqual(a, b);
  }
  return false;
}

export type SelectionModel = readonly TreeItemValue[] | TreeItemValue | null;

/** Copies an array model, so a change handler can't mutate the tree's own array. */
function copySelectionModel(model: SelectionModel): TreeItemValue[] | TreeItemValue | null {
  // Only an array is an object: the other models are ids or `null`.
  return model !== null && typeof model === 'object' ? [...model] : model;
}

/**
 * The model without the ids `keep` rejects, keeping its shape: an array stays an
 * array, and a rejected single id becomes `null`. Returns the same model when it
 * keeps every id.
 */
function filterSelectionModel(
  model: SelectionModel,
  keep: (itemValue: TreeItemValue) => boolean,
): SelectionModel {
  if (model == null) {
    return model;
  }
  if (Array.isArray(model)) {
    const kept = model.filter(keep);
    return kept.length === model.length ? model : kept;
  }
  return keep(model as TreeItemValue) ? model : null;
}
