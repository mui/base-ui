import { error } from '@base-ui/utils/error';
import { warn } from '@base-ui/utils/warn';

export type ListboxPrimitiveValue = string | number | bigint | boolean;

export interface CreateListboxItemsOptions<Item, Key extends ListboxPrimitiveValue> {
  /**
   * Projects an item to the primitive value that identifies it. Each item must derive a unique
   * value. Prefer stable IDs from your application data.
   *
   * Give each `Listbox.Item` this value as its `value`. The selection holds the same values.
   */
  getValue: (item: Item) => Key;
  /**
   * Projects an item to the label used for typeahead.
   */
  getLabel: (item: Item) => string;
  /**
   * Whether an item is disabled. Users can't select a disabled item, including with Ctrl/Cmd+A or
   * a range that reaches items that aren't rendered. With multiple selection, they can't deselect
   * one either.
   * @default () => false
   */
  isDisabled?: ((item: Item) => boolean) | undefined;
}

export interface CreateListboxGroupsOptions<Group, Item> {
  /**
   * Returns the items of a group.
   */
  getChildren: (group: Group) => readonly Item[];
}

/**
 * A collection created by `Listbox.createItems(data).withMetadata()`. Pass it to the root's
 * `items` prop.
 *
 * `Value` is the type `getValue` returns, which is what an item's `value` is.
 */
export declare class ListboxItemCollection<in out Item, in out Value> {
  private constructor();
  // The list emits the collection's values and looks items up by them, so a collection fits only
  // a listbox with the same value type.
  private readonly __listboxItemCollectionBrand: (item: Item, value: Value) => Value;
  /**
   * Returns the item with a value, or `undefined` when there's none.
   */
  get(value: Value): Item | undefined;
  /**
   * Calls a function for each item, in order, and returns the results. Use it to render the items,
   * so they stay in the collection's order. The items of grouped data are visited without their
   * groups.
   */
  map<Result>(callback: (item: Item, index: number) => Result): Result[];
}

/** The collection's internal shape, read by the listbox's parts. */
export interface ListboxItems<Item = any, Key extends ListboxPrimitiveValue = any> {
  /** How many items there are, including those that aren't rendered. */
  size: number;
  /** The item with a value. */
  get: (value: Key) => Item | undefined;
  /** The value of the item at a position. */
  valueAt: (index: number) => Key | undefined;
  /** The position of the item with a value, or `-1`. */
  indexOf: (value: unknown) => number;
  /** The label of the item at a position. */
  getLabel: (index: number) => string | null;
  /** Whether the item at a position is disabled. */
  isDisabled: (index: number) => boolean;
  /** Calls a function for each item, in order. */
  map: <Result>(callback: (item: Item, index: number) => Result) => Result[];
  /** Every item, in order, without the groups. */
  list: readonly Item[];
  /** The groups the items were passed in, or `undefined` when they weren't grouped. */
  groups: readonly unknown[] | undefined;
}

/**
 * Grouped data whose items `withMetadata()` still has to describe. Returned by `withGroups()`.
 */
export declare class ListboxItemsMetadataBuilder<in out Item> {
  private constructor();
  private readonly __listboxItemsMetadataBuilderBrand: (item: Item) => Item;
  /**
   * Sets how the listbox reads an item's value, label and disabled state, and returns the
   * collection to pass to the root's `items` prop.
   */
  withMetadata<Key extends ListboxPrimitiveValue>(
    options: CreateListboxItemsOptions<Item, Key>,
  ): ListboxItemCollection<Item, Key>;
}

/**
 * The result of `Listbox.createItems()`. It becomes a collection once `withMetadata()` is called.
 */
export declare class ListboxItemsBuilder<in out Item> {
  private constructor();
  private readonly __listboxItemsBuilderBrand: (item: Item) => Item;
  /**
   * Treats the data as groups of items. A group's items are the array `getChildren` returns, and
   * `withMetadata()` then describes those items.
   */
  withGroups<Child>(
    options: CreateListboxGroupsOptions<Item, Child>,
  ): ListboxItemsMetadataBuilder<Child>;
  /**
   * Sets how the listbox reads an item's value, label and disabled state, and returns the
   * collection to pass to the root's `items` prop.
   */
  withMetadata<Key extends ListboxPrimitiveValue>(
    options: CreateListboxItemsOptions<Item, Key>,
  ): ListboxItemCollection<Item, Key>;
}

/**
 * Starts a collection for the root's `items` prop from data of any shape. Call `withMetadata()`
 * on the result to say how an item's value and label are read, which returns the collection.
 * Items are identified by the value `getValue` returns, and a virtualized list reaches items that
 * aren't rendered.
 *
 * For groups of items, call `withGroups()` first.
 *
 * Create static collections at module scope, and wrap dynamic ones in `React.useMemo()` keyed by
 * their data.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The items or the groups of items, or `undefined` while they are loading.
 */
export function createListboxItems<Item>(
  /** @type readonly Item[] | undefined */
  data: readonly Item[] | undefined,
): ListboxItemsBuilder<Item> {
  const source = data ?? [];

  function withGroups<Child>(groupOptions: CreateListboxGroupsOptions<Item, Child>) {
    const list = source.flatMap((group): readonly Child[] => {
      const children: unknown = groupOptions.getChildren(group);
      if (Array.isArray(children)) {
        return children;
      }
      if (process.env.NODE_ENV !== 'production') {
        error(
          'The `getChildren` option of `withGroups()` returned a value that is not an array, ' +
            "so the group has no items. Return each group's items as an array.",
        );
      }
      return [];
    });
    const grouped = {
      withMetadata: <Key extends ListboxPrimitiveValue>(
        options: CreateListboxItemsOptions<Child, Key>,
      ) => createCollection(list, source, options),
    };
    return grouped as unknown as ListboxItemsMetadataBuilder<Child>;
  }

  const builder = {
    withGroups,
    withMetadata: <Key extends ListboxPrimitiveValue>(
      options: CreateListboxItemsOptions<Item, Key>,
    ) => createCollection(source, undefined, options),
  };
  return builder as unknown as ListboxItemsBuilder<Item>;
}

function createCollection<Item, Key extends ListboxPrimitiveValue>(
  source: readonly Item[],
  groups: readonly unknown[] | undefined,
  options: CreateListboxItemsOptions<Item, Key>,
): ListboxItemCollection<Item, Key> {
  const { getValue, getLabel, isDisabled } = options;

  // Built on first lookup, which a list makes as soon as it renders an item, so only a collection
  // that's never rendered skips deriving every key. It's a memo of `data`, which doesn't change,
  // so filling it is idempotent.
  let indexByKey: Map<Key, number> | undefined;

  function getIndexByKey() {
    if (indexByKey) {
      return indexByKey;
    }
    indexByKey = new Map();
    for (let index = 0; index < source.length; index += 1) {
      const key = getValue(source[index]);
      // Keys should be unique. When they aren't, the first item with a key wins.
      if (!indexByKey.has(key)) {
        indexByKey.set(key, index);
      } else if (process.env.NODE_ENV !== 'production') {
        error(
          `Two items in the \`items\` of <Listbox.Root> have the value ${String(key)}, so ` +
            'selection cannot tell them apart: the first item wins and every item carrying the ' +
            'value renders as selected. Give each item a unique value, or return one from `getValue`.',
        );
      }
    }
    return indexByKey;
  }

  function isInRange(index: number) {
    return index >= 0 && index < source.length;
  }

  function indexOf(value: unknown) {
    return getIndexByKey().get(value as Key) ?? -1;
  }

  const items: ListboxItems<Item, Key> = {
    size: source.length,
    get(value) {
      const index = indexOf(value);
      return index === -1 ? undefined : source[index];
    },
    valueAt: (index) => (isInRange(index) ? getValue(source[index]) : undefined),
    indexOf,
    getLabel: (index) => {
      if (!isInRange(index)) {
        return null;
      }
      const label: unknown = getLabel(source[index]);
      if (typeof label === 'string') {
        return label;
      }
      if (process.env.NODE_ENV !== 'production') {
        warn(
          `An item passed to the \`items\` of <Listbox.Root> has the label ${String(label)}, which ` +
            "is not a string, so keyboard text navigation can't match it reliably. Return a string " +
            'from `getLabel`.',
        );
      }
      return label == null ? null : String(label);
    },
    isDisabled: (index) =>
      isDisabled != null && isInRange(index) ? isDisabled(source[index]) : false,
    map: (callback) => source.map((item, index) => callback(item, index)),
    list: source,
    groups,
  };

  return items as unknown as ListboxItemCollection<Item, Key>;
}
