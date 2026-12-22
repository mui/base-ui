import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import type { TreeItemMeta, TreeItemsState, TreeItemValue } from './types';
import { getChildrenIndexes } from '../utils/lookup';

type MetaLookup = Pick<TreeItemsState, 'itemMetaLookup'>;

type ChildrenLookup = Pick<TreeItemsState, 'itemOrderedChildValuesLookup'>;

export function getLookups<TItem>(state: TreeItemsState<TItem>): TreeItemsState<TItem> {
  const { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup } = state;
  return { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup };
}

export function getItemMeta(state: MetaLookup, itemValue: TreeItemValue): TreeItemMeta | undefined {
  return state.itemMetaLookup.get(itemValue);
}

export function hasItem(state: MetaLookup, itemValue: TreeItemValue): boolean {
  return getItemMeta(state, itemValue) != null;
}

export function getParentValue(state: MetaLookup, itemValue: TreeItemValue): TreeItemValue | null {
  return getItemMeta(state, itemValue)?.parentValue ?? null;
}

export function getItemLevel(state: MetaLookup, itemValue: TreeItemValue): number {
  return getItemMeta(state, itemValue)?.level ?? 1;
}

/**
 * Whether the item supports selection, disabled or not, unlike `selectors.canItemBeSelected`.
 * WAI-ARIA requires every focusable item of a tree that supports selection to carry
 * `aria-selected`, even a disabled one.
 */
export function isItemSelectionSupported(state: MetaLookup, itemValue: TreeItemValue): boolean {
  return getItemMeta(state, itemValue)?.selectable ?? false;
}

export function getChildValues(
  state: ChildrenLookup,
  parentValue: TreeItemValue | null,
): TreeItemValue[] {
  return state.itemOrderedChildValuesLookup.get(parentValue) ?? EMPTY_ARRAY;
}

export function getSiblingIndex(
  childrenLookup: ReadonlyMap<TreeItemValue | null, readonly TreeItemValue[]>,
  meta: TreeItemMeta | undefined,
): number {
  if (meta == null) {
    return -1;
  }
  const siblings = childrenLookup.get(meta.parentValue);
  return siblings == null ? -1 : (getChildrenIndexes(siblings).get(meta.value) ?? -1);
}

export function getItemIndex(state: MetaLookup & ChildrenLookup, itemValue: TreeItemValue): number {
  return getSiblingIndex(state.itemOrderedChildValuesLookup, getItemMeta(state, itemValue));
}
