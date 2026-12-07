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

export interface CreateListboxItemsGroupOptions<Group, Item> {
  /**
   * Returns the items of a group.
   */
  getChildren: (group: Group) => readonly Item[];
}

export interface CreateListboxGroupedItemsOptions<
  Group,
  Item,
  Key extends ListboxPrimitiveValue,
> extends CreateListboxItemsOptions<Item, Key> {
  /**
   * Describes data made of groups of items. Every entry of the data is then a group, and the
   * other accessors receive the items that `getChildren` returns for it.
   *
   * Write it before the other accessors, so that TypeScript infers their item from it.
   */
  groups: CreateListboxItemsGroupOptions<Group, Item>;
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
 * The data is an array of items, or an array of groups when the `groups` option says how to read
 * a group's items. The other accessors receive items, not groups.
 *
 * Create static collections at module scope, and wrap dynamic ones in `React.useMemo()` keyed by
 * their data.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The items or groups of items, or `undefined` while they are loading.
 * @param options Accessors for an item's value, label and disabled state, and a group's items.
 */
export function createListboxItems<Group, Item, Key extends ListboxPrimitiveValue>(
  /** @type readonly Item[] | readonly Group[] | undefined */
  data: readonly Group[] | undefined,
  /** @type CreateListboxItemsOptions<Item, Key> | CreateListboxGroupedItemsOptions<Group, Item, Key> */
  options: CreateListboxGroupedItemsOptions<Group, Item, Key>,
): ListboxItemCollection<Item, Key>;
export function createListboxItems<Item, Key extends ListboxPrimitiveValue>(
  data: readonly Item[] | undefined,
  options: CreateListboxItemsOptions<Item, Key>,
): ListboxItemCollection<Item, Key>;
export function createListboxItems<Item, Key extends ListboxPrimitiveValue>(
  data: readonly unknown[] | undefined,
  options: CreateListboxItemsOptions<Item, Key> & {
    groups?: CreateListboxItemsGroupOptions<unknown, Item> | undefined;
  },
): ListboxItemCollection<Item, Key> {
  const { getValue, getLabel, isDisabled, groups: groupOptions } = options;
  const groups = groupOptions ? (data ?? []) : undefined;
  let source: readonly Item[] = [];
  if (groups && groupOptions) {
    source = groups.flatMap((group) => {
      const children: unknown = groupOptions.getChildren(group);
      if (Array.isArray(children)) {
        return children as Item[];
      }
      if (process.env.NODE_ENV !== 'production') {
        error(
          'The `groups.getChildren` option of `Listbox.createItems()` returned a value that is ' +
            'not an array, so the group has no items. With `groups`, every entry of the data is ' +
            "a group: return each group's items as an array.",
        );
      }
      return [];
    });
  } else if (data) {
    source = data as readonly Item[];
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
