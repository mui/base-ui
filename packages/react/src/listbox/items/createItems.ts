import { error } from '@base-ui/utils/error';
import { warn } from '@base-ui/utils/warn';

export type ListboxPrimitiveValue = string | number | bigint | boolean;

export interface CreateListboxItemsOptions<Node, Key extends ListboxPrimitiveValue> {
  /**
   * Projects an item to the primitive value that identifies it, and a group to `null`. Each item
   * must derive a unique value. Prefer stable IDs from your application data.
   *
   * Give each `Listbox.Item` this value as its `value`. The selection holds the same values.
   */
  getValue: (node: Node) => Key | null | undefined;
  /**
   * Projects an item to the label used for typeahead. It isn't called for groups.
   */
  getLabel: (node: Node) => string;
  /**
   * Whether an item is disabled. Users can't select a disabled item, including with Ctrl/Cmd+A or
   * a range that reaches items that aren't rendered. With multiple selection, they can't deselect
   * one either. It isn't called for groups.
   * @default () => false
   */
  isDisabled?: ((node: Node) => boolean) | undefined;
  /**
   * Returns the items of a group. It's called only for groups: an item's children are ignored.
   */
  getChildren?: ((node: Node) => readonly Node[] | null | undefined) | undefined;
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
  groups: readonly Item[] | undefined;
}

/**
 * Creates a collection for the root's `items` prop from data of any shape. Items are identified
 * by the value `getValue` returns, and a virtualized list reaches items that aren't rendered.
 *
 * The data is an array of items or an array of groups. A group is an entry that `getValue`
 * returns `null` for, and `getChildren` returns its items. Groups and items can't be mixed at the
 * same level, and a group can't contain another group.
 *
 * Create static collections at module scope, and wrap dynamic ones in `React.useMemo()` keyed by
 * their data.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 *
 * @param data The items or groups of items, or `undefined` while they are loading.
 * @param options Accessors for an item's value, label and disabled state, and a group's items.
 */
export function createListboxItems<Node, Key extends ListboxPrimitiveValue>(
  data: readonly Node[] | undefined,
  options: CreateListboxItemsOptions<Node, Key>,
): ListboxItemCollection<Node, Key> {
  const { getValue, getLabel, isDisabled, getChildren } = options;

  interface Resolved {
    /** Every item, in order, without the groups. */
    source: readonly Node[];
    /** The value of each item in `source`. */
    values: readonly Key[];
    groups: readonly Node[] | undefined;
  }

  // Resolved on first use, which a list makes as soon as it renders, so only a collection that's
  // never rendered skips deriving every value. Telling groups from items takes the value of every
  // entry, so the values are kept for the lookups. It's a memo of `data`, which doesn't change.
  let resolved: Resolved | undefined;

  function resolve(): Resolved {
    if (resolved) {
      return resolved;
    }
    const topLevelValues = (data ?? []).map(getValue);
    if (!data || topLevelValues.every((value) => value != null)) {
      resolved = { source: data ?? [], values: topLevelValues as Key[], groups: undefined };
      return resolved;
    }

    const source: Node[] = [];
    const values: Key[] = [];
    const groups: Node[] = [];
    for (let index = 0; index < data.length; index += 1) {
      const node = data[index];
      if (topLevelValues[index] != null) {
        if (process.env.NODE_ENV !== 'production') {
          error(
            `The data passed to \`Listbox.createItems()\` has the item ${String(topLevelValues[index])} ` +
              "next to groups, so it's left out of the list. Items and groups can't be mixed at " +
              'the same level: move the item into a group.',
          );
        }
        continue;
      }
      groups.push(node);
      const children: unknown = getChildren?.(node);
      if (!Array.isArray(children)) {
        if (process.env.NODE_ENV !== 'production') {
          error(
            '`Listbox.createItems()` found a group whose items are not an array, so the group ' +
              "is empty. An entry is a group when `getValue` returns `null` for it: return a group's " +
              'items from `getChildren`, and a value from `getValue` for every item.',
          );
        }
        continue;
      }
      for (const child of children as Node[]) {
        const value = getValue(child);
        if (value == null) {
          if (process.env.NODE_ENV !== 'production') {
            error(
              'A group in the data passed to `Listbox.createItems()` contains another group, which ' +
                "is left out of the list. Groups can't be nested: return a value from `getValue` " +
                'for every entry of a group.',
            );
          }
          continue;
        }
        source.push(child);
        values.push(value);
      }
    }
    resolved = { source, values, groups };
    return resolved;
  }

  let indexByKey: Map<Key, number> | undefined;

  function getIndexByKey() {
    if (indexByKey) {
      return indexByKey;
    }
    indexByKey = new Map();
    const { values } = resolve();
    for (let index = 0; index < values.length; index += 1) {
      const key = values[index];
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
    return index >= 0 && index < resolve().source.length;
  }

  function indexOf(value: unknown) {
    return getIndexByKey().get(value as Key) ?? -1;
  }

  const items: ListboxItems<Node, Key> = {
    get size() {
      return resolve().source.length;
    },
    get(value) {
      const index = indexOf(value);
      return index === -1 ? undefined : resolve().source[index];
    },
    valueAt: (index) => (isInRange(index) ? resolve().values[index] : undefined),
    indexOf,
    getLabel: (index) => {
      if (!isInRange(index)) {
        return null;
      }
      const label: unknown = getLabel(resolve().source[index]);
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
      isDisabled != null && isInRange(index) ? isDisabled(resolve().source[index]) : false,
    map: (callback) => resolve().source.map((item, index) => callback(item, index)),
    get list() {
      return resolve().source;
    },
    get groups() {
      return resolve().groups;
    },
  };

  return items as unknown as ListboxItemCollection<Node, Key>;
}
