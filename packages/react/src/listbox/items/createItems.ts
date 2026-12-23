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

/**
 * A group of a grouped collection: the key its items share, and the items in order.
 */
export interface ListboxItemGroup<Item, GroupKey> {
  /** What the function passed to `groupBy()` returned for the group's items. */
  readonly key: GroupKey;
  /** The items of the group, in order. */
  readonly items: readonly Item[];
}

/**
 * A collection created by `Listbox.createItems()`. Pass it to the root's `items` prop.
 *
 * `Value` is the type `getValue` returns, which is what an item's `value` is.
 */
export declare class ListboxItemCollection<in out Item, in out Value> implements Iterable<Item> {
  protected constructor();
  /**
   * How many items there are, without the group headings of a grouped collection.
   */
  readonly length: number;
  /**
   * Returns the item at an index from `0` to `length - 1`. Throws for any other index, so read
   * the index and `length` from the same collection.
   */
  at(index: number): Item;
  /**
   * Returns the item with a value, or `undefined` when there's none.
   */
  get(value: Value): Item | undefined;
  /**
   * Returns the index of the item with a value, or `-1` when there's none.
   */
  indexOf(value: Value): number;
  /**
   * Iterates the items in order, without the group headings of a grouped collection.
   */
  [Symbol.iterator](): IterableIterator<Item>;
  /**
   * Returns a collection of the same items by group. The function returns the key of the group
   * an item belongs to, such as the group's ID. Items with the same key are in the same group.
   * The key is a string or a number, which React accepts as the `key` of the group's element.
   *
   * Groups are in the order their first items appear, and the items of a group are moved next to
   * each other, so the order of the items can differ from this collection's.
   */
  groupBy<GroupKey extends string | number>(
    getGroupKey: (item: Item) => GroupKey,
  ): ListboxGroupedItemCollection<Item, Value, GroupKey>;
}

/**
 * A collection whose items are grouped, created by the `groupBy()` method of a collection. Pass
 * it to the root's `items` prop.
 *
 * Its items are read the same way as an ungrouped collection's: `length`, `at()` and `indexOf()`
 * count the items, in the order of the groups.
 */
export declare class ListboxGroupedItemCollection<
  in out Item,
  in out Value,
  out GroupKey,
> extends ListboxItemCollection<Item, Value> {
  /**
   * The groups in order, each with its key and its items. Use it to render the items by group.
   */
  readonly groups: readonly ListboxItemGroup<Item, GroupKey>[];
}

/** The collection's internal shape, read by the listbox's parts. */
export interface ListboxItems<Item = any, Key extends ListboxPrimitiveValue = any> {
  /** The items in order, including those that aren't rendered. */
  data: readonly Item[];
  /** The groups of a grouped collection. Their items, one group after another, are `data`. */
  groups?: readonly ListboxItemGroup<Item, string | number>[] | undefined;
  /** How many items there are, including those that aren't rendered. */
  size: number;
  /** Whether there's an item at a position. */
  has: (index: number) => boolean;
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
}

/**
 * Creates a collection for the root's `items` prop from data of any shape. Items are identified
 * by the value `getValue` returns, and a virtualized list reaches items that aren't rendered.
 *
 * To group the items, call the collection's `groupBy()`.
 *
 * Create static collections at module scope, and wrap dynamic ones in `React.useMemo()` keyed by
 * their data.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The items, or `undefined` while they are loading.
 * @param options Accessors for an item's value, label and disabled state.
 */
export function createListboxItems<Item, Key extends ListboxPrimitiveValue>(
  /** @type readonly Item[] | undefined */
  data: readonly Item[] | undefined,
  /** @type CreateListboxItemsOptions<Item, Key> */
  options: CreateListboxItemsOptions<Item, Key>,
): ListboxItemCollection<Item, Key> {
  return createCollection(data ?? [], options) as unknown as ListboxItemCollection<Item, Key>;
}

/** What a collection is at runtime: the public members along with the internal shape. */
interface ListboxItemsObject<Item, Key extends ListboxPrimitiveValue>
  extends ListboxItems<Item, Key>, Iterable<Item> {
  length: number;
  at: (index: number) => Item;
  groupBy: (getGroupKey: (item: Item) => string | number) => ListboxGroupedItemsObject<Item, Key>;
}

/** What a grouped collection is at runtime. */
interface ListboxGroupedItemsObject<
  Item,
  Key extends ListboxPrimitiveValue,
> extends ListboxItemsObject<Item, Key> {
  groups: readonly ListboxItemGroup<Item, string | number>[];
}

function isValidIndex(index: number, length: number) {
  return Number.isInteger(index) && index >= 0 && index < length;
}

function createCollection<Item, Key extends ListboxPrimitiveValue>(
  source: readonly Item[],
  options: CreateListboxItemsOptions<Item, Key>,
  groups: readonly ListboxItemGroup<Item, string | number>[],
): ListboxGroupedItemsObject<Item, Key>;
function createCollection<Item, Key extends ListboxPrimitiveValue>(
  source: readonly Item[],
  options: CreateListboxItemsOptions<Item, Key>,
  groups?: undefined,
): ListboxItemsObject<Item, Key>;
function createCollection<Item, Key extends ListboxPrimitiveValue>(
  source: readonly Item[],
  options: CreateListboxItemsOptions<Item, Key>,
  groups?: readonly ListboxItemGroup<Item, string | number>[],
): ListboxItemsObject<Item, Key> {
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

  const items: ListboxItemsObject<Item, Key> = {
    data: source,
    size: source.length,
    has: isInRange,
    length: source.length,
    at(index) {
      if (!isValidIndex(index, source.length)) {
        throw new Error(
          `Base UI: The \`at()\` of a Listbox collection was called with the index ${index}, ` +
            `but the collection has ${source.length} items, so there is no item to return. ` +
            'Read the index and `length` from the same collection, and drop the indexes kept ' +
            'from a previous collection when the data changes.',
        );
      }
      return source[index];
    },
    [Symbol.iterator]: () => source[Symbol.iterator](),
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
    groupBy(getGroupKey) {
      // A `Map` keeps the groups in the order their first items appear.
      const itemsByGroup = new Map<string | number, Item[]>();
      for (let index = 0; index < source.length; index += 1) {
        const item = source[index];
        const key = getGroupKey(item);
        if (process.env.NODE_ENV !== 'production') {
          const keyType = typeof key;
          if (keyType !== 'string' && keyType !== 'number') {
            error(
              `The function passed to \`groupBy()\` of a Listbox collection returned ${
                key === null ? 'null' : `a value of type ${keyType}`
              } for an item, which is not a string or a number, so React may not accept it as ` +
                "the `key` of the group's element, and items that should share a group may not. " +
                "Return a string or a number for every item, such as the group's ID.",
            );
          }
        }
        const groupItems = itemsByGroup.get(key);
        if (groupItems) {
          groupItems.push(item);
        } else {
          itemsByGroup.set(key, [item]);
        }
      }
      const nextGroups = Array.from(itemsByGroup, ([key, groupItems]) => ({
        key,
        items: groupItems,
      }));
      return createCollection(
        nextGroups.flatMap((group) => group.items),
        options,
        nextGroups,
      );
    },
  };

  // Only a grouped collection has `groups`.
  return groups ? Object.assign(items, { groups }) : items;
}
