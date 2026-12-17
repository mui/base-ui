import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { error } from '@base-ui/utils/error';
import type { TreeDefaultItem, TreeItemValue } from '../store/types';
import {
  createStandardTreeItemCollection,
  TREE_ITEM_COLLECTION,
  reportDuplicateItemValue,
} from './itemCollection';
import type {
  InternalTreeItemCollection,
  TreeGroupKey,
  TreeItemCollection,
  TreeGroupedItemCollection,
} from './itemCollection';

const DEFAULT_GET_CHILDREN = () => undefined;
const DEFAULT_IS_DISABLED = () => false;

export interface CreateTreeItemsOptions<TItem, TValue extends TreeItemValue = TreeItemValue> {
  /** Returns the unique value that identifies an item. */
  getValue: (item: TItem) => TValue;
  /**
   * Returns the item's text label, used as its accessible name and for typeahead and filtering.
   * `<Tree.Item>` shows its children, not this label.
   */
  getLabel: (item: TItem) => string;
  /** Returns an item's children. Without it, items have no children. */
  getChildren?: ((item: TItem) => readonly TItem[] | undefined) | undefined;
  /** Returns whether an item is disabled. Without it, every item is enabled. */
  isDisabled?: ((item: TItem) => boolean) | undefined;
  /**
   * Returns whether an item can't be selected at all.
   * Without it, every item can be selected.
   * Users can't select disabled items either, but those keep their selected state.
   */
  isSelectionDisabled?: ((item: TItem) => boolean) | undefined;
  /**
   * Returns a copy of an item with new children.
   * `actionsRef.applyTransaction()` needs it for any change to a nested item, including an update to its fields.
   */
  setChildren?: ((item: TItem, children: readonly TItem[]) => TItem) | undefined;
}

// An inline array can infer a different type for each level. A recursive model
// such as Tree.DefaultItem already covers its children. Keep optional standard
// fields like `children` readable on an inferred leaf when grouping by them.
type StandardChild<TItem> = TItem extends { children?: infer Children | undefined }
  ? Children extends readonly (infer Child extends TreeDefaultItem)[]
    ? Child
    : never
  : never;

type StandardItem<TItem extends TreeDefaultItem, Seen = never> = [TItem] extends [Seen]
  ? never
  : TItem | (StandardItem<StandardChild<TItem>, Seen | TItem> & TreeDefaultItem);

type StandardCollection<TItem extends TreeDefaultItem> = TreeItemCollection<TItem, TItem['value']>;

/**
 * Creates a collection for the `items` prop of `<Tree.Root>` from items of any shape.
 * Omit the options for standard items to keep their children, disabled state and support for nested edits.
 * The item's `value` or the return type of `getValue` determines the types of the selection and expansion values.
 * Call the collection's `groupBy()` method to group its top-level items.
 *
 * Create static collections at module scope.
 * Memoize dynamic collections by their data and every reactive value their accessors read.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree#createitems)
 *
 * @param data The top-level items, or `undefined` while they are loading.
 */
export function createTreeItems<TItem extends TreeDefaultItem>(
  data: readonly TItem[] | undefined,
): StandardCollection<StandardItem<TItem>>;
/**
 * Creates a collection from custom items. Pass the accessors that read and update them.
 *
 * @param data The top-level items, or `undefined` while they are loading.
 * @param options Accessors that read and update a custom item model.
 */
export function createTreeItems<TItem, TValue extends TreeItemValue = TreeItemValue>(
  /** @type readonly TItem[] | undefined */
  data: readonly TItem[] | undefined,
  /** @type Tree.CreateItemsOptions<TItem, TValue> */
  options: CreateTreeItemsOptions<TItem, TValue>,
): TreeItemCollection<TItem, TValue>;
/**
 * @param data The top-level items, or `undefined` while they are loading.
 * @param options Accessors that read and update a custom item model.
 */
export function createTreeItems<TItem>(
  data: readonly TItem[] | undefined,
  options?: CreateTreeItemsOptions<TItem>,
): TreeItemCollection<TItem> {
  if (options === undefined) {
    return createCollection(createStandardTreeItemCollection(data));
  }

  return createCollection({
    [TREE_ITEM_COLLECTION]: true,
    data,
    itemToValue: options.getValue,
    itemToStringLabel: options.getLabel,
    itemToChildren: options.getChildren ?? DEFAULT_GET_CHILDREN,
    isItemDisabled: options.isDisabled ?? DEFAULT_IS_DISABLED,
    isItemSelectionDisabled: options.isSelectionDisabled ?? DEFAULT_IS_DISABLED,
    setItemChildren: options.setChildren,
  });
}

function createCollection<TItem>(
  config: InternalTreeItemCollection<TItem>,
): TreeItemCollection<TItem> {
  const {
    data,
    itemToValue: getValue,
    itemToStringLabel: getLabel,
    itemToChildren: getChildren,
  } = config;
  const source = data ?? EMPTY_ARRAY;
  // The root builds its own index. Only walk the hierarchy here if the application
  // reads the collection, and use an explicit stack for deeply nested trees.
  let index: { items: TItem[]; byValue: Map<TreeItemValue, number> } | undefined;
  function getIndex() {
    if (index === undefined) {
      const items: TItem[] = [];
      const byValue = new Map<TreeItemValue, number>();
      const stack = [source[Symbol.iterator]()];
      while (stack.length > 0) {
        const next = stack[stack.length - 1].next();
        if (next.done) {
          stack.pop();
          continue;
        }
        const item = next.value;
        const value = getValue(item);
        if (byValue.has(value)) {
          if (process.env.NODE_ENV !== 'production') {
            reportDuplicateItemValue(value);
          }
          continue;
        }
        byValue.set(value, items.length);
        items.push(item);
        const children = getChildren(item);
        if (children?.length) {
          stack.push(children[Symbol.iterator]());
        }
      }
      index = { items, byValue };
    }
    return index;
  }

  const collection: TreeItemCollection<TItem> & InternalTreeItemCollection<TItem> = {
    ...config,
    getValue,
    getLabel,
    getChildren,
    get length() {
      return getIndex().items.length;
    },
    at(position) {
      const { items } = getIndex();
      if (!Number.isInteger(position) || position < 0 || position >= items.length) {
        throw new RangeError(
          `Base UI: The index ${position} passed to \`at()\` is invalid for a Tree collection with ` +
            `${items.length} items. Read the index and \`length\` from the same collection ` +
            'and use an integer from 0 to `length - 1`. ' +
            'See https://base-ui.com/react/components/tree#createitems',
        );
      }
      return items[position];
    },
    [Symbol.iterator]: () => getIndex().items[Symbol.iterator](),
    indexOf(value) {
      return getIndex().byValue.get(value) ?? -1;
    },
    get(value) {
      const { items, byValue } = getIndex();
      const position = byValue.get(value);
      return position === undefined ? undefined : items[position];
    },
    groupBy<GroupKey extends TreeGroupKey>(
      getGroupKey: (item: TItem) => GroupKey,
    ): TreeGroupedItemCollection<TItem, TreeItemValue, GroupKey> {
      const byKey = new Map<GroupKey, TItem[]>();
      let previous: TItem[] | undefined;
      let reordered = false;
      for (const item of source) {
        const key = getGroupKey(item);
        if (process.env.NODE_ENV !== 'production') {
          const type = typeof key;
          if (type !== 'string' && type !== 'number' && type !== 'bigint' && type !== 'boolean') {
            const received = key === null ? 'null' : `a value of type ${type}`;
            error(
              `The function passed to \`groupBy()\` of a Tree collection returned ${received}. ` +
                'Items that belong together may end up in separate groups. ' +
                'Return a string, number, bigint, or boolean for each item.',
            );
          }
        }
        let items = byKey.get(key);
        if (items === undefined) {
          items = [];
          byKey.set(key, items);
        } else if (items !== previous) {
          reordered = true;
        }
        items.push(item);
        previous = items;
      }
      const groups = Array.from(byKey, ([key, items]) => ({
        key,
        reactKey: `${typeof key}:${String(key)}`,
        items,
      }));
      // Preserve the input array when each group already occupies a contiguous range.
      const ordered = reordered ? groups.flatMap((group) => group.items) : data;
      return Object.assign(createCollection({ ...config, data: ordered }), { groups });
    },
  };
  // Like Array.length, keep this getter out of enumeration. React's development
  // profiler reads enumerable props on updates, which would build an unused index.
  Object.defineProperty(collection, 'length', { enumerable: false });
  return collection;
}
