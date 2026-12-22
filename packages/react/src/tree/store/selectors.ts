import { createSelectorMemoized } from '@base-ui/utils/store';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type {
  TreeItemValue,
  TreeState,
  TreeRowEntry,
  TreeItemMeta,
  TreeItemKeyed,
  TreeView,
} from './types';

import { buildChildrenIndexes } from '../utils/lookup';
import { getVisibleDescendants } from '../utils/forEachDescendant';
import { getCheckboxStatus, isItemSelected } from './checkboxHierarchy';
import type { CheckboxSelectionStatus } from './checkboxHierarchy';
import {
  getChildValues,
  getItemIndex,
  getItemLevel,
  getItemMeta,
  getParentValue,
  getSiblingIndex,
  hasItem,
  isItemSelectionSupported,
} from './itemLookups';

export const EMPTY_SET: ReadonlySet<never> = new Set<never>();

/**
 * Reads a value once per state object. States are immutable, so it can't go stale. Every row
 * reads these on every store notification, and this skips the checks `createSelectorMemoized`
 * runs on each read.
 */
function readOncePerState<Value>(read: (state: TreeState) => Value): (state: TreeState) => Value {
  const values = new WeakMap<TreeState, { value: Value }>();
  return (state) => {
    let entry = values.get(state);
    if (entry === undefined) {
      entry = { value: read(state) };
      values.set(state, entry);
    }
    return entry.value;
  };
}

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
  state.itemOrderedChildValuesLookup;

const isItemDisabledSelector = (state: TreeState, itemValue: TreeItemValue): boolean => {
  if (state.disabled) {
    return true;
  }
  const meta = itemMetaLookupSelector(state).get(itemValue);
  return meta?.resolvedDisabled ?? false;
};

const expandedItemsSetSelector = createSelectorMemoized(
  (state: TreeState) => state.expandedValue,
  (expandedValue): Set<TreeItemValue> => new Set(expandedValue),
);

const canonicalViewSelector = createSelectorMemoized(
  itemOrderedChildrenIdsLookupSelector,
  expandedItemsSetSelector,
  (childrenLookup, expandedSet): TreeView => ({
    childrenLookup,
    expandedSet,
    transformed: false,
  }),
);

/** The hierarchy as presented: the canonical lookups passed through the installed view transform. */
const viewSelector = readOncePerState((state): TreeView => {
  const view = canonicalViewSelector(state);
  return state.viewTransform === undefined ? view : state.viewTransform(state, view);
});

export const effectiveExpandedItemsSetSelector = (state: TreeState): ReadonlySet<TreeItemValue> =>
  viewSelector(state).expandedSet;

export const projectedChildrenLookupSelector = (state: TreeState) =>
  viewSelector(state).childrenLookup;

const projectedItemOrderedChildValuesSelector = (
  state: TreeState,
  itemValue: TreeItemValue | null,
): TreeItemValue[] => projectedChildrenLookupSelector(state).get(itemValue) ?? EMPTY_ARRAY;

const projectedItemIndexSelector = (state: TreeState, itemValue: TreeItemValue): number =>
  getSiblingIndex(
    projectedChildrenLookupSelector(state),
    itemMetaLookupSelector(state).get(itemValue),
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

/**
 * Omit items that no longer support selection. Keep disabled items and IDs
 * that are missing, for example when the app filters the items itself.
 */
export function getSelectedValues(state: TreeState, model = state.selectedValue): TreeItemValue[] {
  return normalizeSelectedItems(model).filter((id) => getItemMeta(state, id)?.selectable !== false);
}

const selectedItemsSetSelector = readOncePerState(
  createSelectorMemoized(
    (state: TreeState) => state.selectedValue,
    (raw): ReadonlySet<TreeItemValue> => new Set(normalizeSelectedItems(raw)),
  ),
);

const canItemBeSelectedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  isItemSelectionSupported(state, itemValue) && !isItemDisabledSelector(state, itemValue);

const isItemSelectedSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  isItemSelected(state, selectedItemsSetSelector(state), itemValue);

const checkboxSelectionStatusSelector = (
  state: TreeState,
  itemValue: TreeItemValue,
): CheckboxSelectionStatus => getCheckboxStatus(state, selectedItemsSetSelector(state), itemValue);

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
  isMetaFocusable(itemMetaLookupSelector(state).get(itemValue), state.itemFocusableWhenDisabled);

/** Whether `parentValue` and every ancestor above it are in `expandedSet`. */
export function areAncestorsExpanded(
  metaLookup: TreeItemKeyed<TreeItemMeta>,
  parentValue: TreeItemValue | null,
  expandedSet: ReadonlySet<TreeItemValue>,
): boolean {
  for (let id = parentValue; id != null; id = metaLookup.get(id)?.parentValue ?? null) {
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
    areAncestorsExpanded(metaLookup, meta.parentValue, view.expandedSet)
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
  const meta = metaLookup.get(itemValue);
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
  (flatList, modelLookup): any[] => flatList.map((itemValue) => modelLookup.get(itemValue)),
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
    const index = indexLookup.get(itemValue);
    if (
      index !== undefined &&
      index < firstIndex &&
      isItemSelectionSupported(state, itemValue) &&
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
    for (const itemValue of state.activeLinkCounts.keys()) {
      const meta = metaLookup.get(itemValue);
      if (isMetaFocusTarget(view, metaLookup, meta, state.itemFocusableWhenDisabled)) {
        return meta.value;
      }
    }
    return (
      (view.childrenLookup.get(null) ?? EMPTY_ARRAY).find((itemValue) =>
        isMetaFocusable(metaLookup.get(itemValue), state.itemFocusableWhenDisabled),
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
      isMetaFocusTarget(view, metaLookup, metaLookup.get(itemValue), focusableWhenDisabled)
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
const tabbableItemValueSelector = readOncePerState((state): TreeItemValue | null =>
  state.disabled
    ? null
    : (focusedTabbableItemIdSelector(state) ??
      returningTabbableItemIdSelector(state) ??
      defaultFocusableItemIdSelector(state)),
);

const isItemDefaultFocusableSelector = (state: TreeState, itemValue: TreeItemValue): boolean =>
  tabbableItemValueSelector(state) === itemValue;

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
  (state: TreeState) => projectedItemOrderedChildValuesSelector(state, null),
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
  const meta = itemMetaLookupSelector(state).get(itemValue);
  if (meta == null) {
    return 0;
  }
  const sets = meta.parentValue === null ? rootItemSetsSelector(state) : undefined;
  return sets === undefined
    ? projectedItemOrderedChildValuesSelector(state, meta.parentValue).length
    : (sets.sizes.get(sets.groupIndexes.get(itemValue)) ?? 0);
};

const itemPositionInSetSelector = (state: TreeState, itemValue: TreeItemValue): number => {
  const meta = itemMetaLookupSelector(state).get(itemValue);
  const sets = meta?.parentValue === null ? rootItemSetsSelector(state) : undefined;
  const index =
    sets === undefined
      ? getSiblingIndex(projectedChildrenLookupSelector(state), meta)
      : (sets.indexes.get(itemValue) ?? -1);
  return Math.max(index, 0) + 1;
};

const rendersVisibleItemsSelector = (state: TreeState): boolean => state.visibleItemsHookCount > 0;

/**
 * An object that changes with anything a row reads, except which rows are focused, selected or
 * hold the tab stop. While it stays the same, a row only has to check these three. The view
 * changes with the matches of the filter.
 */
const rowSourceSelector = readOncePerState(
  createSelectorMemoized(
    itemMetaLookupSelector,
    viewSelector,
    itemAccessorsSelector,
    (state: TreeState) => state.disabled,
    rendersVisibleItemsSelector,
    () => ({}),
  ),
);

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

const rowsWithGroupTransitionsSelector = createSelectorMemoized(
  flatListSelector,
  (state: TreeState) => state.groupTransitions,
  (state: TreeState) => viewSelector(state).transformed,
  itemMetaLookupSelector,
  (flatList, groups, viewTransformed, itemMetaLookup): TreeRowEntry[] => {
    if (groups.size === 0) {
      return flatList;
    }

    // Rows are in tree order. A group owns the rows below its level, including
    // any nested transition that starts after the outer one settled.
    const rows: TreeRowEntry[] = [];
    const levels = [rows];
    for (const itemValue of flatList) {
      const level = itemMetaLookup.get(itemValue)!.level;
      const siblings = levels[level - 1];
      const group = groups.get(itemValue);
      if (group == null || (viewTransformed && group.type !== 'retained')) {
        siblings.push(itemValue);
        levels[level] = siblings;
      } else {
        // Only a collapsing group's children have already left the visible list.
        const children = group.type === 'collapsing' ? group.childValues : [];
        siblings.push({ parentValue: itemValue, animation: group.type, children });
        levels[level] = children;
      }
    }
    return rows;
  },
);

// All collections in a tree share this pass. A top-level item starts a run of
// rows in its group, including any descendants in a transition wrapper.
const groupRowsSelector = createSelectorMemoized(
  rowsWithGroupTransitionsSelector,
  itemGroupIndexesSelector,
  (rows, groupIndexes) => {
    const groups: TreeRowEntry[][] = [];
    if (groupIndexes === undefined) {
      return groups;
    }

    let current: TreeRowEntry[] | undefined;
    for (const row of rows) {
      const value = typeof row === 'object' ? row.parentValue : row;
      const groupIndex = groupIndexes.get(value);
      if (groupIndex !== undefined) {
        groups[groupIndex] ??= [];
        current = groups[groupIndex];
      }
      current?.push(row);
    }
    return groups;
  },
);

const ancestorValuesSelector = (
  state: TreeState,
  itemValue: TreeItemValue,
): readonly TreeItemValue[] => {
  let current = getParentValue(state, itemValue);
  if (current == null) {
    return EMPTY_ARRAY;
  }
  const result: TreeItemValue[] = [];
  while (current != null) {
    result.push(current);
    current = getParentValue(state, current);
  }
  return result.reverse();
};

export const selectors = {
  itemsConfiguration: itemsConfigurationSelector,
  itemMetaLookup: itemMetaLookupSelector,
  itemMeta: (state: TreeState, itemValue: TreeItemValue | null): TreeItemMeta | null =>
    itemValue == null ? null : (getItemMeta(state, itemValue) ?? null),
  hasItem,
  itemModel: (state: TreeState, itemValue: TreeItemValue) =>
    itemModelLookupSelector(state).get(itemValue),
  itemOrderedChildValues: getChildValues,
  /** The children the view shows, without the ones the filter hides. */
  projectedItemOrderedChildValues: projectedItemOrderedChildValuesSelector,
  itemIndex: getItemIndex,
  itemParentValue: getParentValue,
  itemLevel: getItemLevel,
  isItemDisabled: isItemDisabledSelector,
  canItemBeFocused: canItemBeFocusedSelector,
  isItemExpanded: isItemExpandedSelector,
  isItemModelExpanded: (state: TreeState, itemValue: TreeItemValue): boolean =>
    expandedItemsSetSelector(state).has(itemValue),
  isItemVisible: isItemVisibleSelector,
  isItemFocusTarget: isItemFocusTargetSelector,
  isItemExpandable: (state: TreeState, itemValue: TreeItemValue): boolean =>
    itemMetaLookupSelector(state).get(itemValue)?.expandable ?? false,
  flatList: flatListSelector,
  /** The sibling after an item in the projected view, or `undefined` for the last one. */
  projectedNextSiblingValue: (
    state: TreeState,
    itemValue: TreeItemValue,
  ): TreeItemValue | undefined => {
    const index = projectedItemIndexSelector(state, itemValue);
    return index === -1
      ? undefined
      : projectedItemOrderedChildValuesSelector(state, selectors.itemParentValue(state, itemValue))[
          index + 1
        ];
  },
  flatListIndex: (state: TreeState, itemValue: TreeItemValue): number =>
    flatListIndexLookupSelector(state).get(itemValue) ?? -1,
  collectionRows: (
    state: TreeState,
    items: readonly unknown[] | undefined,
  ): readonly TreeRowEntry[] =>
    items === undefined
      ? rowsWithGroupTransitionsSelector(state)
      : (groupRowsSelector(state)[getGroupIndex(state, items)] ?? EMPTY_ARRAY),
  visibleItemModels: visibleItemModelsSelector,
  /**
   * Whether a component renders the items in view itself with `useVisibleItems`, such as a
   * virtualized list, so a row in view may not be rendered.
   */
  rendersVisibleItems: rendersVisibleItemsSelector,
  rowSource: rowSourceSelector,
  isViewTransformed: (state: TreeState): boolean => viewSelector(state).transformed,
  /** Whether the filter hides the item, as opposed to a collapsed ancestor. */
  isItemFilteredOut: (state: TreeState, itemValue: TreeItemValue): boolean =>
    viewSelector(state).transformed && projectedItemIndexSelector(state, itemValue) === -1,
  selectedValueSet: selectedItemsSetSelector,
  firstSelectedRow,
  isItemSelected: isItemSelectedSelector,
  canItemBeSelected: canItemBeSelectedSelector,
  isItemSelectionSupported,
  checkboxSelectionStatus: checkboxSelectionStatusSelector,
  focusedItemValue: (state: TreeState): TreeItemValue | null => state.focusedItemValue,
  isItemFocused: isItemFocusedSelector,
  tabbableItemValue: tabbableItemValueSelector,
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
    itemMetaLookupSelector(state).get(itemValue)?.label ?? '',
  expandedValueSet: expandedItemsSetSelector,
  ancestorValues: ancestorValuesSelector,
  isItemsControlled: isItemsControlledSelector,
};
