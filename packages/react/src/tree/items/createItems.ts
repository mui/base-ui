import type { TreeItemValue } from '../store/types';
import { isGroupedItems } from '../../internals/resolveValueLabel';

import { createInternalTreeItemCollection } from './itemCollection';
import type { TreeItemCollection, TreeItemGroup } from './itemCollection';

const DEFAULT_GET_CHILDREN = () => undefined;
const DEFAULT_IS_DISABLED = () => false;

// Collections of the same groups resolve to the same items, as collections of the same items do.
const groupItemsCache = new WeakMap<readonly TreeItemGroup<unknown>[], readonly unknown[]>();

// Accepts a group written inline with other fields, which a type without an index signature
// rejects as excess properties, as well as one declared as an `interface`, which a type with an
// index signature rejects.
export type TreeItemGroupInput<TItem> =
  TreeItemGroup<TItem> | (TreeItemGroup<TItem> & { [key: string]: unknown });

export interface CreateTreeItemsOptions<TItem> {
  /** Returns the unique value that identifies an item. */
  getValue: (item: TItem) => TreeItemValue;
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
 *
 * Pass an array of items, or an array of groups, each with an `items` array of top-level items,
 * to group the items.
 * A top-level item with an `items` array reads as a group, unless `getChildren` returns that
 * array.
 * The accessors receive items, except for one `getChildren` call with the first entry, which
 * tells groups from items.
 * An error from that call is ignored.
 *
 * Create static collections at module scope.
 * Memoize dynamic collections by their data and every reactive value that their accessors read.
 * To change the groups, pass a new array of groups: a collection of the same groups array uses
 * the items it read from them the first time, even after they were mutated.
 * The accessors run once `<Tree.Root>` reads the collection.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree#createitems)
 *
 * @param data The items, or groups of items, to render. Pass `undefined` while there are none yet.
 * @param options Accessors that read and update the item model.
 */
export function createTreeItems<TItem>(
  /** @type readonly TItem[] | readonly TreeItemGroup<TItem>[] | undefined */
  data: readonly TreeItemGroupInput<TItem>[] | undefined,
  options: CreateTreeItemsOptions<TItem>,
): TreeItemCollection<TItem>;
export function createTreeItems<TItem>(
  data: readonly TItem[] | undefined,
  options: CreateTreeItemsOptions<TItem>,
): TreeItemCollection<TItem>;
export function createTreeItems<TItem>(
  data: readonly TItem[] | readonly TreeItemGroup<TItem>[] | undefined,
  options: CreateTreeItemsOptions<TItem>,
): TreeItemCollection<TItem> {
  const {
    getValue,
    getLabel,
    getChildren = DEFAULT_GET_CHILDREN,
    isDisabled = DEFAULT_IS_DISABLED,
    isSelectionDisabled = DEFAULT_IS_DISABLED,
    setChildren,
  } = options;

  return createInternalTreeItemCollection(
    () => {
      if (!isGroupedItems(data) || readsItemsAsChildren(data[0], getChildren)) {
        return { data: data as readonly TItem[] | undefined, groups: undefined };
      }
      const groups = data as readonly TreeItemGroup<TItem>[];
      let items = groupItemsCache.get(groups) as readonly TItem[] | undefined;
      if (items === undefined) {
        items = groups.flatMap((group) => group.items);
        groupItemsCache.set(groups, items);
      }
      return { data: items, groups };
    },
    {
      itemToValue: getValue,
      itemToStringLabel: getLabel,
      itemToChildren: getChildren,
      isItemDisabled: isDisabled,
      isItemSelectionDisabled: isSelectionDisabled,
      setItemChildren: setChildren,
    },
  );
}

/**
 * Groups carry an `items` array. Items whose children are in an `items` array aren't groups.
 * An accessor that throws on the group, which isn't an item, reads it as a group.
 */
function readsItemsAsChildren<TItem>(
  first: TreeItemGroup<TItem>,
  getChildren: (item: TItem) => readonly TItem[] | undefined,
): boolean {
  try {
    return getChildren(first as TItem) === first.items;
  } catch {
    return false;
  }
}
