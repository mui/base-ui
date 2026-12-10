import type { TreeItemValue } from '../store/types';
import { getItemIdKey } from './itemIdKey';

/** Counts a part rendered for an item. Returns the cleanup that uncounts it. */
export function countItem(counts: Map<string, number>, itemValue: TreeItemValue): () => void {
  const key = getItemIdKey(itemValue);
  counts.set(key, (counts.get(key) ?? 0) + 1);
  return () => {
    const remaining = counts.get(key)! - 1;
    if (remaining === 0) {
      counts.delete(key);
    } else {
      counts.set(key, remaining);
    }
  };
}
