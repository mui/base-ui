import type { TreeItemValue } from '../store/types';

import { itemValue as ITEM_VALUE_ATTRIBUTE } from '../item/TreeItemDataAttributes';

export const ITEM_KEY_ATTRIBUTE = 'data-base-ui-tree-item-key';

export const ITEM_SELECTOR = `[${ITEM_VALUE_ATTRIBUTE}]`;

const NUMBER_PREFIX = 'number:';
const STRING_PREFIX = 'string:';

/** React keys and DOM lookups coerce numbers to strings, so the prefix tells `1` from `'1'`. */
export function getItemKey(itemValue: TreeItemValue): string {
  return `${typeof itemValue === 'number' ? NUMBER_PREFIX : STRING_PREFIX}${itemValue}`;
}

export function getItemValue(itemKey: string): TreeItemValue {
  return itemKey.startsWith(NUMBER_PREFIX)
    ? Number(itemKey.slice(NUMBER_PREFIX.length))
    : itemKey.slice(STRING_PREFIX.length);
}
