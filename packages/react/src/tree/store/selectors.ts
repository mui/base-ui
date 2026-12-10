import { createSelectorMemoized } from '@base-ui/utils/store';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type {
  TreeAnimatingGroup,
  TreeItemValue,
  TreeState,
  FlatListEntry,
  TreeItemMeta,
  TreeItemKeyed,
  TreeParentKeyed,
  TreeView,
} from './types';

import { TREE_VIEW_ROOT_PARENT_ID } from './types';
import { buildChildrenIndexes, createLookup, getChildrenIndexes } from '../utils/lookup';
import { getItemIdKey, getParentKey } from '../utils/itemIdKey';
import { forEachDescendant, getVisibleDescendants } from '../utils/forEachDescendant';

export const EMPTY_SET: ReadonlySet<never> = new Set<never>();

/** The normalized collection is the single source of item accessors. */
const itemAccessorsSelector = (state: TreeState) => state.itemCollection;
/** Controlled `items` always publish a prop (an unloaded collection yields an empty array). */
const isItemsControlledSelector = (state: TreeState): boolean => state.itemsProp !== undefined;
const itemsConfigurationSelector = createSelectorMemoized(
  (state: TreeState) => state.itemsProp,
  itemAccessorsSelector,
  (itemsProp, itemCollection) => ({ itemsProp, itemCollection }),
);

/**
 * All lookup selectors read directly from state.
 * Lookups are initialized by buildItemsState() and updated incrementally by mutations.
 */
export const itemMetaLookupSelector = (state: TreeState) => state.itemMetaLookup;

const itemModelLookupSelector = (state: TreeState) => state.itemModelLookup;

const itemOrderedChildrenIdsLookupSelector = (state: TreeState) =>
  state.itemOrderedChildrenIdsLookup;

const itemOrderedChildrenIdsSelector = (
  state: TreeState,
  itemValue: TreeItemValue | null,
): TreeItemValue[] =>
  itemOrderedChildrenIdsLookupSelector(state)[getParentKey(itemValue)] ?? EMPTY_ARRAY;

const isItemDisabledSelector = (state: TreeState, itemValue: TreeItemValue): boolean => {
  if (state.disabled) {
    return true;
  }
  const meta = itemMetaLookupSelector(state)[getItemIdKey(itemValue)];
  return meta?.resolvedDisabled ?? false;
};

const expandedItemsSetSelector = createSelectorMemoized(
  (state: TreeState) => state.expandedValue,
  (expandedValue): Set<TreeItemValue> => new Set(expandedValue),
);

const canonicalViewSelector = createSelectorMemoized(
  itemOrderedChildrenIdsLookupSelector,
  expandedItemsSetSelector,
  (childrenLookup, expandedValue): TreeView => ({
    childrenLookup,
    expandedValue,
    transformed: false,
  }),
);

// Row-level selectors read the view several times per row on every store
// notification. Caching it per state object skips re-running each transform's
// memoization checks after the first read; states are immutable, so the cache
// cannot go stale.
const viewCache = new WeakMap<TreeState, TreeView>();

/** The hierarchy as presented: the canonical lookups passed through the installed view transform. */
function viewSelector(state: TreeState): TreeView {
  const { viewTransform } = state;
  if (viewTransform === undefined) {
    return canonicalViewSelector(state);
  }
  let view = viewCache.get(state);
  if (view === undefined) {
    view = viewTransform(state, canonicalViewSelector(state));
    viewCache.set(state, view);
  }
  return view;
}

export const effectiveExpandedItemsSetSelector = (state: TreeState): ReadonlySet<TreeItemValue> =>
  viewSelector(state).expandedValue;

export const projectedChildrenLookupSelector = (state: TreeState) =>
  viewSelector(state).childrenLookup;

const projectedItemOrderedChildrenIdsSelector = (
  state: TreeState,
  itemValue: TreeItemValue | null,
): TreeItemValue[] =>
  projectedChildrenLookupSelector(state)[getParentKey(itemValue)] ?? EMPTY_ARRAY;

/** The index of an item among its siblings in a children lookup, or `-1`. */
function getSiblingIndex(
  childrenLookup: TreeParentKeyed<readonly TreeItemValue[]>,
  meta: TreeItemMeta | undefined,
): number {
  if (meta == null) {
    return -1;
  }
  const siblings = childrenLookup[getParentKey(meta.parentValue)];
  return siblings == null ? -1 : (getChildrenIndexes(siblings)[getItemIdKey(meta.value)] ?? -1);
}

const projectedItemIndexSelector = (state: TreeState, itemValue: TreeItemValue): number =>
  getSiblingIndex(
    projectedChildrenLookupSelector(state),
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)],
  );

const isItemExpandedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  effectiveExpandedItemsSetSelector(state).has(itemValue);

/** Converts a raw selectedValue value to a plain array. */
export function normalizeSelectedItems(
  raw: TreeItemValue | null | readonly TreeItemValue[],
): TreeItemValue[] {
  if (Array.isArray(raw)) {
    return raw as TreeItemValue[];
  }
  if (raw != null) {
    return [raw as TreeItemValue];
  }
  return [];
}

const selectedItemsSetSelector = createSelectorMemoized(
  (state: TreeState) => state.selectedValue,
  (raw): ReadonlySet<TreeItemValue> => new Set(normalizeSelectedItems(raw)),
);

/**
 * Whether the item *supports* selection at all, disabled or not.
 *
 * Distinct from {@link canItemBeSelectedSelector}, which also answers whether it
 * can be selected right now. WAI-ARIA requires every focusable item of a tree
 * that supports selection to carry `aria-selected`, including a disabled row (and
 * every row while the whole tree is disabled) — a selected row that goes disabled
 * must keep announcing that it is selected.
 */
const isItemSelectionSupportedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  itemMetaLookupSelector(state)[getItemIdKey(itemValue)]?.selectable ?? false;

const canItemBeSelectedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  isItemSelectionSupportedSelector(state, itemValue) && !isItemDisabledSelector(state, itemValue);

/**
 * Whether a checkbox counts the item: it supports selection and is not disabled
 * on its own or through an ancestor. The tree-wide `disabled` state only pauses
 * interaction, so the checkboxes keep showing the selection.
 */
function isMetaCheckable(meta: TreeItemMeta | undefined): boolean {
  return meta != null && meta.selectable && !meta.resolvedDisabled;
}

const isItemSelectedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  selectedItemsSetSelector(state).has(itemValue) &&
  isItemSelectionSupportedSelector(state, itemValue);

export type CheckboxSelectionStatus = 'checked' | 'indeterminate' | 'empty';

/**
 * Selectable descendant totals only change with tree structure or disabled state.
 * A disabled tree keeps them, so its checkboxes still show the selection.
 */
const selectableDescendantCountsSelector = createSelectorMemoized(
  itemOrderedChildrenIdsLookupSelector,
  itemMetaLookupSelector,
  (childrenLookup, metaLookup): TreeParentKeyed<number> => {
    const order: TreeItemValue[] = [];
    forEachDescendant(childrenLookup, null, (itemValue) => {
      order.push(itemValue);
    });
    // Backwards through the preorder, every subtree is totaled before its parent reads it.
    const descendantCounts: TreeParentKeyed<number> = createLookup();
    for (let index = order.length - 1; index >= 0; index -= 1) {
      const key = getItemIdKey(order[index]);
      const meta = metaLookup[key];
      if (meta != null) {
        const parentKey = getParentKey(meta.parentValue);
        descendantCounts[parentKey] =
          (descendantCounts[parentKey] ?? 0) +
          (descendantCounts[key] ?? 0) +
          (isMetaCheckable(meta) ? 1 : 0);
      }
    }
    return descendantCounts;
  },
);

/** Aggregate the union of selected ancestor paths so shared paths are walked once. */
const selectedDescendantCountsSelector = createSelectorMemoized(
  selectedItemsSetSelector,
  itemMetaLookupSelector,
  (selectedSet, metaLookup): TreeParentKeyed<number> => {
    const counts: TreeParentKeyed<number> = createLookup();
    const paths = new Map<
      TreeItemValue,
      { parentValue: TreeItemValue | null; selected: number; children: number; total: number }
    >();
    for (const itemValue of selectedSet) {
      if (!isMetaCheckable(metaLookup[getItemIdKey(itemValue)])) {
        continue;
      }
      let id: TreeItemValue | null = itemValue;
      while (id != null && !paths.has(id)) {
        const parentValue: TreeItemValue | null = metaLookup[getItemIdKey(id)]?.parentValue ?? null;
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
      counts[getItemIdKey(id)] = entry.total;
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

const checkboxSelectionStatusSelector = (
  state: TreeState,
  itemValue: TreeItemValue,
): CheckboxSelectionStatus => {
  if (isItemSelectedSelector(state, itemValue)) {
    return 'checked';
  }

  const total = selectableDescendantCountsSelector(state)[getItemIdKey(itemValue)] ?? 0;
  if (total === 0) {
    return 'empty';
  }

  const selected = selectedDescendantCountsSelector(state)[getItemIdKey(itemValue)] ?? 0;

  const hasSelectedDescendant = selected > 0;
  const hasUnSelectedDescendant = selected < total;

  if (state.checkboxSelectionPropagation.parents) {
    if (hasSelectedDescendant && hasUnSelectedDescendant) {
      return 'indeterminate';
    }
    if (hasSelectedDescendant) {
      return 'checked';
    }
    return 'empty';
  }

  if (hasSelectedDescendant) {
    return 'indeterminate';
  }

  return 'empty';
};

const isItemFocusedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  state.focusedItemValue === itemValue;

/**
 * Whether an item can take focus while the tree is enabled. `focusableWhenDisabled`
 * only applies to disabled items.
 */
function isMetaFocusable(
  meta: TreeItemMeta | undefined,
  focusableWhenDisabled: boolean,
): meta is TreeItemMeta {
  return meta != null && (focusableWhenDisabled || !meta.resolvedDisabled);
}

/**
 * Whether an item can take focus. Nothing in a disabled tree can, as in a disabled
 * RadioGroup or ToggleGroup.
 */
const canItemBeFocusedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  !state.disabled &&
  isMetaFocusable(
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)],
    state.itemFocusableWhenDisabled,
  );

/** Whether `parentValue` and every ancestor above it are in `expandedSet`. */
export function areAncestorsExpanded(
  metaLookup: TreeItemKeyed<TreeItemMeta>,
  parentValue: TreeItemValue | null,
  expandedSet: ReadonlySet<TreeItemValue>,
): boolean {
  for (let id = parentValue; id != null; id = metaLookup[getItemIdKey(id)]?.parentValue ?? null) {
    if (!expandedSet.has(id)) {
      return false;
    }
  }
  return true;
}

/**
 * Whether an item belongs to a view: kept by it, and with every ancestor
 * expanded. A transform keeps every ancestor of an item it keeps, so the item's
 * own sibling index tells.
 */
function isMetaInView(
  view: TreeView,
  metaLookup: TreeItemKeyed<TreeItemMeta>,
  meta: TreeItemMeta,
): boolean {
  return (
    (!view.transformed || getSiblingIndex(view.childrenLookup, meta) !== -1) &&
    areAncestorsExpanded(metaLookup, meta.parentValue, view.expandedValue)
  );
}

/** Whether focus can move to an item while the tree is enabled: it is in the view and focusable. */
function isMetaFocusTarget(
  view: TreeView,
  metaLookup: TreeItemKeyed<TreeItemMeta>,
  meta: TreeItemMeta | undefined,
  focusableWhenDisabled: boolean,
): meta is TreeItemMeta {
  return isMetaFocusable(meta, focusableWhenDisabled) && isMetaInView(view, metaLookup, meta);
}

/** Whether an item belongs to the current projected, effectively expanded view. */
const isItemVisibleSelector = (state: TreeState, itemValue: TreeItemValue): boolean => {
  const metaLookup = itemMetaLookupSelector(state);
  const meta = metaLookup[getItemIdKey(itemValue)];
  return meta != null && isMetaInView(viewSelector(state), metaLookup, meta);
};

/** Whether focus can move to the item: it is visible and focusable. */
const isItemFocusTargetSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  isItemVisibleSelector(state, itemValue) && canItemBeFocusedSelector(state, itemValue);

export const flatListSelector = createSelectorMemoized(
  projectedChildrenLookupSelector,
  effectiveExpandedItemsSetSelector,
  (childrenLookup, expandedSet): TreeItemValue[] =>
    getVisibleDescendants(childrenLookup, null, expandedSet),
);

const flatListIndexLookupSelector = createSelectorMemoized(flatListSelector, buildChildrenIndexes);

/** The models of the items in view, in order. */
const visibleItemModelsSelector = createSelectorMemoized(
  flatListSelector,
  itemModelLookupSelector,
  (flatList, modelLookup): any[] =>
    flatList.map((itemValue) => modelLookup[getItemIdKey(itemValue)]),
);

/**
 * The selected row that comes first in the view, whatever the order of the selection.
 * With `isEligible`, the first one it accepts.
 */
function firstSelectedRow(
  state: TreeState,
  isEligible?: (itemValue: TreeItemValue) => boolean,
): TreeItemValue | null {
  const selectedValue = normalizeSelectedItems(state.selectedValue);
  // Spares building the row index when nothing is selected.
  if (selectedValue.length === 0) {
    return null;
  }
  const indexLookup = flatListIndexLookupSelector(state);
  let first: TreeItemValue | null = null;
  let firstIndex = Infinity;
  for (const itemValue of selectedValue) {
    const index = indexLookup[getItemIdKey(itemValue)];
    if (
      index !== undefined &&
      index < firstIndex &&
      (isEligible == null || isEligible(itemValue))
    ) {
      first = itemValue;
      firstIndex = index;
    }
  }
  return first;
}

/**
 * The default tab stop: the first selected row, then the row linking to the current page,
 * as in the APG navigation tree view, then the first row. Every row reads it, so it is
 * computed once per state.
 */
const defaultFocusableItemIdSelector = createSelectorMemoized(
  (state: TreeState): TreeItemValue | null => {
    const selectedRow = firstSelectedRow(state, (itemValue) =>
      canItemBeFocusedSelector(state, itemValue),
    );
    if (selectedRow != null) {
      return selectedRow;
    }
    const view = viewSelector(state);
    const metaLookup = itemMetaLookupSelector(state);
    for (const itemKey of Object.keys(state.activeLinkCounts)) {
      const meta = metaLookup[itemKey];
      if (isMetaFocusTarget(view, metaLookup, meta, state.itemFocusableWhenDisabled)) {
        return meta.value;
      }
    }
    return (
      (view.childrenLookup[TREE_VIEW_ROOT_PARENT_ID] ?? EMPTY_ARRAY).find((itemValue) =>
        isMetaFocusable(metaLookup[getItemIdKey(itemValue)], state.itemFocusableWhenDisabled),
      ) ?? null
    );
  },
);

/** Selects the item `getItemId` returns while it can take focus, or `null`. */
function createFocusTargetIdSelector(getItemId: (state: TreeState) => TreeItemValue | null) {
  return createSelectorMemoized(
    getItemId,
    itemMetaLookupSelector,
    viewSelector,
    (state: TreeState) => state.itemFocusableWhenDisabled,
    (itemValue, metaLookup, view, focusableWhenDisabled): TreeItemValue | null =>
      itemValue != null &&
      isMetaFocusTarget(
        view,
        metaLookup,
        metaLookup[getItemIdKey(itemValue)],
        focusableWhenDisabled,
      )
        ? itemValue
        : null,
  );
}

const focusedTabbableItemIdSelector = createFocusTargetIdSelector(
  (state) => state.focusedItemValue,
);

/**
 * In a tree grid, the row focus left the tree from, where it comes back, as the APG grid
 * pattern asks. A tree view sends it to the default instead, as the APG tree view pattern
 * asks.
 */
const returningTabbableItemIdSelector = createFocusTargetIdSelector((state) =>
  state.focusReturnsToLastItem ? state.lastFocusedItemValue : null,
);

/**
 * The item that carries the roving `tabIndex={0}`: the focused one while it is still
 * focusable, else, in a tree grid, the one focus left, else the default. Nothing in a
 * disabled tree can take focus, so it has no tab stop.
 */
const tabbableItemIdSelector = (state: TreeState): TreeItemValue | null =>
  state.disabled
    ? null
    : (focusedTabbableItemIdSelector(state) ??
      returningTabbableItemIdSelector(state) ??
      defaultFocusableItemIdSelector(state));

const isItemDefaultFocusableSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  tabbableItemIdSelector(state) === itemValue;

/** With grouped data, the index of the group of each top-level item. */
const itemGroupIndexesSelector = createSelectorMemoized(
  itemAccessorsSelector,
  ({ groups, itemToValue }): ReadonlyMap<TreeItemValue, number> | undefined => {
    if (groups === undefined) {
      return undefined;
    }
    const groupIndexes = new Map<TreeItemValue, number>();
    groups.forEach((group, groupIndex) => {
      for (const item of group.items) {
        groupIndexes.set(itemToValue(item), groupIndex);
      }
    });
    return groupIndexes;
  },
);

/**
 * With grouped data, the index of each top-level item the view shows among the ones of its
 * group, and how many each group shows.
 */
const rootItemSetsSelector = createSelectorMemoized(
  (state: TreeState) => projectedItemOrderedChildrenIdsSelector(state, null),
  itemGroupIndexesSelector,
  (rootIds, groupIndexes) => {
    if (groupIndexes === undefined) {
      return undefined;
    }
    const indexes = new Map<TreeItemValue, number>();
    const sizes = new Map<number | undefined, number>();
    for (const itemValue of rootIds) {
      const group = groupIndexes.get(itemValue);
      const index = sizes.get(group) ?? 0;
      indexes.set(itemValue, index);
      sizes.set(group, index + 1);
    }
    return { groupIndexes, indexes, sizes };
  },
);

const itemSiblingsCountSelector = (state: TreeState, itemValue: TreeItemValue): number => {
  const meta = itemMetaLookupSelector(state)[getItemIdKey(itemValue)];
  if (meta == null) {
    return 0;
  }
  const sets = meta.parentValue === null ? rootItemSetsSelector(state) : undefined;
  return sets === undefined
    ? projectedItemOrderedChildrenIdsSelector(state, meta.parentValue).length
    : (sets.sizes.get(sets.groupIndexes.get(itemValue)) ?? 0);
};

const itemPositionInSetSelector = (state: TreeState, itemValue: TreeItemValue): number => {
  const meta = itemMetaLookupSelector(state)[getItemIdKey(itemValue)];
  const sets = meta?.parentValue === null ? rootItemSetsSelector(state) : undefined;
  const index =
    sets === undefined
      ? getSiblingIndex(projectedChildrenLookupSelector(state), meta)
      : (sets.indexes.get(itemValue) ?? -1);
  return Math.max(index, 0) + 1;
};

/** With grouped data, the index of each group by its `items` array. */
const groupIndexByItemsSelector = createSelectorMemoized(
  itemAccessorsSelector,
  ({ groups }): ReadonlyMap<readonly unknown[], number> | undefined =>
    groups === undefined ? undefined : new Map(groups.map((group, index) => [group.items, index])),
);

/**
 * The index of the group whose items a `Tree.Group` receives, or `-1`. A copy of the items
 * finds the group of its first item.
 */
function getGroupIndex(state: TreeState, items: readonly unknown[] | undefined): number {
  const { groups, itemToValue } = itemAccessorsSelector(state);
  if (groups === undefined || items === undefined) {
    return -1;
  }
  const index = groupIndexByItemsSelector(state)!.get(items);
  if (index !== undefined) {
    return index;
  }
  return items.length === 0
    ? -1
    : (itemGroupIndexesSelector(state)?.get(itemToValue(items[0])) ?? -1);
}

const flatListWithGroupTransitionsSelector = createSelectorMemoized(
  flatListSelector,
  (state: TreeState) => state.animatingGroups,
  (state: TreeState) => viewSelector(state).transformed,
  (flatList, animatingGroups, viewTransformed): TreeItemValue[] | FlatListEntry[] => {
    if (viewTransformed) {
      return flatList;
    }
    const animatingGroupValues = Object.values(animatingGroups);
    if (animatingGroupValues.length === 0) {
      return flatList;
    }

    const groupOfChild = new Map<TreeItemValue, TreeAnimatingGroup>();
    for (const group of animatingGroupValues) {
      for (const childValue of group.childValues) {
        groupOfChild.set(childValue, group);
      }
    }

    const result: FlatListEntry[] = [];
    const insertedGroups = new Set<TreeItemValue>();

    for (const itemValue of flatList) {
      // If this item is inside an expanding animation group, skip it
      // (it will be rendered inside the group-transition wrapper)
      const group = groupOfChild.get(itemValue);
      if (group != null) {
        if (!insertedGroups.has(group.parentValue)) {
          insertedGroups.add(group.parentValue);
          result.push({
            type: 'group-transition',
            parentValue: group.parentValue,
            childValues: group.childValues,
            animation: group.type,
          });
        }
        continue;
      }

      result.push({ type: 'item', itemValue });

      // After a parent item, inject any collapsing group
      // (its children are no longer in flatList since expandedValue was already updated)
      const collapsingGroup = animatingGroups[getItemIdKey(itemValue)];
      if (collapsingGroup?.type === 'collapsing' && !insertedGroups.has(itemValue)) {
        insertedGroups.add(itemValue);
        result.push({
          type: 'group-transition',
          parentValue: itemValue,
          childValues: collapsingGroup.childValues,
          animation: 'collapsing',
        });
      }
    }

    return result;
  },
);

const ancestorIdsSelector = (
  state: TreeState,
  itemValue: TreeItemValue,
): readonly TreeItemValue[] => {
  const metaLookup = itemMetaLookupSelector(state);
  let current = metaLookup[getItemIdKey(itemValue)]?.parentValue ?? null;
  if (current == null) {
    return EMPTY_ARRAY;
  }
  const result: TreeItemValue[] = [];
  while (current != null) {
    result.push(current);
    current = metaLookup[getItemIdKey(current)]?.parentValue ?? null;
  }
  return result.reverse();
};

export const selectors = {
  itemsConfiguration: itemsConfigurationSelector,
  itemMetaLookup: itemMetaLookupSelector,
  itemMeta: (state: TreeState, itemValue: TreeItemValue | null): TreeItemMeta | null =>
    itemValue == null ? null : (itemMetaLookupSelector(state)[getItemIdKey(itemValue)] ?? null),
  /** Whether the tree has an item with this id. */
  hasItem: (state: TreeState, itemValue: TreeItemValue): boolean =>
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)] != null,
  itemModel: (state: TreeState, itemValue: TreeItemValue) =>
    itemModelLookupSelector(state)[getItemIdKey(itemValue)],
  itemOrderedChildrenIds: itemOrderedChildrenIdsSelector,
  /** The children the view shows, without the ones the filter hides. */
  projectedItemOrderedChildrenIds: projectedItemOrderedChildrenIdsSelector,
  itemIndex: (state: TreeState, itemValue: TreeItemValue): number =>
    getSiblingIndex(
      itemOrderedChildrenIdsLookupSelector(state),
      itemMetaLookupSelector(state)[getItemIdKey(itemValue)],
    ),
  itemParentId: (state: TreeState, itemValue: TreeItemValue): TreeItemValue | null =>
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)]?.parentValue ?? null,
  itemLevel: (state: TreeState, itemValue: TreeItemValue): number =>
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)]?.level ?? 1,
  isItemDisabled: isItemDisabledSelector,
  canItemBeFocused: canItemBeFocusedSelector,
  isItemExpanded: isItemExpandedSelector,
  isItemModelExpanded: (state: TreeState, itemValue: TreeItemValue): boolean =>
    expandedItemsSetSelector(state).has(itemValue),
  isItemVisible: isItemVisibleSelector,
  isItemFocusTarget: isItemFocusTargetSelector,
  isItemExpandable: (state: TreeState, itemValue: TreeItemValue): boolean =>
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)]?.expandable ?? false,
  flatList: flatListSelector,
  /** The sibling after an item in the projected view, or `undefined` for the last one. */
  projectedNextSiblingId: (
    state: TreeState,
    itemValue: TreeItemValue,
  ): TreeItemValue | undefined => {
    const index = projectedItemIndexSelector(state, itemValue);
    return index === -1
      ? undefined
      : projectedItemOrderedChildrenIdsSelector(state, selectors.itemParentId(state, itemValue))[
          index + 1
        ];
  },
  flatListIndex: (state: TreeState, itemValue: TreeItemValue): number =>
    flatListIndexLookupSelector(state)[getItemIdKey(itemValue)] ?? -1,
  flatListWithGroupTransitions: flatListWithGroupTransitionsSelector,
  visibleItemModels: visibleItemModelsSelector,
  /**
   * Whether a component renders the items in view itself with `useVisibleItems`, such as a
   * virtualized list, so a row in view may not be rendered.
   */
  rendersVisibleItems: (state: TreeState): boolean => state.visibleItemsHookCount > 0,
  isViewTransformed: (state: TreeState): boolean => viewSelector(state).transformed,
  /** Whether the filter hides the item, as opposed to a collapsed ancestor. */
  isItemFilteredOut: (state: TreeState, itemValue: TreeItemValue): boolean =>
    viewSelector(state).transformed && projectedItemIndexSelector(state, itemValue) === -1,
  selectedItemsSet: selectedItemsSetSelector,
  firstSelectedRow,
  isItemSelected: isItemSelectedSelector,
  canItemBeSelected: canItemBeSelectedSelector,
  isItemSelectionSupported: isItemSelectionSupportedSelector,
  checkboxSelectionStatus: checkboxSelectionStatusSelector,
  checkboxSelectionPropagation: (state: TreeState) => state.checkboxSelectionPropagation,
  focusedItemValue: (state: TreeState): TreeItemValue | null => state.focusedItemValue,
  isItemFocused: isItemFocusedSelector,
  tabbableItemId: tabbableItemIdSelector,
  isItemDefaultFocusable: isItemDefaultFocusableSelector,
  maxCellCount: (state: TreeState): number => state.maxCellCount,
  itemSiblingsCount: itemSiblingsCountSelector,
  itemPositionInSet: itemPositionInSetSelector,
  /** Whether the filter hides every item of the group whose items a `Tree.Group` receives. */
  isGroupHidden: (state: TreeState, items: readonly unknown[] | undefined): boolean => {
    const groupIndex = getGroupIndex(state, items);
    return (
      groupIndex !== -1 &&
      state.itemCollection.groups![groupIndex].items.length > 0 &&
      !rootItemSetsSelector(state)!.sizes.has(groupIndex)
    );
  },
  /** Whether the tree has items, and they aren't grouped. */
  hasUngroupedItems: (state: TreeState): boolean =>
    state.itemCollection.groups === undefined && state.items.length > 0,
  itemLabel: (state: TreeState, itemValue: TreeItemValue): string =>
    itemMetaLookupSelector(state)[getItemIdKey(itemValue)]?.label ?? '',
  expandedItemsSet: expandedItemsSetSelector,
  ancestorIds: ancestorIdsSelector,
  isItemsControlled: isItemsControlledSelector,
};
