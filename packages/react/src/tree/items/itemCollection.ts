import type { TreeItemValue } from '../store/types';

/**
 * A group of items in the data passed to `Tree.createItems()`.
 * It can carry any other fields, such as a label to render.
 */
export interface TreeItemGroup<TItem> {
  /**
   * The top-level items of the group.
   */
  items: readonly TItem[];
}

const TREE_ITEM_COLLECTION = Symbol('TreeItemCollection');

/**
 * A collection created by `Tree.createItems()`, for the `items` prop of `<Tree.Root>`.
 * `<Tree.Root>` infers the item type of its props, event handlers, and actions from it.
 * It has no public members.
 */
export declare class TreeItemCollection<in out TItem> {
  private constructor();
  private readonly __treeItemCollectionBrand: (item: TItem) => TItem;
}

/**
 * The members behind a `TreeItemCollection`. The package doesn't export it, but the built
 * types of other modules reference it, so `stripInternal` must keep it.
 */
export interface InternalTreeItemCollection<TItem = any> {
  readonly [TREE_ITEM_COLLECTION]: true;
  /** The top-level items, without their groups. */
  readonly data: readonly TItem[] | undefined;
  /** The groups the top-level items were passed in, or `undefined` when they weren't grouped. */
  readonly groups: readonly TreeItemGroup<TItem>[] | undefined;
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

export function createInternalTreeItemCollection<TItem>(
  // Read on first access: telling items from groups can call an accessor, which a collection
  // only does once a root component consumes it.
  resolveData: () => Pick<InternalTreeItemCollection<TItem>, 'data' | 'groups'>,
  accessors: Omit<
    InternalTreeItemCollection<TItem>,
    typeof TREE_ITEM_COLLECTION | 'data' | 'groups'
  >,
): TreeItemCollection<TItem> {
  let resolved: Pick<InternalTreeItemCollection<TItem>, 'data' | 'groups'> | undefined;
  const read = () => {
    resolved ??= resolveData();
    return resolved;
  };
  return {
    [TREE_ITEM_COLLECTION]: true,
    get data() {
      return read().data;
    },
    get groups() {
      return read().groups;
    },
    ...accessors,
  } as unknown as TreeItemCollection<TItem>;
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
    groups: undefined,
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
