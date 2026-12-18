import { error } from '@base-ui/utils/error';
import type { TreeItemValue } from '../store/types';

export type TreeGroupKey = string | number | bigint | boolean;

/** A group of top-level items created by `groupBy()`. */
export interface TreeItemGroup<TItem, GroupKey extends TreeGroupKey = TreeGroupKey> {
  /** The key returned by the function passed to `groupBy()`. */
  readonly key: GroupKey;
  /** A stable React key that distinguishes keys such as `1` and `'1'`. */
  readonly reactKey: string;
  /** The group's top-level items, in order. */
  readonly items: readonly TItem[];
}

export const TREE_ITEM_COLLECTION = Symbol('TreeItemCollection');

/**
 * A collection created by `Tree.createItems()`, for the `items` prop of `<Tree.Root>`.
 * Reads every item in tree order, including collapsed and filtered items.
 * Use `Tree.useVisibleItems()` for the rows shown by the tree.
 */
export declare class TreeItemCollection<
  in out TItem,
  out TValue extends TreeItemValue = TreeItemValue,
> implements Iterable<TItem> {
  protected constructor();
  /** Returns the value that identifies an item. */
  readonly getValue: (item: TItem) => TValue;
  /** Returns the label used for the accessible name, typeahead and filtering. */
  readonly getLabel: (item: TItem) => string;
  /** Returns the immediate children of an item. */
  readonly getChildren: (item: TItem) => readonly TItem[] | undefined;
  /** The number of items, including descendants. */
  readonly length: number;
  /** Returns the item at a zero-based index. Throws a `RangeError` for an invalid index. */
  at(index: number): TItem;
  /** Returns the item with this value, or `undefined` if there is none. */
  get(value: TValue): TItem | undefined;
  /** Returns the index of the item with this value, or `-1` if there is none. */
  indexOf(value: TValue): number;
  /** Visits each item followed by its descendants. */
  [Symbol.iterator](): IterableIterator<TItem>;
  /**
   * Returns a new collection with top-level items grouped by key.
   * Groups appear in the order of their first items. Each item keeps its descendants.
   */
  groupBy<GroupKey extends TreeGroupKey>(
    getGroupKey: (item: TItem) => GroupKey,
  ): TreeGroupedItemCollection<TItem, TValue, GroupKey>;
}

/** A collection returned by `groupBy()`. Its items follow the order of the groups. */
export declare class TreeGroupedItemCollection<
  in out TItem,
  out TValue extends TreeItemValue,
  out GroupKey extends TreeGroupKey,
> extends TreeItemCollection<TItem, TValue> {
  /** The groups in order. Render a `<Tree.Group>` for each one. */
  readonly groups: readonly TreeItemGroup<TItem, GroupKey>[];
}

/**
 * The members behind a `TreeItemCollection`. The package doesn't export it, but the built
 * types of other modules reference it, so `stripInternal` must keep it.
 */
export interface InternalTreeItemCollection<TItem = any> {
  readonly [TREE_ITEM_COLLECTION]: true;
  /** The top-level items, without their groups. */
  readonly data: readonly TItem[] | undefined;
  /** The groups returned by `groupBy()`, if any. */
  readonly groups?: readonly TreeItemGroup<TItem>[] | undefined;
  readonly itemToValue: (item: TItem) => TreeItemValue;
  readonly itemToStringLabel: (item: TItem) => string;
  readonly itemToChildren: (item: TItem) => readonly TItem[] | undefined;
  readonly isItemDisabled: (item: TItem) => boolean;
  readonly isItemSelectionDisabled: (item: TItem) => boolean;
  readonly setItemChildren: ((item: TItem, children: readonly TItem[]) => TItem) | undefined;
}

/** The members that read an item. Lookups built with them go stale when one changes. */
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
