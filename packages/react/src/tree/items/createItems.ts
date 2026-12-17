import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { error } from '@base-ui/utils/error';
import type { TreeItemValue } from '../store/types';
import { TREE_ITEM_COLLECTION, reportDuplicateItemValue } from './itemCollection';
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

/**
 * Creates a collection for the `items` prop of `<Tree.Root>` from items of any shape.
 * The return type of `getValue` determines the types of the selection and expansion values.
 * Call the collection's `groupBy()` method to group its top-level items.
 *
 * Create static collections at module scope.
 * Memoize dynamic collections by their data and every reactive value their accessors read.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree#createitems)
 *
 * @param data The top-level items, or `undefined` while they are loading.
 * @param options Accessors that read and update the item model.
 */
export function createTreeItems<TItem, TValue extends TreeItemValue = TreeItemValue>(
  /** @type readonly TItem[] | undefined */
  data: readonly TItem[] | undefined,
  /** @type Tree.CreateItemsOptions<TItem, TValue> */
  options: CreateTreeItemsOptions<TItem, TValue>,
): TreeItemCollection<TItem, TValue> {
  const {
    getValue,
    getLabel,
    getChildren = DEFAULT_GET_CHILDREN,
    isDisabled = DEFAULT_IS_DISABLED,
    isSelectionDisabled = DEFAULT_IS_DISABLED,
    setChildren,
  } = options;

  const source = data ?? EMPTY_ARRAY;
  // The tree builds its own index over the whole hierarchy. Only build this one if the
  // application looks up a top-level item by value.
  let indexes: Map<TValue, number> | undefined;
  function indexOf(value: TValue) {
    if (indexes === undefined) {
      const byValue = new Map<TValue, number>();
      for (let index = 0; index < source.length; index += 1) {
        const key = getValue(source[index]);
        if (!byValue.has(key)) {
          byValue.set(key, index);
        } else if (process.env.NODE_ENV !== 'production') {
          reportDuplicateItemValue(key);
        }
      }
      indexes = byValue;
    }
    return indexes.get(value) ?? -1;
  }

  const collection: TreeItemCollection<TItem, TValue> & InternalTreeItemCollection<TItem> = {
    [TREE_ITEM_COLLECTION]: true,
    data,
    itemToValue: getValue,
    itemToStringLabel: getLabel,
    itemToChildren: getChildren,
    isItemDisabled: isDisabled,
    isItemSelectionDisabled: isSelectionDisabled,
    setItemChildren: setChildren,
    length: source.length,
    at(index) {
      if (!Number.isInteger(index) || index < 0 || index >= source.length) {
        throw new RangeError(
          `Base UI: The index ${index} passed to \`at()\` is invalid for a Tree collection with ` +
            `${source.length} top-level items. Read the index and \`length\` from the same collection ` +
            'and use an integer from 0 to `length - 1`. ' +
            'See https://base-ui.com/react/components/tree#createitems',
        );
      }
      return source[index];
    },
    [Symbol.iterator]: () => source[Symbol.iterator](),
    indexOf,
    get(value) {
      const index = indexOf(value);
      return index === -1 ? undefined : source[index];
    },
    groupBy<GroupKey extends TreeGroupKey>(
      getGroupKey: (item: TItem) => GroupKey,
    ): TreeGroupedItemCollection<TItem, TValue, GroupKey> {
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
      const groups = Array.from(byKey, ([key, items]) => ({ key, items }));
      // Preserve the input array when each group already occupies a contiguous range.
      const ordered = reordered ? groups.flatMap((group) => group.items) : data;
      return Object.assign(createTreeItems(ordered, options), { groups });
    },
  };
  return collection;
}
