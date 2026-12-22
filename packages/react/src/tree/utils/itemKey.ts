import type { TreeItemValue } from '../store/types';

import { itemValue as ITEM_VALUE_ATTRIBUTE } from '../item/TreeItemDataAttributes';

/** The private attribute holding a row's `getItemKey`, for event delegation. */
export const ITEM_KEY_ATTRIBUTE = 'data-base-ui-tree-item-key';

/** Selects the rendered rows of a tree. */
export const ITEM_SELECTOR = `[${ITEM_VALUE_ATTRIBUTE}]`;

const NUMBER_PREFIX = 'number:';
const STRING_PREFIX = 'string:';

/**
 * Encodes consumer item IDs for React keys and private DOM lookups, which both coerce numeric
 * keys to strings, so a type prefix is required to keep `1` distinct from `'1'`.
 */
export function getItemKey(itemValue: TreeItemValue): string {
  return `${typeof itemValue === 'number' ? NUMBER_PREFIX : STRING_PREFIX}${itemValue}`;
}

/** Decodes a key of `getItemKey`. */
export function getItemValue(itemKey: string): TreeItemValue {
  return itemKey.startsWith(NUMBER_PREFIX)
    ? Number(itemKey.slice(NUMBER_PREFIX.length))
    : itemKey.slice(STRING_PREFIX.length);
}
