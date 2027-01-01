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
  TreeItemCollection,
  TreeGroupedItemCollection,
} from './itemCollection';

const DEFAULT_GET_CHILDREN = () => undefined;
const DEFAULT_IS_DISABLED = () => false;

export interface CreateTreeItemsOptions<TItem, TValue extends TreeItemValue = TreeItemValue> {
  /**
   * Returns the value that identifies an item, unique in the whole tree. Prefer stable IDs from your
   * application data.
   *
   * Give each `Tree.Item` this value as its `value`. The selection and the expanded items hold the
   * same values.
   */
  getValue: (item: TItem) => TValue;
  /**
   * Returns the item's text label, used as its accessible name and for typeahead and filtering.
   * `<Tree.Item>` shows its children, not this label.
   */
  getLabel: (item: TItem) => string;
  /** Returns an item's children. Without it, items have no children. */
  getChildren?: ((item: TItem) => readonly TItem[] | undefined) | undefined;
  /**
   * Returns whether an item is disabled.
   * @default () => false
   */
  isDisabled?: ((item: TItem) => boolean) | undefined;
  /**
   * Returns whether an item can't be selected at all.
   * Users can't select disabled items either, but those keep their selected state.
   * @default () => false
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
  const { data, itemToValue, itemToChildren } = config;
  const source = data ?? EMPTY_ARRAY;
  // Built on the first read, since the root builds its own index. Iterative, for deeply nested
  // trees.
  let index: Map<TreeItemValue, { item: TItem; position: number }> | undefined;
  function getIndex() {
    if (index === undefined) {
      index = new Map();
      const stack = [source[Symbol.iterator]()];
      while (stack.length > 0) {
        const next = stack[stack.length - 1].next();
        if (next.done) {
          stack.pop();
          continue;
        }
        const item = next.value;
        const value = itemToValue(item);
        if (index.has(value)) {
          if (process.env.NODE_ENV !== 'production') {
            reportDuplicateItemValue(value);
          }
          continue;
        }
        index.set(value, { item, position: index.size });
        const children = itemToChildren(item);
        if (children?.length) {
          stack.push(children[Symbol.iterator]());
        }
      }
    }
    return index;
  }

  const collection: TreeItemCollection<TItem> & InternalTreeItemCollection<TItem> = {
    ...config,
    get: (value) => getIndex().get(value)?.item,
    indexOf: (value) => getIndex().get(value)?.position ?? -1,
    groupBy<GroupKey extends string | number>(
      getGroupKey: (item: TItem) => GroupKey,
    ): TreeGroupedItemCollection<TItem, TreeItemValue, GroupKey> {
      const byKey = new Map<GroupKey, TItem[]>();
      let previous: TItem[] | undefined;
      let reordered = false;
      for (const item of source) {
        const key = getGroupKey(item);
        if (process.env.NODE_ENV !== 'production') {
          const keyType = typeof key;
          if (keyType !== 'string' && keyType !== 'number') {
            error(
              `The function passed to \`groupBy()\` of a Tree collection returned ${
                key === null ? 'null' : `a value of type ${keyType}`
              } for an item, which is not a string or a number, so React may not accept it as ` +
                "the `key` of the group's element, and items that should share a group may not. " +
                "Return a string or a number for every item, such as the group's ID.",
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
      const groups = Array.from(byKey, ([key, items]) => ({ key, items }));
      const ordered = reordered ? groups.flatMap((group) => group.items) : data;
      return Object.assign(createCollection({ ...config, data: ordered }), { groups });
    },
  };
  return collection;
}
