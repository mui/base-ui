import type { TreeItemValue } from '../store/types';

/** Counts a part rendered for an item. Returns the cleanup that uncounts it. */
export function countItem(
  counts: Map<TreeItemValue, number>,
  itemValue: TreeItemValue,
): () => void {
  counts.set(itemValue, (counts.get(itemValue) ?? 0) + 1);
  return () => {
    const remaining = counts.get(itemValue)! - 1;
    if (remaining === 0) {
      counts.delete(itemValue);
    } else {
      counts.set(itemValue, remaining);
    }
  };
}
