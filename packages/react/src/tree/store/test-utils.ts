import { createStandardTreeItemCollection } from '../items/itemCollection';
import type { InternalTreeItemCollection } from '../items/itemCollection';
import type { TreeItemValue } from './types';

/** @internal */
export interface TestItem {
  value: TreeItemValue;
  label?: string | undefined;
  children?: TestItem[] | undefined;
  disabled?: boolean | undefined;
  locked?: boolean | undefined;
}

/** @internal */
export const TEST_COLLECTION: InternalTreeItemCollection<TestItem> = {
  ...createStandardTreeItemCollection<TestItem>(undefined),
  isItemSelectionDisabled: (item) => item.locked ?? false,
};
