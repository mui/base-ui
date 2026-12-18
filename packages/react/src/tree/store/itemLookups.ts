import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { TreeItemMeta, TreeItemsState, TreeItemValue, TreeParentKeyed } from './types';
import { getItemKey, getParentKey } from '../utils/itemKey';
import { getChildrenIndexes } from '../utils/lookup';

/*
 * The reads of the item lookups. Each takes only the lookups it reads, so the selectors and
 * the state modules they build on, such as the checkbox hierarchy, share them.
 */

type MetaLookup = Pick<TreeItemsState, 'itemMetaLookup'>;

type ChildrenLookup = Pick<TreeItemsState, 'itemOrderedChildValuesLookup'>;

/** The lookups of a state, without the rest of it. */
export function getLookups<TItem>(state: TreeItemsState<TItem>): TreeItemsState<TItem> {
  const { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup } = state;
  return { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup };
}

export function getItemMeta(state: MetaLookup, itemValue: TreeItemValue): TreeItemMeta | undefined {
  return state.itemMetaLookup[getItemKey(itemValue)];
}

/** Whether the tree has an item with this value. */
export function hasItem(state: MetaLookup, itemValue: TreeItemValue): boolean {
  return getItemMeta(state, itemValue) != null;
}

/** The value of the parent of an item, or `null` for a top-level item or an unknown one. */
export function getParentValue(state: MetaLookup, itemValue: TreeItemValue): TreeItemValue | null {
  return getItemMeta(state, itemValue)?.parentValue ?? null;
}

export function getItemLevel(state: MetaLookup, itemValue: TreeItemValue): number {
  return getItemMeta(state, itemValue)?.level ?? 1;
}

/**
 * Whether the item *supports* selection at all, disabled or not.
 *
 * Distinct from `selectors.canItemBeSelected`, which also answers whether it can be selected
 * right now. WAI-ARIA requires every focusable item of a tree that supports selection to carry
 * `aria-selected`, including a disabled row (and every row while the whole tree is disabled) —
 * a selected row that goes disabled must keep announcing that it is selected.
 */
export function isItemSelectionSupported(state: MetaLookup, itemValue: TreeItemValue): boolean {
  return getItemMeta(state, itemValue)?.selectable ?? false;
}

/** The children of an item, or the top-level items for `null`. */
export function getChildValues(
  state: ChildrenLookup,
  parentValue: TreeItemValue | null,
): TreeItemValue[] {
  return state.itemOrderedChildValuesLookup[getParentKey(parentValue)] ?? EMPTY_ARRAY;
}

/** The index of an item among its siblings in a children lookup, or `-1`. */
export function getSiblingIndex(
  childrenLookup: TreeParentKeyed<readonly TreeItemValue[]>,
  meta: TreeItemMeta | undefined,
): number {
  if (meta == null) {
    return -1;
  }
  const siblings = childrenLookup[getParentKey(meta.parentValue)];
  return siblings == null ? -1 : (getChildrenIndexes(siblings)[getItemKey(meta.value)] ?? -1);
}

/** The index of an item among its siblings, or `-1` for an unknown one. */
export function getItemIndex(state: MetaLookup & ChildrenLookup, itemValue: TreeItemValue): number {
  return getSiblingIndex(state.itemOrderedChildValuesLookup, getItemMeta(state, itemValue));
}
