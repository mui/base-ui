import { error } from '@base-ui/utils/error';
import type { TreeItemValue } from '../store/types';

/**
 * A group of top-level items: the key they share, and the items in order.
 */
export interface TreeItemGroup<TItem, GroupKey = string | number> {
  /** What the function passed to `groupBy()` returned for the group's items. */
  readonly key: GroupKey;
  /** The top-level items of the group, in order. */
  readonly items: readonly TItem[];
}

export const TREE_ITEM_COLLECTION = Symbol('TreeItemCollection');

/**
 * A collection created by `Tree.createItems()`. Pass it to the root's `items` prop.
 *
 * `TValue` is the type `getValue` returns, which is what an item's `value` is.
 */
export declare class TreeItemCollection<
  in out TItem,
  out TValue extends TreeItemValue = TreeItemValue,
> {
  protected constructor();
  /**
   * Returns the item with a value, or `undefined` when there's none. The item can be at any level.
   */
  get(value: TValue): TItem | undefined;
  /**
   * Returns the index of the item with a value, or `-1` when there's none. Each item is counted
   * before its descendants, including the items hidden by filtering or a collapsed ancestor. The
   * group headings of a grouped collection aren't counted.
   */
  indexOf(value: TValue): number;
  /**
   * Returns a collection of the same items with the top-level ones by group. The function returns
   * the key of the group a top-level item belongs to, such as the group's ID. Items with the same
   * key are in the same group, and each item keeps its descendants. The key is a string or a number,
   * which React accepts as the `key` of the group's element. React treats `1` and `'1'` as the same
   * key, so if your group keys mix both types, add the type to the element's key.
   *
   * Groups are in the order their first items appear, and the items of a group are moved next to
   * each other, so the order of the items can differ from this collection's.
   */
  groupBy<GroupKey extends string | number>(
    getGroupKey: (item: TItem) => GroupKey,
  ): TreeGroupedItemCollection<TItem, TValue, GroupKey>;
}

/**
 * A collection whose top-level items are grouped, created by the `groupBy()` method of a
 * collection. Pass it to the root's `items` prop.
 *
 * Its items are in the order of the groups, which is the order `indexOf()` counts them in.
 */
export declare class TreeGroupedItemCollection<
  in out TItem,
  out TValue extends TreeItemValue,
  out GroupKey,
> extends TreeItemCollection<TItem, TValue> {
  /**
   * The groups in order, each with its key and its top-level items. Render a `<Tree.Group>` for
   * each one.
   */
  readonly groups: readonly TreeItemGroup<TItem, GroupKey>[];
}

/**
 * The package doesn't export it, but the built types of other modules reference it, so
 * `stripInternal` must keep it.
 */
export interface InternalTreeItemCollection<TItem = any> {
  readonly [TREE_ITEM_COLLECTION]: true;
  readonly data: readonly TItem[] | undefined;
  readonly groups?: readonly TreeItemGroup<TItem>[] | undefined;
  readonly itemToValue: (item: TItem) => TreeItemValue;
  readonly itemToStringLabel: (item: TItem) => string;
  readonly itemToChildren: (item: TItem) => readonly TItem[] | undefined;
  readonly isItemDisabled: (item: TItem) => boolean;
  readonly isItemSelectionDisabled: (item: TItem) => boolean;
  readonly setItemChildren: ((item: TItem, children: readonly TItem[]) => TItem) | undefined;
}

/** Lookups built with these members go stale when one changes. */
export const ITEM_READER_KEYS = [
  'itemToValue',
  'itemToStringLabel',
  'itemToChildren',
  'isItemDisabled',
  'isItemSelectionDisabled',
] as const;

export type TreeItemReaders<TItem> = Pick<
  InternalTreeItemCollection<TItem>,
  (typeof ITEM_READER_KEYS)[number]
>;

export function reportDuplicateItemValue(value: TreeItemValue) {
  error(
    `Two items have the same value: "${value}". ` +
      'Each item must have a unique value. The duplicate item will be ignored.',
  );
}

const STANDARD_ACCESSORS = {
  itemToValue: (item: any): TreeItemValue => item.value,
  itemToStringLabel: (item: any): string => item.label,
  itemToChildren: (item: any): readonly any[] | undefined => item.children,
  isItemDisabled: (item: any): boolean => !!item.disabled,
  isItemSelectionDisabled: () => false,
  setItemChildren: (item: any, children: readonly any[]): any => ({ ...item, children }),
};

export function createStandardTreeItemCollection<TItem>(
  data: readonly TItem[] | undefined,
): InternalTreeItemCollection<TItem> {
  return {
    [TREE_ITEM_COLLECTION]: true,
    data,
    ...STANDARD_ACCESSORS,
  };
}

export function normalizeTreeItemCollection<TItem>(
  value: readonly TItem[] | TreeItemCollection<TItem> | undefined,
): InternalTreeItemCollection<TItem> {
  if (Array.isArray(value) || value === undefined) {
    return createStandardTreeItemCollection(value);
  }

  if ((value as Partial<InternalTreeItemCollection> | null)?.[TREE_ITEM_COLLECTION] !== true) {
    throw new Error(
      'Base UI: the `items` or `defaultItems` prop received an object that is not a valid item collection, ' +
        'so its items and accessors cannot be read. Pass a standard item array or the result of ' +
        '`createItems()`. ' +
        'See https://base-ui.com/react/components/tree#createitems',
    );
  }

  return value as unknown as InternalTreeItemCollection<TItem>;
}
