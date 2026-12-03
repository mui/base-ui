import type { TreeItemId } from '../store/types';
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
  /** Returns the unique ID that identifies an item. */
  getId: (item: TItem) => TreeItemId;
  /**
   * Returns the item's text label, used as its accessible name and for typeahead and filtering.
   * The row displays its children, not this label.
   */
  getLabel: (item: TItem) => string;
  /** Returns an item's children. Items are treated as leaves when omitted. */
  getChildren?: ((item: TItem) => readonly TItem[] | undefined) | undefined;
  /** Returns whether an item is disabled. Items are enabled when omitted. */
  isDisabled?: ((item: TItem) => boolean) | undefined;
  /**
   * Returns whether an item does not support selection at all.
   * Items support selection when omitted. Disabled items still cannot be selected by the user,
   * but keep reporting their selected state.
   */
  isSelectionDisabled?: ((item: TItem) => boolean) | undefined;
  /** Returns a copy of an item with replacement children. */
  setChildren?: ((item: TItem, children: readonly TItem[]) => TItem) | undefined;
}

/**
 * Creates an opaque item collection for the root component.
 *
 * Accepts either an array of items or an array of groups, each with an `items` array of
 * top-level items. The accessors receive items, except for one `getChildren` call with the first
 * entry that tells groups from items, where an error is ignored. A top-level item can't have an
 * `items` array property, because it would be read as a group, unless `getChildren` returns it.
 *
 * Create static collections at module scope. Memoize dynamic collections by their data and every
 * reactive value used by their accessors.
 * To change the groups, pass a new array of groups: a collection of the same groups array uses the
 * items it read from them the first time, even after they were mutated.
 * Accessors are not called until the collection is consumed by a root component.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree#createitems)
 *
 * @param data The items or groups of items to render, or `undefined` when there are none yet.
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
    getId,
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
      itemToId: getId,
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
