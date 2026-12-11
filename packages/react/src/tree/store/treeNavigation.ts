import type { TreeItemValue, TreeState } from './types';

import { selectors } from './selectors';

/**
 * The first focusable row of the visible list from `start`, stepping by `step`.
 * An item that can't take focus has descendants that can't either, so the rows
 * of its subtree are skipped at once.
 */
function findFocusableRow(state: TreeState, start: number, step: 1 | -1): TreeItemValue | null {
  const flatList = selectors.flatList(state);
  let index = start;
  while (index >= 0 && index < flatList.length) {
    const itemValue = flatList[index];
    if (selectors.canItemBeFocused(state, itemValue)) {
      return itemValue;
    }
    if (step === 1) {
      index = Math.max(getIndexAfterSubtree(state, itemValue), index + 1);
    } else {
      const outermostIndex = selectors.flatListIndex(
        state,
        getOutermostUnfocusable(state, itemValue),
      );
      index = (outermostIndex === -1 ? index : Math.min(outermostIndex, index)) - 1;
    }
  }
  return null;
}

/** The index of the row after the visible subtree of `itemValue`. */
function getIndexAfterSubtree(state: TreeState, itemValue: TreeItemValue): number {
  // The rows of a subtree are contiguous, followed by the next sibling of its
  // root or of the closest ancestor that has one.
  for (
    let id: TreeItemValue | null = itemValue;
    id != null;
    id = selectors.itemParentValue(state, id)
  ) {
    const nextSiblingId = selectors.projectedNextSiblingValue(state, id);
    if (nextSiblingId !== undefined) {
      return selectors.flatListIndex(state, nextSiblingId);
    }
  }
  return selectors.flatList(state).length;
}

/** The outermost of `itemValue` and its ancestors that can't take focus. */
function getOutermostUnfocusable(state: TreeState, itemValue: TreeItemValue): TreeItemValue {
  let outermost = itemValue;
  for (
    let id = selectors.itemParentValue(state, itemValue);
    id != null && !selectors.canItemBeFocused(state, id);
    id = selectors.itemParentValue(state, id)
  ) {
    outermost = id;
  }
  return outermost;
}

export function getNextNavigableItem(
  state: TreeState,
  itemValue: TreeItemValue,
): TreeItemValue | null {
  const index = selectors.flatListIndex(state, itemValue);
  return index === -1 ? null : findFocusableRow(state, index + 1, 1);
}

export function getPreviousNavigableItem(
  state: TreeState,
  itemValue: TreeItemValue,
): TreeItemValue | null {
  const index = selectors.flatListIndex(state, itemValue);
  return index === -1 ? null : findFocusableRow(state, index - 1, -1);
}

export function getFirstNavigableItem(state: TreeState): TreeItemValue | null {
  return findFocusableRow(state, 0, 1);
}

export function getLastNavigableItem(state: TreeState): TreeItemValue | null {
  return findFocusableRow(state, selectors.flatList(state).length - 1, -1);
}

/** The first focusable child of an expanded item. */
export function getFirstNavigableChild(
  state: TreeState,
  itemValue: TreeItemValue,
): TreeItemValue | null {
  const next = getNextNavigableItem(state, itemValue);
  return next != null && selectors.itemParentValue(state, next) === itemValue ? next : null;
}
