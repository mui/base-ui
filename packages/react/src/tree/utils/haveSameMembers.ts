import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import type { TreeItemValue } from '../store/types';

/** Ignores the order, and expects each list to hold unique ids. */
export function haveSameMembers(
  a: readonly TreeItemValue[] | TreeItemValue | null | undefined,
  b: readonly TreeItemValue[] | TreeItemValue | null | undefined,
): boolean {
  if (a === b) {
    return true;
  }
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }
  if (areArraysEqual(a, b)) {
    return true;
  }
  const members = new Set(a);
  return b.every((itemValue) => members.has(itemValue));
}
