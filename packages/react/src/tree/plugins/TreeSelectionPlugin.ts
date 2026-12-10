import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { EMPTY_ARRAY, NOOP } from '@base-ui/utils/empty';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type {
  TreeItemValue,
  TreeItemLookupKey,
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
import { forEachDescendant } from '../utils/forEachDescendant';
import { getParentKey } from '../utils/itemKey';
import { NestedChanges } from '../utils/NestedChanges';
import { haveSameMembers } from '../utils/haveSameMembers';
import { collectAncestorIds, isInSubtreeOf } from '../utils/pruneDescendantIds';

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

  /** The children before the latest items change, which tell the children it added. */
  declare private previousChildrenLookup: TreeState['itemOrderedChildValuesLookup'];

  /** The actions called while a change is written, which run once it is. */
  private nestedChanges = new NestedChanges();

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    this.previousChildrenLookup = store.state.itemOrderedChildValuesLookup;
    // A store-lifetime subscription, like the ones the store makes on itself.
    void store.observe(
      (state: TreeState<TItem>) => state.itemOrderedChildValuesLookup,
      (_lookup, previousLookup) => {
        this.previousChildrenLookup = previousLookup;
      },
    );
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
      const isSelectedBefore = selectors.isItemSelected(state, itemValue);
      // A checkbox toggles from its own state, which its descendants can make checked.
      const isChecked = propagate
        ? selectors.checkboxSelectionStatus(state, itemValue) === 'checked'
        : isSelectedBefore;
      const select = selected ?? !isChecked;
      if (!select) {
        newSelected = selectedIds.filter((id) => id !== itemValue);
      } else if (isSelectedBefore) {
        // A selected item that isn't fully checked still propagates to its subtree now.
        newSelected = selectedIds.slice();
      } else {
        newSelected = [...selectedIds, itemValue];
      }
      if (propagate) {
        newSelected = this.propagateSelection(newSelected, itemValue, select);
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

  /** Whether a checkbox press spreads through the hierarchy. It never does with single selection. */
  public canPropagate(): boolean {
    const { descendants, parents } = selectors.checkboxSelectionPropagation(this.store.state);
    return Boolean(descendants || parents);
  }

  /**
   * Re-establish checkbox propagation around the parents whose children an items
   * change changed. The rest of the selection may come from presses that don't
   * propagate, so it stays as is. A checkbox item propagates, unlike a plain item,
   * whose press selects it only.
   */
  public reconcileSelectionAfterItemsMutation = (
    changedParentKeys: ReadonlySet<TreeItemLookupKey>,
    removedValues: ReadonlySet<TreeItemValue> | undefined,
  ): void => {
    const { state } = this.store;
    // A controlled parent may not have applied the removal yet.
    const selectedIds = normalizeSelectedItems(
      removedValues?.size
        ? filterSelectionModel(state.selectedValue, (id) => !removedValues.has(id))
        : state.selectedValue,
    );
    // Propagation only ever adds items next to existing ones.
    if (!this.canPropagate() || selectedIds.length === 0) {
      return;
    }
    const selectedSet = new Set(selectedIds);

    // A removed parent has no meta anymore.
    const changedParentIds: TreeItemValue[] = [];
    for (const key of changedParentKeys) {
      const meta = state.itemMetaLookup[key];
      if (meta != null) {
        changedParentIds.push(meta.value);
      }
    }
    if (changedParentIds.length === 0) {
      return;
    }

    const { descendants, parents } = selectors.checkboxSelectionPropagation(state);
    const added = new Set<TreeItemValue>();
    const selection: SelectionDraft = {
      has: (itemValue) => selectedSet.has(itemValue) || added.has(itemValue),
      add: (itemValue) => added.add(itemValue),
    };
    // The new children now selected with their whole subtree.
    const walkedIds = new Set<TreeItemValue>();
    if (descendants) {
      // Shallowest first, so a walk covers the changed parents below it.
      changedParentIds.sort(
        (a, b) => selectors.itemLevel(state, a) - selectors.itemLevel(state, b),
      );
      for (const parentValue of changedParentIds) {
        if (isInSubtreeOf(state, parentValue, walkedIds)) {
          continue;
        }
        // A parent that can't be selected follows its closest selectable ancestor.
        let ownerId: TreeItemValue | null = parentValue;
        while (ownerId != null && !isItemCheckable(state, ownerId)) {
          ownerId = selectors.itemParentValue(state, ownerId);
        }
        if (
          ownerId == null ||
          !this.store.items.isCheckboxItem(ownerId) ||
          !(
            selection.has(ownerId) ||
            (parents && this.wasCheckedThroughDescendants(ownerId, selectedSet))
          )
        ) {
          continue;
        }
        // Only the new children follow the parent: the user may have unchecked the others.
        const previousChildIds = new Set(this.previousChildrenLookup[getParentKey(parentValue)]);
        for (const childValue of selectors.itemOrderedChildValues(state, parentValue)) {
          if (previousChildIds.has(childValue)) {
            continue;
          }
          walkedIds.add(childValue);
          if (!selection.has(childValue) && isItemCheckable(state, childValue)) {
            selection.add(childValue);
          }
          selectDescendants(state, selection, childValue);
        }
      }
    }

    if (parents) {
      // A changed parent can become fully selected, and so can its ancestors.
      const parentValues = new Set([
        ...changedParentIds,
        ...collectAncestorIds(state, changedParentIds),
      ]);
      for (const parentValue of parentValues) {
        if (!this.store.items.isCheckboxItem(parentValue)) {
          parentValues.delete(parentValue);
        }
      }
      selectFullySelectedParents(state, selection, parentValues, walkedIds);
    }

    if (added.size === 0) {
      return;
    }
    this.setSelectedItems([...selectedIds, ...added], REASONS.none, undefined, {
      automatic: true,
    });
  };

  /**
   * Whether an item showed as checked through its descendants before the items
   * changed: the ones that stay and can be checked are all selected, and one is.
   */
  private wasCheckedThroughDescendants(
    itemValue: TreeItemValue,
    selectedSet: ReadonlySet<TreeItemValue>,
  ): boolean {
    const { state } = this.store;
    let hasSelected = false;
    const allSelected = forEachDescendant(
      this.previousChildrenLookup,
      itemValue,
      (descendantId) => {
        // Like the checkbox status, ignore the descendants that can't be checked, even selected.
        if (!isItemCheckable(state, descendantId)) {
          return true;
        }
        if (selectedSet.has(descendantId)) {
          hasSelected = true;
        }
        return selectedSet.has(descendantId);
      },
    );
    return allSelected && hasSelected;
  }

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

  /**
   * Spreads the toggle of an item's checkbox through the hierarchy of `newModel`, which
   * selects or deselects the item as `selected` says.
   */
  private propagateSelection(
    newModel: TreeItemValue[],
    toggledItemId: TreeItemValue,
    selected: boolean,
  ): TreeItemValue[] {
    if (!this.canPropagate()) {
      return newModel;
    }
    const { state } = this.store;
    const { descendants, parents } = selectors.checkboxSelectionPropagation(state);
    const newModelSet = new Set(newModel);
    let changed = false;

    if (selected) {
      // Items selected with their whole subtree, which the parent check skips.
      const fullySelectedIds = new Set<TreeItemValue>();
      if (descendants) {
        changed = selectDescendants(state, newModelSet, toggledItemId);
        fullySelectedIds.add(toggledItemId);
      }
      if (parents) {
        changed =
          selectFullySelectedParents(
            state,
            newModelSet,
            collectAncestorIds(state, [toggledItemId]),
            fullySelectedIds,
          ) || changed;
      }
    } else {
      if (parents) {
        // Deselecting an item deselects its selectable ancestors.
        for (const ancestorId of collectAncestorIds(state, [toggledItemId])) {
          if (isItemCheckable(state, ancestorId) && newModelSet.delete(ancestorId)) {
            changed = true;
          }
        }
      }
      if (descendants) {
        // Selected items that can't be selected, such as disabled ones, stay selected.
        forEachDescendant(state.itemOrderedChildValuesLookup, toggledItemId, (itemValue) => {
          if (isItemCheckable(state, itemValue) && newModelSet.delete(itemValue)) {
            changed = true;
          }
        });
      }
    }

    return changed ? Array.from(newModelSet) : newModel;
  }
}

/** The selection a propagation adds to. */
interface SelectionDraft {
  has(itemValue: TreeItemValue): boolean;
  add(itemValue: TreeItemValue): void;
}

/**
 * Whether propagation can check or uncheck an item: it supports selection and isn't
 * disabled, itself or through an ancestor. As for the checkboxes, a disabled tree only
 * pauses interaction, so `setItemSelection()` and items changes still propagate in it.
 */
function isItemCheckable(state: TreeState, itemValue: TreeItemValue): boolean {
  const meta = selectors.itemMeta(state, itemValue);
  return meta != null && meta.selectable && !meta.resolvedDisabled;
}

/** Selects every descendant of `itemValue` that can be selected. Returns whether it selected any. */
function selectDescendants(
  state: TreeState,
  selection: SelectionDraft,
  itemValue: TreeItemValue,
): boolean {
  let changed = false;
  // A non-selectable folder is skipped but still walked, so a selectable subtree under it is not.
  forEachDescendant(state.itemOrderedChildValuesLookup, itemValue, (descendantId) => {
    if (!selection.has(descendantId) && isItemCheckable(state, descendantId)) {
      selection.add(descendantId);
      changed = true;
    }
  });
  return changed;
}

/**
 * Selects each of `parentValues` whose subtree is otherwise fully selected, deepest
 * first, so a parent sees the ones below it that this selected. Items that can't
 * be selected don't count, but a parent still needs a selected descendant.
 * `fullySelectedIds` lists items known to be selected with their whole subtree.
 * Returns whether it selected any.
 */
function selectFullySelectedParents(
  state: TreeState,
  selection: SelectionDraft,
  parentValues: Iterable<TreeItemValue>,
  fullySelectedIds: Set<TreeItemValue>,
): boolean {
  const childrenLookup = state.itemOrderedChildValuesLookup;
  // A non-selectable item is exempt itself, but its descendants still count, so a
  // selectable subtree under a non-selectable folder isn't treated as complete.
  const isSelectedOrExempt = (itemValue: TreeItemValue) =>
    fullySelectedIds.has(itemValue) ||
    selection.has(itemValue) ||
    !isItemCheckable(state, itemValue);
  // Only `true` is cached: the selection only grows, so a full subtree stays full.
  const isFullySelected = (itemValue: TreeItemValue): boolean => {
    if (fullySelectedIds.has(itemValue)) {
      return true;
    }
    if (!isSelectedOrExempt(itemValue)) {
      return false;
    }
    const result = forEachDescendant(
      childrenLookup,
      itemValue,
      isSelectedOrExempt,
      (descendantId) => !fullySelectedIds.has(descendantId),
    );
    if (result) {
      fullySelectedIds.add(itemValue);
    }
    return result;
  };
  const hasSelectedDescendant = (itemValue: TreeItemValue) =>
    !forEachDescendant(childrenLookup, itemValue, (descendantId) => !selection.has(descendantId));

  let changed = false;
  // The ancestors of a selectable parent left unselected can't be fully selected.
  const blockedIds = new Set<TreeItemValue>();
  const byDepth = [...parentValues].sort(
    (a, b) => selectors.itemLevel(state, b) - selectors.itemLevel(state, a),
  );
  for (const parentValue of byDepth) {
    if (
      blockedIds.has(parentValue) ||
      selection.has(parentValue) ||
      !isItemCheckable(state, parentValue)
    ) {
      continue;
    }
    const children = selectors.itemOrderedChildValues(state, parentValue);
    if (
      children.length > 0 &&
      children.every(isFullySelected) &&
      hasSelectedDescendant(parentValue)
    ) {
      selection.add(parentValue);
      changed = true;
    } else {
      for (
        let id = selectors.itemParentValue(state, parentValue);
        id != null && !blockedIds.has(id);
        id = selectors.itemParentValue(state, id)
      ) {
        blockedIds.add(id);
      }
    }
  }
  return changed;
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
