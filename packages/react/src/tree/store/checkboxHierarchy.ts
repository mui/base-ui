import { createSelectorMemoized } from '@base-ui/utils/store';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type {
  TreeCheckboxSelectionPropagation,
  TreeItemLookupKey,
  TreeItemMeta,
  TreeItemValue,
  TreeParentKeyed,
  TreeState,
} from './types';
import { createLookup } from '../utils/lookup';
import { getItemKey, getParentKey } from '../utils/itemKey';
import { forEachDescendant } from '../utils/forEachDescendant';
import { collectAncestorIds, getParentValue, isInSubtreeOf } from '../utils/pruneDescendantIds';

/*
 * The checkbox hierarchy: what the checkbox of an item shows, what checking an item selects,
 * and how the selection follows an items change, read from the hierarchy, the item meta, the
 * selection and `checkboxSelectionPropagation`.
 */

/** What the checkboxes read besides the selection. A `TreeState` is one. */
export type CheckboxHierarchy = Pick<
  TreeState,
  'itemOrderedChildValuesLookup' | 'itemMetaLookup' | 'checkboxSelectionPropagation'
>;

export type CheckboxSelectionStatus = 'checked' | 'indeterminate' | 'empty';

/** An items change the selection follows. */
export interface CheckboxItemsChange {
  /** The children of each item before the change. */
  previousChildren: TreeParentKeyed<readonly TreeItemValue[]>;
  /**
   * The items whose children the change added or removed. Only they and their ancestors are
   * reconciled: the app may have changed others itself.
   */
  changedParentKeys: ReadonlySet<TreeItemLookupKey>;
  /** The items the change removed, which a controlled selection can still hold. */
  removedValues?: ReadonlySet<TreeItemValue> | undefined;
}

/**
 * Whether a checkbox counts the item, and propagation checks or unchecks it: it supports
 * selection and isn't disabled, itself or through an ancestor. The tree-wide `disabled` state
 * only pauses interaction, so the checkboxes keep showing the selection, and
 * `setItemSelection()` and items changes still propagate in a disabled tree.
 */
function isMetaCheckable(meta: TreeItemMeta | undefined): boolean {
  return meta != null && meta.selectable && !meta.resolvedDisabled;
}

function isCheckable(hierarchy: CheckboxHierarchy, itemValue: TreeItemValue): boolean {
  return isMetaCheckable(hierarchy.itemMetaLookup[getItemKey(itemValue)]);
}

/**
 * Whether the selection holds an item that supports selection: what `aria-selected` announces,
 * and what checks the item's checkbox by itself.
 */
export function isItemSelected(
  hierarchy: Pick<TreeState, 'itemMetaLookup'>,
  selection: ReadonlySet<TreeItemValue>,
  itemValue: TreeItemValue,
): boolean {
  return (
    selection.has(itemValue) &&
    (hierarchy.itemMetaLookup[getItemKey(itemValue)]?.selectable ?? false)
  );
}

/** Whether checking an item spreads through the hierarchy. It never does with single selection. */
export function canPropagate({ descendants, parents }: TreeCheckboxSelectionPropagation): boolean {
  return Boolean(descendants || parents);
}

/**
 * The number of checkable descendants of each item. It only changes with the hierarchy or the
 * disabled state of items, so a disabled tree keeps it, and its checkboxes still show the
 * selection.
 */
const getCheckableDescendantCounts = createSelectorMemoized(
  (hierarchy: CheckboxHierarchy) => hierarchy.itemOrderedChildValuesLookup,
  (hierarchy: CheckboxHierarchy) => hierarchy.itemMetaLookup,
  (childrenLookup, metaLookup): TreeParentKeyed<number> => {
    const order: TreeItemValue[] = [];
    forEachDescendant(childrenLookup, null, (itemValue) => {
      order.push(itemValue);
    });
    // Backwards through the preorder, every subtree is totaled before its parent reads it.
    const counts: TreeParentKeyed<number> = createLookup();
    for (let index = order.length - 1; index >= 0; index -= 1) {
      const key = getItemKey(order[index]);
      const meta = metaLookup[key];
      if (meta != null) {
        const parentKey = getParentKey(meta.parentValue);
        counts[parentKey] =
          (counts[parentKey] ?? 0) + (counts[key] ?? 0) + (isMetaCheckable(meta) ? 1 : 0);
      }
    }
    return counts;
  },
);

/**
 * The number of selected checkable descendants of each item. The union of the paths from the
 * selected items to the root is aggregated, so shared paths are walked once.
 */
const getSelectedDescendantCounts = createSelectorMemoized(
  (hierarchy: CheckboxHierarchy) => hierarchy.itemMetaLookup,
  (metaLookup, selection: ReadonlySet<TreeItemValue>): TreeParentKeyed<number> => {
    const counts: TreeParentKeyed<number> = createLookup();
    const paths = new Map<
      TreeItemValue,
      { parentValue: TreeItemValue | null; selected: number; children: number; total: number }
    >();
    for (const itemValue of selection) {
      if (!isMetaCheckable(metaLookup[getItemKey(itemValue)])) {
        continue;
      }
      let id: TreeItemValue | null = itemValue;
      while (id != null && !paths.has(id)) {
        const parentValue: TreeItemValue | null = metaLookup[getItemKey(id)]?.parentValue ?? null;
        paths.set(id, { parentValue, selected: 0, children: 0, total: 0 });
        id = parentValue;
      }
      paths.get(itemValue)!.selected = 1;
    }
    for (const entry of paths.values()) {
      if (entry.parentValue != null) {
        paths.get(entry.parentValue)!.children += 1;
      }
    }
    const pending: TreeItemValue[] = [];
    for (const [id, entry] of paths) {
      if (entry.children === 0) {
        pending.push(id);
      }
    }
    while (pending.length > 0) {
      const id = pending.pop()!;
      const entry = paths.get(id)!;
      counts[getItemKey(id)] = entry.total;
      if (entry.parentValue != null) {
        const parent = paths.get(entry.parentValue)!;
        parent.total += entry.total + entry.selected;
        parent.children -= 1;
        if (parent.children === 0) {
          pending.push(entry.parentValue);
        }
      }
    }
    return counts;
  },
);

/**
 * What the checkbox of an item shows. A selected item is checked. Otherwise, its checkable
 * descendants decide: with `parents` propagation, it's checked while they're all selected, and
 * indeterminate while some are. Without it, it's indeterminate while any is.
 *
 * Every rendered checkbox reads it, so the descendant counts it reads are built once per
 * hierarchy and selection.
 */
export function getCheckboxStatus(
  hierarchy: CheckboxHierarchy,
  selection: ReadonlySet<TreeItemValue>,
  itemValue: TreeItemValue,
): CheckboxSelectionStatus {
  if (isItemSelected(hierarchy, selection, itemValue)) {
    return 'checked';
  }

  const key = getItemKey(itemValue);
  const total = getCheckableDescendantCounts(hierarchy)[key] ?? 0;
  if (total === 0) {
    return 'empty';
  }

  const selected = getSelectedDescendantCounts(hierarchy, selection)[key] ?? 0;
  const hasSelectedDescendant = selected > 0;
  const hasUnselectedDescendant = selected < total;

  if (hierarchy.checkboxSelectionPropagation.parents) {
    if (hasSelectedDescendant && hasUnselectedDescendant) {
      return 'indeterminate';
    }
    return hasSelectedDescendant ? 'checked' : 'empty';
  }

  return hasSelectedDescendant ? 'indeterminate' : 'empty';
}

/**
 * The selection after checking or unchecking an item, or toggling its checkbox when `checked` is
 * `undefined`: a toggle unchecks an item whose checkbox shows checked, which its descendants can
 * make it. The change spreads through the hierarchy following `checkboxSelectionPropagation`, and
 * the rest of the selection stays as it is, in its order.
 */
export function setItemChecked(
  hierarchy: CheckboxHierarchy,
  selection: readonly TreeItemValue[],
  itemValue: TreeItemValue,
  checked: boolean | undefined,
): TreeItemValue[] {
  const selectedSet = new Set(selection);
  const check = checked ?? getCheckboxStatus(hierarchy, selectedSet, itemValue) !== 'checked';
  let next: TreeItemValue[];
  if (!check) {
    next = selection.filter((id) => id !== itemValue);
  } else if (isItemSelected(hierarchy, selectedSet, itemValue)) {
    // A selected item that isn't fully checked still propagates to its subtree now.
    next = selection.slice();
  } else {
    next = [...selection, itemValue];
  }
  return canPropagate(hierarchy.checkboxSelectionPropagation)
    ? propagateCheck(hierarchy, next, itemValue, check)
    : next;
}

/**
 * Applies checkbox propagation again around the parents whose children an items change added or
 * removed, and returns the selection with the items that follow, or `null` when none do. Only the
 * new children follow a checked parent, as the user may have unchecked the others, and a parent
 * whose remaining children are all checked gets checked. The rest of the selection may come from
 * presses that don't propagate, so it stays as is. Only checkbox items propagate: a press on
 * another item selects it only.
 */
export function reconcileCheckboxSelection(
  hierarchy: CheckboxHierarchy,
  selection: readonly TreeItemValue[],
  change: CheckboxItemsChange,
  isCheckboxItem: (itemValue: TreeItemValue) => boolean,
): TreeItemValue[] | null {
  const { previousChildren, changedParentKeys, removedValues } = change;
  // A controlled parent may not have applied the removal yet.
  const selectedIds = removedValues?.size
    ? selection.filter((id) => !removedValues.has(id))
    : selection;
  const propagation = hierarchy.checkboxSelectionPropagation;
  // Propagation only ever adds items next to existing ones.
  if (!canPropagate(propagation) || selectedIds.length === 0) {
    return null;
  }
  const selectedSet = new Set(selectedIds);

  // A removed parent has no meta anymore.
  const changedParentIds: TreeItemValue[] = [];
  for (const key of changedParentKeys) {
    const meta = hierarchy.itemMetaLookup[key];
    if (meta != null) {
      changedParentIds.push(meta.value);
    }
  }
  if (changedParentIds.length === 0) {
    return null;
  }

  const { descendants, parents } = propagation;
  const added = new Set<TreeItemValue>();
  const draft: SelectionDraft = {
    has: (itemValue) => selectedSet.has(itemValue) || added.has(itemValue),
    add: (itemValue) => added.add(itemValue),
  };
  // The new children now selected with their whole subtree.
  const walkedIds = new Set<TreeItemValue>();
  if (descendants) {
    // Shallowest first, so a walk covers the changed parents below it.
    changedParentIds.sort((a, b) => getLevel(hierarchy, a) - getLevel(hierarchy, b));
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
          (parents &&
            wasCheckedThroughDescendants(hierarchy, previousChildren, ownerId, selectedSet))
        )
      ) {
        continue;
      }
      const previousChildIds = new Set(previousChildren[getParentKey(parentValue)]);
      for (const childValue of getChildren(hierarchy, parentValue)) {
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
    // A changed parent can become fully selected, and so can its ancestors.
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

  return added.size === 0 ? null : [...selectedIds, ...added];
}

/**
 * Whether an item showed as checked through its descendants before the items changed: the ones
 * that stay and can be checked are all selected, and one is.
 */
function wasCheckedThroughDescendants(
  hierarchy: CheckboxHierarchy,
  previousChildren: TreeParentKeyed<readonly TreeItemValue[]>,
  itemValue: TreeItemValue,
  selectedSet: ReadonlySet<TreeItemValue>,
): boolean {
  let hasSelected = false;
  const allSelected = forEachDescendant(previousChildren, itemValue, (descendantId) => {
    // Like the checkbox status, ignore the descendants that can't be checked, even selected.
    if (!isCheckable(hierarchy, descendantId)) {
      return true;
    }
    if (selectedSet.has(descendantId)) {
      hasSelected = true;
    }
    return selectedSet.has(descendantId);
  });
  return allSelected && hasSelected;
}

/**
 * Spreads the check or uncheck of an item through the hierarchy of `selection`, which already
 * selects or deselects the item.
 */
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
    // Items selected with their whole subtree, which the parent check skips.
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
      // Unchecking an item unchecks its checkable ancestors.
      for (const ancestorId of collectAncestorIds(hierarchy, [itemValue])) {
        if (isCheckable(hierarchy, ancestorId) && selectedSet.delete(ancestorId)) {
          changed = true;
        }
      }
    }
    if (descendants) {
      // Selected items that can't be checked, such as disabled ones, stay selected.
      forEachDescendant(hierarchy.itemOrderedChildValuesLookup, itemValue, (descendantId) => {
        if (isCheckable(hierarchy, descendantId) && selectedSet.delete(descendantId)) {
          changed = true;
        }
      });
    }
  }

  return changed ? Array.from(selectedSet) : selection;
}

/** The selection a propagation adds to. */
interface SelectionDraft {
  has(itemValue: TreeItemValue): boolean;
  add(itemValue: TreeItemValue): void;
}

/** Selects every checkable descendant of `itemValue`. Returns whether it selected any. */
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
 * Selects each of `parentValues` whose subtree is otherwise fully selected, deepest first, so a
 * parent sees the ones below it that this selected. Items that can't be checked don't count, but
 * a parent still needs a selected descendant. `fullySelectedIds` lists items known to be selected
 * with their whole subtree. Returns whether it selected any.
 */
function selectFullySelectedParents(
  hierarchy: CheckboxHierarchy,
  selection: SelectionDraft,
  parentValues: Iterable<TreeItemValue>,
  fullySelectedIds: Set<TreeItemValue>,
): boolean {
  const childrenLookup = hierarchy.itemOrderedChildValuesLookup;
  // A non-checkable item is exempt itself, but its descendants still count, so a checkable
  // subtree under a non-checkable folder isn't treated as complete.
  const isSelectedOrExempt = (itemValue: TreeItemValue) =>
    fullySelectedIds.has(itemValue) ||
    selection.has(itemValue) ||
    !isCheckable(hierarchy, itemValue);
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
  // The ancestors of a checkable parent left unselected can't be fully selected.
  const blockedIds = new Set<TreeItemValue>();
  const byDepth = [...parentValues].sort((a, b) => getLevel(hierarchy, b) - getLevel(hierarchy, a));
  for (const parentValue of byDepth) {
    if (
      blockedIds.has(parentValue) ||
      selection.has(parentValue) ||
      !isCheckable(hierarchy, parentValue)
    ) {
      continue;
    }
    const children = getChildren(hierarchy, parentValue);
    if (
      children.length > 0 &&
      children.every(isFullySelected) &&
      hasSelectedDescendant(parentValue)
    ) {
      selection.add(parentValue);
      changed = true;
    } else {
      for (
        let id = getParentValue(hierarchy, parentValue);
        id != null && !blockedIds.has(id);
        id = getParentValue(hierarchy, id)
      ) {
        blockedIds.add(id);
      }
    }
  }
  return changed;
}

function getLevel(hierarchy: CheckboxHierarchy, itemValue: TreeItemValue): number {
  return hierarchy.itemMetaLookup[getItemKey(itemValue)]?.level ?? 1;
}

function getChildren(
  hierarchy: CheckboxHierarchy,
  itemValue: TreeItemValue,
): readonly TreeItemValue[] {
  return hierarchy.itemOrderedChildValuesLookup[getParentKey(itemValue)] ?? EMPTY_ARRAY;
}
