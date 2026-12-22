import type { TreeItemValue, TreeState } from '../store/types';

import { selectors } from '../store/selectors';

export function sortIdsByTreeOrder(
  ids: readonly TreeItemValue[],
  state: TreeState,
): TreeItemValue[] {
  const pathById = new Map<TreeItemValue, number[]>();
  for (const id of ids) {
    pathById.set(id, getPreorderPath(id, state));
  }
  return [...ids].sort((a, b) => comparePaths(pathById.get(a)!, pathById.get(b)!));
}

/**
 * Sibling indices from the root down. Comparing two of these paths lexicographically gives the
 * preorder, whether or not the ancestors are expanded.
 */
function getPreorderPath(id: TreeItemValue, state: TreeState): number[] {
  const path: number[] = [];
  let currentId: TreeItemValue | null = id;
  while (currentId != null) {
    path.push(selectors.itemIndex(state, currentId));
    currentId = selectors.itemParentValue(state, currentId);
  }
  return path.reverse();
}

function comparePaths(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    if (a[i] !== b[i]) {
      return a[i] - b[i];
    }
  }
  return a.length - b.length;
}
