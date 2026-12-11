import { error } from '@base-ui/utils/error';
import { warn } from '@base-ui/utils/warn';

export type ListboxPrimitiveValue = string | number | bigint | boolean;

export interface CreateListboxItemsOptions<
  Item,
  Key extends ListboxPrimitiveValue,
  Group = unknown,
> {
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
  /**
   * Returns the group an item belongs to: a value that is the same for every item of the group,
   * such as the group's ID or the group object itself. The items of a group must be next to each
   * other in the data.
   *
   * The collection's `mapGroups()` and a function child of `Listbox.List` then receive the items
   * by group.
   */
  getGroup?: ((item: Item) => Group) | undefined;
}

/**
 * A group of items in a collection whose items were grouped with `getGroup`.
 */
export interface ListboxItemGroup<Group, Item> {
  /** What `getGroup` returned for the items. */
  group: Group;
  /** The items of the group, in order. */
  items: readonly Item[];
}

/**
 * A collection created by `Listbox.createItems()`. Pass it to the root's `items` prop.
 *
 * `Value` is the type `getValue` returns, which is what an item's `value` is.
 */
export declare class ListboxItemCollection<in out Item, in out Value, out Group = unknown> {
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
  /**
   * Calls a function for each group, in order, with what `getGroup` returned for its items and
   * the items themselves, and returns the results. Use it to render the items by group. Returns
   * an empty array when the collection has no `getGroup`.
   */
  mapGroups<Result>(
    callback: (group: Group, items: readonly Item[], index: number) => Result,
  ): Result[];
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
  /** Calls a function for each group, in order. */
  mapGroups: <Result>(
    callback: (group: any, items: readonly Item[], index: number) => Result,
  ) => Result[];
  /** The items by group, or `undefined` when they aren't grouped. */
  groups: readonly ListboxItemGroup<unknown, Item>[] | undefined;
}

/**
 * Creates a collection for the root's `items` prop from data of any shape. Items are identified
 * by the value `getValue` returns, and a virtualized list reaches items that aren't rendered.
 *
 * To group the items, return each item's group from `getGroup`.
 *
 * Create static collections at module scope, and wrap dynamic ones in `React.useMemo()` keyed by
 * their data.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The items, or `undefined` while they are loading.
 * @param options Accessors for an item's value, label, disabled state and group.
 */
export function createListboxItems<Item, Key extends ListboxPrimitiveValue, Group = unknown>(
  /** @type readonly Item[] | undefined */
  data: readonly Item[] | undefined,
  /** @type CreateListboxItemsOptions<Item, Key, Group> */
  options: CreateListboxItemsOptions<Item, Key, Group>,
): ListboxItemCollection<Item, Key, Group> {
  const { getValue, getLabel, isDisabled, getGroup } = options;
  const source: readonly Item[] = data ?? [];

  // Built on first use, like the index below.
  let groups: ListboxItemGroup<Group, Item>[] | undefined;

  function getGroups() {
    if (groups || getGroup == null) {
      return groups;
    }
    groups = [];
    let current: { group: Group; items: Item[] } | undefined;
    const seen = process.env.NODE_ENV !== 'production' ? new Set<Group>() : undefined;
    for (let index = 0; index < source.length; index += 1) {
      const item = source[index];
      const group = getGroup(item);
      if (!current || !Object.is(current.group, group)) {
        if (process.env.NODE_ENV !== 'production') {
          if (seen?.has(group)) {
            error(
              `The items of the group ${String(group)} in the \`items\` of <Listbox.Root> are not ` +
                'next to each other, so the group is rendered more than once. Sort the items so ' +
                'that those `getGroup` returns the same value for follow one another.',
            );
          }
          seen?.add(group);
        }
        current = { group, items: [] };
        groups.push(current);
      }
      current.items.push(item);
    }
    return groups;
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
    mapGroups: (callback) =>
      (getGroups() ?? []).map((entry, index) => callback(entry.group, entry.items, index)),
    get groups() {
      return getGroups();
    },
  };

  return items as unknown as ListboxItemCollection<Item, Key, Group>;
}
