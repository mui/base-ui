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
 * Groups of items created by `Listbox.createGroups()`. Pass them to `Listbox.createItems()`.
 */
export declare class ListboxItemGroups<out Group, out Item> {
  private constructor();
  private readonly __listboxItemGroupsBrand: () => [Group, Item];
}

/** The internal shape of the groups, read by `Listbox.createItems()`. */
interface ListboxGroups<Group, Item> {
  groups: readonly Group[];
  /** Every item, in order, without the groups. */
  list: readonly Item[];
}

/**
 * Describes grouped data of any shape for `Listbox.createItems()`, which takes the result in
 * place of an array of items. A group's items are the array `getChildren` returns.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The groups, or `undefined` while they are loading.
 * @param options The accessor for a group's items.
 */
export function createListboxGroups<Group, Item>(
  /** @type readonly Group[] | undefined */
  data: readonly Group[] | undefined,
  /** @type CreateListboxGroupsOptions<Group, Item> */
  options: CreateListboxGroupsOptions<Group, Item>,
): ListboxItemGroups<Group, Item> {
  const groups = data ?? [];
  const list = groups.flatMap((group) => {
    const children: unknown = options.getChildren(group);
    if (Array.isArray(children)) {
      return children as Item[];
    }
    if (process.env.NODE_ENV !== 'production') {
      error(
        'The `getChildren` option of `Listbox.createGroups()` returned a value that is not an ' +
          "array, so the group has no items. Return each group's items as an array.",
      );
    }
    return [];
  });
  const result: ListboxGroups<Group, Item> = { groups, list };
  return result as unknown as ListboxItemGroups<Group, Item>;
}

/**
 * A collection created by `Listbox.createItems()`. Pass it to the root's `items` prop.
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
 * Creates a collection for the root's `items` prop from data of any shape. Items are identified
 * by the value `getValue` returns, and a virtualized list reaches items that aren't rendered.
 *
 * The data is an array of items, or groups of items described with `Listbox.createGroups()`.
 *
 * Create static collections at module scope, and wrap dynamic ones in `React.useMemo()` keyed by
 * their data.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The items or the groups of items, or `undefined` while they are loading.
 * @param options Accessors for an item's value, label and disabled state.
 */
export function createListboxItems<Item, Key extends ListboxPrimitiveValue>(
  /** @type readonly Item[] | ListboxItemGroups<any, Item> | undefined */
  data: readonly Item[] | ListboxItemGroups<any, Item> | undefined,
  /** @type CreateListboxItemsOptions<Item, Key> */
  options: CreateListboxItemsOptions<Item, Key>,
): ListboxItemCollection<Item, Key> {
  const { getValue, getLabel, isDisabled } = options;
  let source: readonly Item[] = [];
  let groups: readonly unknown[] | undefined;
  if (Array.isArray(data)) {
    source = data;
  } else if (data != null) {
    ({ groups, list: source } = data as unknown as ListboxGroups<unknown, Item>);
  }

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
