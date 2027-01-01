import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { createSelectorMemoized } from '@base-ui/utils/store';
import type {
  TreeCheckboxSelectionPropagation,
  TreeItemMeta,
  TreeItemsState,
  TreeItemValue,
  TreeState,
} from './types';
import { forEachDescendant } from '../utils/forEachDescendant';
import { collectAncestorIds, isInSubtreeOf } from '../utils/pruneDescendantIds';
import {
  getChildValues,
  getItemLevel,
  getItemMeta,
  getParentValue,
  isItemSelectionSupported,
} from './itemLookups';

export type CheckboxHierarchy = Pick<
  TreeState,
  'itemOrderedChildValuesLookup' | 'itemMetaLookup' | 'checkboxSelectionPropagation'
>;

export type CheckboxSelectionStatus = 'checked' | 'indeterminate' | 'empty';

interface CheckboxItemsChange {
  previousItems: TreeItemsState;
  changedParentValues: ReadonlySet<TreeItemValue>;
}

/**
 * The tree-wide `disabled` state doesn't count: it only pauses interaction, so the checkboxes keep
 * showing the selection, and `setItemSelection()` and items changes still propagate.
 */
function isMetaCheckable(meta: TreeItemMeta | undefined): meta is TreeItemMeta {
  return meta != null && meta.selectable && !meta.resolvedDisabled;
}

function isCheckable(
  hierarchy: Pick<CheckboxHierarchy, 'itemMetaLookup'>,
  itemValue: TreeItemValue,
): boolean {
  return isMetaCheckable(getItemMeta(hierarchy, itemValue));
}

export function isItemSelected(
  hierarchy: Pick<TreeState, 'itemMetaLookup'>,
  selection: ReadonlySet<TreeItemValue>,
  itemValue: TreeItemValue,
): boolean {
  return selection.has(itemValue) && isItemSelectionSupported(hierarchy, itemValue);
}

export function canPropagate({ descendants, parents }: TreeCheckboxSelectionPropagation): boolean {
  return Boolean(descendants || parents);
}

/**
 * Adds up the parents level by level, deepest first, so an ancestor is visited once however many
 * items are below it.
 */
function countByAncestor(
  itemMetaLookup: TreeState['itemMetaLookup'],
  itemValues: Iterable<TreeItemValue>,
): Map<TreeItemValue, number> {
  const counts = new Map<TreeItemValue, number>();
  const parentsByLevel: TreeItemValue[][] = [];
  const addToParent = (meta: TreeItemMeta, amount: number) => {
    const { parentValue } = meta;
    if (parentValue === null) {
      return;
    }
    const count = counts.get(parentValue);
    if (count === undefined) {
      const parentLevel = meta.level - 1;
      parentsByLevel[parentLevel] ??= [];
      parentsByLevel[parentLevel].push(parentValue);
    }
    counts.set(parentValue, (count ?? 0) + amount);
  };
  for (const itemValue of itemValues) {
    const meta = itemMetaLookup.get(itemValue);
    if (isMetaCheckable(meta)) {
      addToParent(meta, 1);
    }
  }
  for (let level = parentsByLevel.length - 1; level > 0; level -= 1) {
    for (const parentValue of parentsByLevel[level] ?? EMPTY_ARRAY) {
      addToParent(itemMetaLookup.get(parentValue)!, counts.get(parentValue)!);
    }
  }
  return counts;
}

const getCheckableDescendantCounts = createSelectorMemoized(
  (hierarchy: CheckboxHierarchy) => hierarchy.itemMetaLookup,
  (itemMetaLookup) => countByAncestor(itemMetaLookup, itemMetaLookup.keys()),
);

const getSelectedDescendantCounts = createSelectorMemoized(
  (hierarchy: CheckboxHierarchy) => hierarchy.itemMetaLookup,
  (itemMetaLookup, selection: ReadonlySet<TreeItemValue>) =>
    countByAncestor(itemMetaLookup, selection),
);

/**
 * Every rendered checkbox reads it, so it reads memoized counts rather than walking the
 * descendants.
 */
export function getCheckboxStatus(
  hierarchy: CheckboxHierarchy,
  selection: ReadonlySet<TreeItemValue>,
  itemValue: TreeItemValue,
): CheckboxSelectionStatus {
  if (isItemSelected(hierarchy, selection, itemValue)) {
    return 'checked';
  }

  const total = getCheckableDescendantCounts(hierarchy).get(itemValue) ?? 0;
  if (total === 0) {
    return 'empty';
  }

  const selected = getSelectedDescendantCounts(hierarchy, selection).get(itemValue) ?? 0;
  const { parents, descendants } = hierarchy.checkboxSelectionPropagation;
  // Only derive a checked state when a press can also uncheck the descendants. Otherwise the user
  // couldn't toggle the parent independently.
  if (parents && descendants && selected === total) {
    return 'checked';
  }
  return selected > 0 ? 'indeterminate' : 'empty';
}

/**
 * Without `checked`, it toggles what the checkbox shows, or, without `propagate`, whether the item
 * itself is selected.
 */
export function setItemChecked(
  hierarchy: CheckboxHierarchy,
  selection: readonly TreeItemValue[],
  itemValue: TreeItemValue,
  checked: boolean | undefined,
  {
    propagate = true,
    selectedSet = new Set(selection),
  }: {
    propagate?: boolean | undefined;
    selectedSet?: ReadonlySet<TreeItemValue> | undefined;
  } = {},
): TreeItemValue[] {
  const propagates = propagate && canPropagate(hierarchy.checkboxSelectionPropagation);
  const check =
    checked ??
    (propagates
      ? getCheckboxStatus(hierarchy, selectedSet, itemValue) !== 'checked'
      : !isItemSelected(hierarchy, selectedSet, itemValue));
  let next: TreeItemValue[];
  if (!check) {
    next = selection.filter((id) => id !== itemValue);
  } else if (isItemSelected(hierarchy, selectedSet, itemValue)) {
    // A selected item that isn't fully checked still propagates to its subtree now.
    next = selection.slice();
  } else {
    next = [...selection, itemValue];
  }
  return propagates ? propagateCheck(hierarchy, next, itemValue, check) : next;
}

/**
 * Only the new children follow a checked parent, as the user may have unchecked the others. The
 * rest of the selection stays as is, as it may come from the app or from presses that don't
 * propagate. Only checkbox items propagate: a press on another item selects it only. Returns `null`
 * when no item follows.
 */
export function reconcileCheckboxSelection(
  hierarchy: CheckboxHierarchy,
  selection: readonly TreeItemValue[],
  change: CheckboxItemsChange,
  isCheckboxItem: (itemValue: TreeItemValue) => boolean,
  selectionBeforeRemoval?: ReadonlySet<TreeItemValue>,
): TreeItemValue[] | null {
  if (selection.length === 0 && !selectionBeforeRemoval?.size) {
    return null;
  }
  const { previousItems, changedParentValues } = change;
  const selectedSet = new Set(selection);
  const previousSelection = selectionBeforeRemoval ?? selectedSet;

  const changedParentIds: TreeItemValue[] = [];
  for (const parentValue of changedParentValues) {
    if (hierarchy.itemMetaLookup.has(parentValue)) {
      changedParentIds.push(parentValue);
    }
  }
  if (changedParentIds.length === 0) {
    return null;
  }

  const { descendants, parents } = hierarchy.checkboxSelectionPropagation;
  const added = new Set<TreeItemValue>();
  const draft: SelectionDraft = {
    has: (itemValue) => selectedSet.has(itemValue) || added.has(itemValue),
    add: (itemValue) => added.add(itemValue),
  };
  // The new children now selected with their whole subtree.
  const walkedIds = new Set<TreeItemValue>();
  if (descendants) {
    // Shallowest first, so a walk covers the changed parents below it.
    changedParentIds.sort((a, b) => getItemLevel(hierarchy, a) - getItemLevel(hierarchy, b));
    for (const parentValue of changedParentIds) {
      if (isInSubtreeOf(hierarchy, parentValue, walkedIds)) {
        continue;
      }
      // A parent that can't be checked follows its closest checkable ancestor.
      let ownerId: TreeItemValue | null = parentValue;
      while (ownerId != null && !isCheckable(hierarchy, ownerId)) {
        ownerId = getParentValue(hierarchy, ownerId);
      }
      if (
        ownerId == null ||
        !isCheckboxItem(ownerId) ||
        !(
          draft.has(ownerId) ||
          // Its checkbox showed checked before the change.
          (parents &&
            isCheckedThroughDescendants(previousItems, ownerId, (id) => previousSelection.has(id)))
        )
      ) {
        continue;
      }
      const previousChildIds = new Set(getChildValues(previousItems, parentValue));
      for (const childValue of getChildValues(hierarchy, parentValue)) {
        if (previousChildIds.has(childValue)) {
          continue;
        }
        walkedIds.add(childValue);
        if (!draft.has(childValue) && isCheckable(hierarchy, childValue)) {
          draft.add(childValue);
        }
        selectDescendants(hierarchy, draft, childValue);
      }
    }
  }

  if (parents) {
    const parentValues = new Set([
      ...changedParentIds,
      ...collectAncestorIds(hierarchy, changedParentIds),
    ]);
    for (const parentValue of parentValues) {
      if (!isCheckboxItem(parentValue)) {
        parentValues.delete(parentValue);
      }
    }
    selectFullySelectedParents(hierarchy, draft, parentValues, walkedIds);
  }

  return added.size === 0 ? null : [...selection, ...added];
}

/** A descendant that can't be checked doesn't count, but its own descendants do. */
function isCheckedThroughDescendants(
  hierarchy: Pick<CheckboxHierarchy, 'itemMetaLookup' | 'itemOrderedChildValuesLookup'>,
  itemValue: TreeItemValue,
  isSelected: (itemValue: TreeItemValue) => boolean,
  fullySelectedIds?: ReadonlySet<TreeItemValue>,
): boolean {
  let hasCheckable = false;
  const allSelected = forEachDescendant(
    hierarchy.itemOrderedChildValuesLookup,
    itemValue,
    (descendantId) => {
      if (!isCheckable(hierarchy, descendantId)) {
        return true;
      }
      hasCheckable = true;
      return isSelected(descendantId);
    },
    // A checkable root already counts the checkable items of a full subtree. Under one that
    // can't be checked, the walk still looks for them.
    fullySelectedIds &&
      ((descendantId) =>
        !fullySelectedIds.has(descendantId) || !isCheckable(hierarchy, descendantId)),
  );
  return allSelected && hasCheckable;
}

/** `selection` must already select or deselect the item. */
function propagateCheck(
  hierarchy: CheckboxHierarchy,
  selection: TreeItemValue[],
  itemValue: TreeItemValue,
  checked: boolean,
): TreeItemValue[] {
  const { descendants, parents } = hierarchy.checkboxSelectionPropagation;
  const selectedSet = new Set(selection);
  let changed = false;

  if (checked) {
    const fullySelectedIds = new Set<TreeItemValue>();
    if (descendants) {
      changed = selectDescendants(hierarchy, selectedSet, itemValue);
      fullySelectedIds.add(itemValue);
    }
    if (parents) {
      changed =
        selectFullySelectedParents(
          hierarchy,
          selectedSet,
          collectAncestorIds(hierarchy, [itemValue]),
          fullySelectedIds,
        ) || changed;
    }
  } else {
    if (parents) {
      for (const ancestorId of collectAncestorIds(hierarchy, [itemValue])) {
        if (isCheckable(hierarchy, ancestorId) && selectedSet.delete(ancestorId)) {
          changed = true;
        }
      }
    }
    if (descendants) {
      forEachDescendant(hierarchy.itemOrderedChildValuesLookup, itemValue, (descendantId) => {
        if (isCheckable(hierarchy, descendantId) && selectedSet.delete(descendantId)) {
          changed = true;
        }
      });
    }
  }

  return changed ? Array.from(selectedSet) : selection;
}

interface SelectionDraft {
  has(itemValue: TreeItemValue): boolean;
  add(itemValue: TreeItemValue): void;
}

function selectDescendants(
  hierarchy: CheckboxHierarchy,
  selection: SelectionDraft,
  itemValue: TreeItemValue,
): boolean {
  let changed = false;
  // A non-checkable folder is skipped but still walked, so a checkable subtree under it is not.
  forEachDescendant(hierarchy.itemOrderedChildValuesLookup, itemValue, (descendantId) => {
    if (!selection.has(descendantId) && isCheckable(hierarchy, descendantId)) {
      selection.add(descendantId);
      changed = true;
    }
  });
  return changed;
}

/**
 * `fullySelectedIds` holds items whose whole subtree is selected or not checkable, and gets the
 * parents this selects: the selection only grows, so a full subtree stays full. Goes deepest first,
 * so a parent sees the ones selected below it.
 */
function selectFullySelectedParents(
  hierarchy: CheckboxHierarchy,
  selection: SelectionDraft,
  parentValues: Iterable<TreeItemValue>,
  fullySelectedIds: Set<TreeItemValue>,
): boolean {
  const isSelected = (itemValue: TreeItemValue) => selection.has(itemValue);
  let changed = false;
  // The ancestors of a checkable parent left unselected can't be fully selected.
  const blockedIds = new Set<TreeItemValue>();
  const byDepth = [...parentValues].sort(
    (a, b) => getItemLevel(hierarchy, b) - getItemLevel(hierarchy, a),
  );
  for (const parentValue of byDepth) {
    if (
      blockedIds.has(parentValue) ||
      selection.has(parentValue) ||
      !isCheckable(hierarchy, parentValue)
    ) {
      continue;
    }
    if (isCheckedThroughDescendants(hierarchy, parentValue, isSelected, fullySelectedIds)) {
      selection.add(parentValue);
      fullySelectedIds.add(parentValue);
      changed = true;
    } else {
      collectAncestorIds(hierarchy, [parentValue], blockedIds);
    }
  }
  return changed;
}
