import { createStandardTreeItemCollection } from '../items/itemCollection';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import type { TreeItemValue } from './types';

/**
 * An item of the store tests: a standard item that `locked` keeps from supporting selection.
 * @internal
 */
export interface TestItem {
  value: TreeItemValue;
  label?: string | undefined;
  children?: TestItem[] | undefined;
  disabled?: boolean | undefined;
  /** Whether the item doesn't support selection. */
  locked?: boolean | undefined;
}

/**
 * The collection of the store tests: the standard one, where a `locked` item doesn't support
 * selection.
 * @internal
 */
export const TEST_COLLECTION: InternalTreeItemCollection<TestItem> = {
  ...createStandardTreeItemCollection<TestItem>(undefined),
  isItemSelectionDisabled: (item) => item.locked ?? false,
};
