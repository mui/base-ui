import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { error } from '@base-ui/utils/error';
import { warn } from '@base-ui/utils/warn';
import type {
  TreeDefaultItem,
  TreeItemValue,
  TreeItemKeyed,
  TreeItemMeta,
  TreeItemDestination,
  TreeItemChange,
  TreeItemsState,
  TreeItemLookupKey,
  TreeParentKeyed,
  TreeState,
} from './types';
import type { TreeItemReaders } from '../items/itemCollection';
import { selectors } from './selectors';
import { cloneLookup, createLookup } from '../utils/lookup';
import { getItemKey, getParentKey } from '../utils/itemKey';
import { forEachDescendant } from '../utils/forEachDescendant';
import { haveSameMembers } from '../utils/haveSameMembers';
import {
  collectAncestorIds,
  getIndexAfterRemoval,
  pruneDescendantIds,
} from '../utils/pruneDescendantIds';
import { sortIdsByTreeOrder } from '../utils/sortIdsByTreeOrder';
import { writeItemChildren } from '../utils/requireItemWriter';

/*
 * The item index: the items and the lookups derived from them. It is built
 * once from the items, then each edit derives the next items and lookups from
 * the current ones, with the same result as building them again.
 */

/** An items change: the next items, and how the index of the state it was made on changes. */
export interface TreeItemsEdit<TItem> {
  items: readonly TItem[];
  /** The lookups that differ from the ones of the state the edit was made on. */
  lookups: Partial<TreeItemsState<TItem>>;
  /** The changes, in the order they applied. */
  changes: TreeItemChange<TItem>[];
  /**
   * The removed items and their descendants. Once the change takes effect, selection and
   * expansion forget the ones the items don't hold, such as an item added back.
   */
  removedValues?: ReadonlySet<TreeItemValue> | undefined;
}

/**
 * The lookups an edit of the transaction being applied copied, which its later
 * edits write in place instead of copying the whole lookup again. Outside a
 * transaction, every edit copies the lookups it changes.
 */
let draftLookups: WeakSet<object> | null = null;

/**
 * Applies the edits of a transaction, each writing into the lookups the previous
 * ones copied. The lookups `apply` returns must not be written once it returns.
 */
export function withDraftLookups<T>(apply: () => T): T {
  const previous = draftLookups;
  draftLookups = new WeakSet();
  try {
    return apply();
  } finally {
    draftLookups = previous;
  }
}

/** Copies a lookup for an edit to write into, unless the transaction already copied it. */
function copyLookup<T extends object>(lookup: T): T {
  if (draftLookups?.has(lookup)) {
    return lookup;
  }
  const copy = cloneLookup(lookup);
  draftLookups?.add(copy);
  return copy;
}

/**
 * The keys of the items whose set of children differs between two children
 * lookups. The root isn't an item, so it doesn't count. Selection follows
 * membership, so a reorder doesn't count, and neither does an edit that
 * rebuilds the children of an item without changing them.
 */
export function getChangedParentKeys(
  previous: TreeItemsState['itemOrderedChildValuesLookup'],
  next: TreeItemsState['itemOrderedChildValuesLookup'],
): Set<TreeItemLookupKey> {
  const changed = new Set<TreeItemLookupKey>();
  if (previous === next) {
    return changed;
  }
  // The key of the root parent is a symbol, which `Object.keys` skips.
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  for (const key of keys) {
    const before = previous[key];
    const after = next[key];
    if (!haveSameMembers(before, after)) {
      changed.add(key);
    }
  }
  return changed;
}

/** Whether an item can be expanded: it has inline children. */
function deriveExpandable<TItem>(item: TItem, readers: TreeItemReaders<TItem>): boolean {
  return (readers.itemToChildren(item)?.length ?? 0) > 0;
}

/** Removes items the tree has, along with their descendants. */
export function getRemovalEdit<TItem>(
  state: TreeState<TItem>,
  itemValues: ReadonlySet<TreeItemValue>,
): TreeItemsEdit<TItem> {
  const removalRoots = new Set(pruneDescendantIds(itemValues, state));

  // Before the lookups change: the walk reads the ancestors from them.
  const changedModels: TItem[] = [];
  const items = removeItemModels(state, removalRoots, changedModels);

  const { lookups, removedValues, parentValues } = removeItemsFromLookups(removalRoots, state);

  return {
    items,
    lookups: refreshExpandable(
      withChangedModels(lookups, state, changedModels),
      state,
      parentValues,
    ),
    changes: [{ type: 'remove', itemValues: [...removalRoots] }],
    removedValues,
  };
}

/**
 * Inserts items, along with their descendants, at a position. Returns `null`
 * when every item has an id the tree already holds.
 */
export function getInsertionEdit<TItem>(
  state: TreeState<TItem>,
  items: readonly TItem[],
  { parentValue, index }: TreeItemDestination,
): TreeItemsEdit<TItem> | null {
  const insertedItems = filterInsertableItems(items, state);
  if (insertedItems.length === 0) {
    return null;
  }

  const lookups = cloneItemsState(state);
  addItemsToLookups(insertedItems, parentValue, index, lookups, state);
  const changedModels: TItem[] = [];
  const newItems = insertItemModels(
    state,
    state.items,
    insertedItems,
    parentValue,
    index,
    changedModels,
  );
  return {
    items: newItems,
    lookups: refreshExpandable(withChangedModels(lookups, state, changedModels), state, [
      parentValue,
    ]),
    changes: [{ type: 'add', items: insertedItems, parentValue, index }],
  };
}

/**
 * Moves items, along with their descendants, keeping their tree order. Returns
 * `null` when no known item moves, the destination is unknown or inside a moved
 * item, or every item already sits at the position.
 */
export function getMoveEdit<TItem>(
  state: TreeState<TItem>,
  itemValues: Iterable<TreeItemValue>,
  newParentId: TreeItemValue | null,
  newIndex: number,
): TreeItemsEdit<TItem> | null {
  // Prune descendants: keep only topmost items (skip items whose ancestor is also in the set).
  // Filter out unknown items first.
  const knownIds = new Set<TreeItemValue>();
  for (const id of itemValues) {
    if (selectors.itemMeta(state, id) != null) {
      knownIds.add(id);
    }
  }
  // Sort into the tree's current preorder so the destination preserves the
  // items' visual order, not the caller's set-iteration order.
  const prunedIds = sortIdsByTreeOrder(pruneDescendantIds(knownIds, state), state);

  if (prunedIds.length === 0) {
    return null;
  }

  const prunedIdSet = new Set(prunedIds);

  // The destination must still exist. An async update can remove it between
  // the move resolving it and this running, and `insertItemModels` silently
  // finds nowhere to put the items — leaving the *pruned* tree as the result,
  // so the moved items disappear from the render and from consumer data.
  if (newParentId != null && selectors.itemMeta(state, newParentId) == null) {
    return null;
  }

  // Reject moves that would create a cycle: the destination parent cannot be
  // one of the moved items, nor sit inside any moved subtree.
  for (let id = newParentId; id != null; id = selectors.itemParentValue(state, id)) {
    if (prunedIdSet.has(id)) {
      if (process.env.NODE_ENV !== 'production') {
        warn(
          `applyTransaction() \`move\` received a position inside the item with value ${JSON.stringify(id)}, which it moves.`,
          'An item cannot be placed inside itself, so the operation was skipped.',
          'Pass a position outside the moved items.',
        );
      }
      return null;
    }
  }

  // The removal of the moved siblings before the target shifts it down.
  const adjustedIndex = getIndexAfterRemoval(state, prunedIds, newParentId, newIndex);

  if (
    prunedIds.every(
      (id, offset) =>
        selectors.itemParentValue(state, id) === newParentId &&
        selectors.itemIndex(state, id) === adjustedIndex + offset,
    )
  ) {
    return null;
  }

  const itemsToMove = prunedIds.map((id) => selectors.itemModel(state, id)!);

  // Before the lookups change: the walks read the ancestors from them.
  const changedModels: TItem[] = [];
  const withoutItems = removeItemModels(state, prunedIdSet, changedModels);
  const newItems = insertItemModels(
    state,
    withoutItems,
    itemsToMove,
    newParentId,
    adjustedIndex,
    changedModels,
  );

  const { lookups, parentValues } = moveItemsInLookups(
    prunedIds,
    newParentId,
    adjustedIndex,
    state,
  );

  return {
    items: newItems,
    lookups: refreshExpandable(
      withChangedModels(lookups, state, changedModels),
      state,
      parentValues,
    ),
    changes: [
      { type: 'move', itemValues: prunedIds, parentValue: newParentId, index: adjustedIndex },
    ],
  };
}

/**
 * Puts the children of `parentValue` in the order of `childValues`, which holds the
 * same items, such as after a run of `move` operations within the parent. The
 * list of children is copied, and each ancestor rebuilt, once for all of them.
 * @param changes The changes the reorder reports, in the order they were made.
 */
export function getReorderEdit<TItem>(
  state: TreeState<TItem>,
  parentValue: TreeItemValue | null,
  childValues: TreeItemValue[],
  changes: TreeItemChange<TItem>[],
): TreeItemsEdit<TItem> {
  const { itemCollection } = state;
  const children = childValues.map((id) => selectors.itemModel(state, id)!);
  const changedModels: TItem[] = [];
  const items =
    parentValue == null
      ? children
      : findAndTransformItem(
          state,
          state.items,
          parentValue,
          (item) => writeItemChildren(itemCollection, item, children, 'a Tree structural mutation'),
          changedModels,
        );
  const itemOrderedChildValuesLookup = copyLookup(state.itemOrderedChildValuesLookup);
  itemOrderedChildValuesLookup[getParentKey(parentValue)] = childValues;
  return {
    items,
    lookups: withChangedModels({ itemOrderedChildValuesLookup }, state, changedModels),
    changes,
  };
}

/**
 * Replaces an item with another model of the same ID, keeping its position, and
 * rebuilds every ancestor, since a parent model embeds its children. The
 * metadata is read back from the new models, as any accessor can derive from
 * what changed. New children replace the item's subtree.
 * Returns `null` when the item is unknown, or a new child repeats an ID the tree
 * holds outside the subtree.
 */
export function getItemReplacementEdit<TItem>(
  state: TreeState<TItem>,
  itemValue: TreeItemValue,
  item: TItem,
): TreeItemsEdit<TItem> | null {
  const current = selectors.itemModel(state, itemValue);
  if (current === undefined) {
    return null;
  }
  const { itemCollection } = state;
  const children = itemCollection.itemToChildren(item) ?? EMPTY_ARRAY;
  let lookups: Partial<TreeItemsState<TItem>> = {};
  let removedValues: Set<TreeItemValue> | undefined;
  if (children !== (itemCollection.itemToChildren(current) ?? EMPTY_ARRAY)) {
    // Checked before the lookups change: a transaction writes them in place, so a
    // rejected replacement must not have touched them.
    if (!children.every(createSubtreeReplacementFilter(state, itemValue))) {
      return null;
    }
    const removal = removeItemsFromLookups(
      state.itemOrderedChildValuesLookup[getItemKey(itemValue)] ?? EMPTY_ARRAY,
      state,
    );
    addItemsToLookups(children, itemValue, 0, removal.lookups, state);
    lookups = removal.lookups;
    removedValues = removal.removedValues;
  }

  const changedModels: TItem[] = [];
  const newItems = findAndTransformItem(state, state.items, itemValue, () => item, changedModels);
  return {
    items: newItems,
    lookups: refreshExpandable(withChangedModels(lookups, state, changedModels), state, [
      itemValue,
    ]),
    changes: [{ type: 'update', itemValue, item }],
    removedValues,
  };
}

/**
 * Replaces the models of items whose children stay the same, such as with a run
 * of `update` operations. Each changed list of children is copied, and each
 * ancestor rebuilt, once for all of them. Returns `null` when an item is
 * missing from the models of its parent.
 * @param replacements The new model of each item, by key.
 * @param changes The changes the replacements report, in the order they were made.
 */
export function getItemsReplacementEdit<TItem>(
  state: TreeState<TItem>,
  replacements: ReadonlyMap<string, { itemValue: TreeItemValue; item: TItem }>,
  changes: TreeItemChange<TItem>[],
): TreeItemsEdit<TItem> | null {
  const { itemCollection } = state;
  const targetIds = Array.from(replacements.values(), ({ itemValue }) => itemValue);
  // A target can also be the ancestor of another one, and is rebuilt once.
  const rebuiltIds = collectAncestorIds(state, targetIds);
  targetIds.forEach((itemValue) => rebuiltIds.add(itemValue));
  // Deepest first, so a parent is rebuilt once every changed child is in place.
  const itemValues = [...rebuiltIds].sort(
    (a, b) => selectors.itemLevel(state, b) - selectors.itemLevel(state, a),
  );
  const childrenCopies = new Map<TreeItemValue | null, TItem[]>();
  const changedModels: TItem[] = [];
  for (const itemValue of itemValues) {
    let model =
      replacements.get(getItemKey(itemValue))?.item ?? selectors.itemModel(state, itemValue)!;
    const children = childrenCopies.get(itemValue);
    if (children != null) {
      model = writeItemChildren(itemCollection, model, children, 'a Tree nested item mutation');
    }
    changedModels.push(model);

    const parentValue = selectors.itemParentValue(state, itemValue);
    const siblings =
      parentValue == null
        ? state.items
        : (itemCollection.itemToChildren(selectors.itemModel(state, parentValue)!) ?? EMPTY_ARRAY);
    let index = selectors.itemIndex(state, itemValue);
    if (index === -1 || itemCollection.itemToValue(siblings[index]) !== itemValue) {
      index = siblings.findIndex((sibling) => itemCollection.itemToValue(sibling) === itemValue);
      if (index === -1) {
        return null;
      }
    }
    let copy = childrenCopies.get(parentValue);
    if (copy == null) {
      copy = siblings.slice();
      childrenCopies.set(parentValue, copy);
    }
    copy[index] = model;
  }

  return {
    items: childrenCopies.get(null) ?? state.items,
    lookups: refreshExpandable(withChangedModels({}, state, changedModels), state, targetIds),
    changes,
  };
}

/** Copy every lookup of an items state, for a mutation to write into. */
function cloneItemsState<TItem>(state: TreeItemsState<TItem>): TreeItemsState<TItem> {
  return {
    itemModelLookup: copyLookup(state.itemModelLookup),
    itemMetaLookup: copyLookup(state.itemMetaLookup),
    itemOrderedChildValuesLookup: copyLookup(state.itemOrderedChildValuesLookup),
  };
}

/**
 * Populate lookup tables for a set of sibling items and their descendants.
 * Returns the IDs of the siblings, and whether an item repeated an ID.
 */
function populateLookups<TItem>(
  siblings: readonly TItem[],
  parentValue: TreeItemValue | null,
  level: number,
  parentResolvedDisabled: boolean,
  accessors: TreeItemReaders<TItem>,
  lookups: TreeItemsState<TItem>,
): { childValues: TreeItemValue[]; hasDuplicates: boolean } {
  interface Frame {
    siblings: readonly TItem[];
    parentValue: TreeItemValue | null;
    level: number;
    parentResolvedDisabled: boolean;
    index: number;
    orderedChildrenIds: TreeItemValue[];
  }

  const rootFrame: Frame = {
    siblings,
    parentValue,
    level,
    parentResolvedDisabled,
    index: 0,
    orderedChildrenIds: [],
  };
  const pending: Frame[] = [rootFrame];
  let hasDuplicates = false;

  while (pending.length > 0) {
    const frame = pending[pending.length - 1];
    if (frame.index === frame.siblings.length) {
      const parentKey = getParentKey(frame.parentValue);
      lookups.itemOrderedChildValuesLookup[parentKey] = frame.orderedChildrenIds;
      pending.pop();
      continue;
    }

    const item = frame.siblings[frame.index];
    frame.index += 1;
    const itemValue = accessors.itemToValue(item);

    // Skip duplicate ids. A repeated id would be pushed twice into the ordered
    // children lookup, silently duplicating it in the flat list and breaking
    // navigation, so the duplicate (and its subtree) is ignored entirely.
    const itemKey = getItemKey(itemValue);
    if (lookups.itemMetaLookup[itemKey] != null) {
      hasDuplicates = true;
      if (process.env.NODE_ENV !== 'production') {
        error(
          `Two items have the same value: "${itemValue}". ` +
            'Each item must have a unique value. The duplicate item will be ignored.',
        );
      }
      continue;
    }

    const children = accessors.itemToChildren(item);
    const hasChildren = !!children;
    const hasInlineChildren = hasChildren && children.length > 0;

    frame.orderedChildrenIds.push(itemValue);

    const disabled = accessors.isItemDisabled(item);
    const resolvedDisabled = disabled || frame.parentResolvedDisabled;

    lookups.itemModelLookup[itemKey] = item;
    lookups.itemMetaLookup[itemKey] = {
      value: itemValue,
      parentValue: frame.parentValue,
      level: frame.level,
      // Treat `children: []` as a leaf: an empty array is a common shape for a
      // childless node, so only inline children make an item expandable.
      expandable: deriveExpandable(item, accessors),
      disabled,
      resolvedDisabled,
      selectable: !accessors.isItemSelectionDisabled(item),
      label: accessors.itemToStringLabel(item),
    };

    if (hasInlineChildren) {
      pending.push({
        siblings: children,
        parentValue: itemValue,
        level: frame.level + 1,
        parentResolvedDisabled: resolvedDisabled,
        index: 0,
        orderedChildrenIds: [],
      });
    }
  }

  return { childValues: rootFrame.orderedChildrenIds, hasDuplicates };
}

/** The `items` arrays that repeat an ID. Their index skips each item after the first. */
const itemsWithDuplicateIds = new WeakSet<readonly unknown[]>();

/**
 * Builds the index of `items`.
 */
export function buildItemsState<TItem = TreeDefaultItem>(
  items: readonly TItem[],
  accessors: TreeItemReaders<TItem>,
): TreeItemsState<TItem> {
  const lookups: TreeItemsState<TItem> = {
    itemMetaLookup: createLookup(),
    itemModelLookup: createLookup(),
    itemOrderedChildValuesLookup: createLookup(),
  };

  if (populateLookups(items, null, 1, false, accessors, lookups).hasDuplicates) {
    itemsWithDuplicateIds.add(items);
  }

  return lookups;
}

/**
 * Drops the items the index skipped for repeating an ID, along with their
 * descendants, so that the items of an edit index the same way when rebuilt.
 * Otherwise, removing or moving the first item with an ID would let a rebuild
 * find the next one.
 */
export function withoutDuplicateItems<TItem>(state: TreeState<TItem>): TreeState<TItem> {
  // Dropping a nested item rebuilds its parent, which needs `setChildren`. Without
  // it, the items stay as they are rather than every transaction throwing.
  if (
    !itemsWithDuplicateIds.has(state.items) ||
    state.itemCollection.setItemChildren === undefined
  ) {
    return state;
  }
  // The walk visits the items in the order the index was built in.
  const seenIds = new Set<TreeItemValue>();
  const changedModels: TItem[] = [];
  const items = filterItemModels(
    state,
    (itemValue) => {
      if (seenIds.has(itemValue)) {
        return true;
      }
      seenIds.add(itemValue);
      return false;
    },
    () => true,
    changedModels,
  );
  const parentValues = changedModels.map(state.itemCollection.itemToValue);
  return {
    ...state,
    items,
    ...refreshExpandable(withChangedModels({}, state, changedModels), state, parentValues),
  };
}

/**
 * The items whose whole subtree has ids the tree does not hold yet. Accepting a
 * parent whose descendant collides would put that duplicate in source data
 * while the lookup builder skips it, making model and metadata lookups disagree.
 */
function filterInsertableItems<TItem>(items: readonly TItem[], state: TreeState<TItem>): TItem[] {
  return items.filter(
    createInsertableItemFilter((id) => state.itemMetaLookup[getItemKey(id)] != null, state),
  );
}

/**
 * Returns whether an item can join the new children of `parentValue`, whose current
 * subtree they replace: its ids are new to the tree or come from that subtree.
 */
function createSubtreeReplacementFilter<TItem>(
  state: TreeState<TItem>,
  parentValue: TreeItemValue | null,
): (item: TItem) => boolean {
  const replacedIds = new Set<TreeItemValue>();
  forEachDescendant(state.itemOrderedChildValuesLookup, parentValue, (id) => {
    replacedIds.add(id);
  });
  return createInsertableItemFilter(
    (id) => !replacedIds.has(id) && state.itemMetaLookup[getItemKey(id)] != null,
    state,
  );
}

/**
 * Returns whether an item's whole subtree has ids that are neither taken nor held
 * by an item it accepted before, for items considered one after the other.
 */
export function createInsertableItemFilter<TItem>(
  isTaken: (itemValue: TreeItemValue) => boolean,
  state: TreeState<TItem>,
): (item: TItem) => boolean {
  const { itemCollection } = state;
  const acceptedIds = new Set<TreeItemValue>();
  const subtreeIds: TreeItemValue[] = [];
  return (item) => {
    subtreeIds.length = 0;
    const pending = [item];
    while (pending.length > 0) {
      const current = pending.pop()!;
      const itemValue = itemCollection.itemToValue(current);
      if (isTaken(itemValue) || acceptedIds.has(itemValue)) {
        for (const id of subtreeIds) {
          acceptedIds.delete(id);
        }
        return false;
      }
      acceptedIds.add(itemValue);
      subtreeIds.push(itemValue);
      const children = itemCollection.itemToChildren(current);
      if (children) {
        for (const child of children) {
          pending.push(child);
        }
      }
    }
    return true;
  };
}

/**
 * Derives the `expandable` flag of the parents whose children an edit changed,
 * from their final models, as `buildItemsState` would.
 */
function refreshExpandable<TItem>(
  lookups: Partial<TreeItemsState<TItem>>,
  state: TreeState<TItem>,
  parentValues: Iterable<TreeItemValue | null>,
): Partial<TreeItemsState<TItem>> {
  const modelLookup = lookups.itemModelLookup ?? state.itemModelLookup;
  let metaLookup = lookups.itemMetaLookup ?? state.itemMetaLookup;
  let copied = metaLookup !== state.itemMetaLookup;
  for (const parentValue of parentValues) {
    if (parentValue == null) {
      continue;
    }
    const itemKey = getItemKey(parentValue);
    const model = modelLookup[itemKey];
    const meta = metaLookup[itemKey];
    if (model === undefined || meta == null) {
      continue;
    }
    const expandable = deriveExpandable(model, state.itemCollection);
    if (meta.expandable !== expandable) {
      if (!copied) {
        metaLookup = copyLookup(metaLookup);
        copied = true;
      }
      metaLookup[itemKey] = { ...meta, expandable };
    }
  }
  return copied ? { ...lookups, itemMetaLookup: metaLookup } : lookups;
}

/**
 * Update `resolvedDisabled` for all descendants of the given item.
 * The item itself must already have its `resolvedDisabled` set correctly.
 */
function cascadeResolvedDisabled(
  metaLookup: TreeItemKeyed<TreeItemMeta>,
  childrenLookup: Readonly<TreeParentKeyed<readonly TreeItemValue[]>>,
  itemValue: TreeItemValue,
  parentResolvedDisabled: boolean,
): void {
  const pending = [{ itemValue, parentResolvedDisabled }];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const childValue of childrenLookup[getItemKey(current.itemValue)] ?? EMPTY_ARRAY) {
      const childKey = getItemKey(childValue);
      const meta = metaLookup[childKey];
      if (!meta) {
        continue;
      }
      const resolvedDisabled = meta.disabled || current.parentResolvedDisabled;
      if (meta.resolvedDisabled !== resolvedDisabled) {
        metaLookup[childKey] = { ...meta, resolvedDisabled };
        pending.push({ itemValue: childValue, parentResolvedDisabled: resolvedDisabled });
      }
    }
  }
}

/**
 * Remove items and their descendants from all lookup tables. Returns the new
 * lookups, the ids removed from them, and the surviving parents that lost children.
 */
function removeItemsFromLookups<TItem>(
  itemValues: Iterable<TreeItemValue>,
  state: TreeState<TItem>,
): {
  lookups: TreeItemsState<TItem>;
  removedValues: Set<TreeItemValue>;
  parentValues: Set<TreeItemValue | null>;
} {
  const allIdsToRemove = new Set<TreeItemValue>();
  const affectedParentIds = new Set<TreeItemValue | null>();
  const remove = (id: TreeItemValue) => {
    allIdsToRemove.add(id);
  };

  for (const itemValue of itemValues) {
    const meta = state.itemMetaLookup[getItemKey(itemValue)];
    if (!meta) {
      continue;
    }
    affectedParentIds.add(meta.parentValue);
    remove(itemValue);
    forEachDescendant(state.itemOrderedChildValuesLookup, itemValue, remove);
  }

  const lookups = cloneItemsState(state);
  for (const id of allIdsToRemove) {
    const itemKey = getItemKey(id);
    delete lookups.itemModelLookup[itemKey];
    delete lookups.itemMetaLookup[itemKey];
    delete lookups.itemOrderedChildValuesLookup[itemKey];
  }

  for (const parentValue of affectedParentIds) {
    // A parent removed along with its child has no lookup entries left to update.
    if (parentValue != null && allIdsToRemove.has(parentValue)) {
      affectedParentIds.delete(parentValue);
      continue;
    }
    const parentKey = getParentKey(parentValue);
    const oldChildren = state.itemOrderedChildValuesLookup[parentKey];
    if (!oldChildren) {
      continue;
    }
    lookups.itemOrderedChildValuesLookup[parentKey] = oldChildren.filter(
      (id) => !allIdsToRemove.has(id),
    );
  }

  return { lookups, removedValues: allIdsToRemove, parentValues: affectedParentIds };
}

/** Add items and their descendants to lookups the mutation owns. */
function addItemsToLookups<TItem>(
  items: readonly TItem[],
  parentValue: TreeItemValue | null,
  insertIndex: number,
  lookups: TreeItemsState<TItem>,
  state: TreeState<TItem>,
): void {
  const parentKey = getParentKey(parentValue);
  const parentMeta = parentValue != null ? state.itemMetaLookup[getItemKey(parentValue)] : null;

  // `populateLookups` replaces the parent's children with the new items, so
  // the existing siblings are read first and the new ids inserted among them.
  const siblingIds = lookups.itemOrderedChildValuesLookup[parentKey] ?? EMPTY_ARRAY;
  const newChildIds = populateLookups(
    items,
    parentValue,
    parentMeta ? parentMeta.level + 1 : 1,
    parentMeta?.resolvedDisabled ?? false,
    state.itemCollection,
    lookups,
  ).childValues;
  if (siblingIds.length > 0) {
    lookups.itemOrderedChildValuesLookup[parentKey] = insertAt(
      siblingIds,
      insertIndex,
      newChildIds,
    );
  }
}

/**
 * Move items in the lookup tables: remove from old parents, add to new parent,
 * and update parentValue/level for moved subtrees. Returns the lookups and the
 * parents whose children changed.
 */
function moveItemsInLookups(
  itemValues: TreeItemValue[],
  newParentId: TreeItemValue | null,
  newIndex: number,
  state: TreeState,
): { lookups: Partial<TreeItemsState>; parentValues: Set<TreeItemValue | null> } {
  const newParentKey = getParentKey(newParentId);
  const newParentMeta = newParentId != null ? state.itemMetaLookup[getItemKey(newParentId)] : null;
  const newLevel = newParentMeta ? newParentMeta.level + 1 : 1;

  const staysUnderSameParent = itemValues.every(
    (id) => state.itemMetaLookup[getItemKey(id)]?.parentValue === newParentId,
  );
  const itemMetaLookup = staysUnderSameParent
    ? state.itemMetaLookup
    : copyLookup(state.itemMetaLookup);
  const itemOrderedChildValuesLookup = copyLookup(state.itemOrderedChildValuesLookup);

  const affectedOldParentIds = new Set<TreeItemValue | null>();
  const itemIdSet = new Set(itemValues);

  for (const id of itemValues) {
    const meta = state.itemMetaLookup[getItemKey(id)];
    if (meta) {
      affectedOldParentIds.add(meta.parentValue);
    }
  }

  for (const parentValue of affectedOldParentIds) {
    const parentKey = getParentKey(parentValue);
    const oldChildren = itemOrderedChildValuesLookup[parentKey] ?? [];
    itemOrderedChildValuesLookup[parentKey] = oldChildren.filter((id) => !itemIdSet.has(id));
  }

  const currentNewParentChildren = itemOrderedChildValuesLookup[newParentKey] ?? [];
  itemOrderedChildValuesLookup[newParentKey] = insertAt(
    currentNewParentChildren,
    newIndex,
    itemValues,
  );

  if (!staysUnderSameParent) {
    // Update parentValue, level, and resolvedDisabled for moved items and their descendants
    const newParentResolvedDisabled = newParentMeta?.resolvedDisabled ?? false;

    const pending = itemValues.map((id) => ({
      id,
      parentValue: newParentId,
      level: newLevel,
      parentResolvedDisabled: newParentResolvedDisabled,
    }));
    while (pending.length > 0) {
      const current = pending.pop()!;
      const itemKey = getItemKey(current.id);
      const oldMeta = itemMetaLookup[itemKey];
      if (!oldMeta) {
        continue;
      }
      const resolvedDisabled = oldMeta.disabled || current.parentResolvedDisabled;
      itemMetaLookup[itemKey] = {
        ...oldMeta,
        parentValue: current.parentValue,
        level: current.level,
        resolvedDisabled,
      };
      for (const childValue of itemOrderedChildValuesLookup[itemKey] ?? EMPTY_ARRAY) {
        pending.push({
          id: childValue,
          parentValue: current.id,
          level: current.level + 1,
          parentResolvedDisabled: resolvedDisabled,
        });
      }
    }
  }

  affectedOldParentIds.add(newParentId);
  return {
    // itemModelLookup doesn't change for moves
    lookups: { itemMetaLookup, itemOrderedChildValuesLookup },
    parentValues: affectedOldParentIds,
  };
}

function removeItemModels<TItem>(
  state: TreeState<TItem>,
  idsToRemove: ReadonlySet<TreeItemValue>,
  changedModels: TItem[],
): readonly TItem[] {
  const branchIds = collectAncestorIds(state, idsToRemove);
  return filterItemModels(
    state,
    (itemValue) => idsToRemove.has(itemValue),
    (itemValue) => branchIds.has(itemValue),
    changedModels,
  );
}

/**
 * Removes the models `isRemoved` returns `true` for, with their descendants,
 * in tree order, and rebuilds their ancestors.
 * @param isBranch Whether the walk enters the children of an item.
 */
function filterItemModels<TItem>(
  state: TreeState<TItem>,
  isRemoved: (itemValue: TreeItemValue) => boolean,
  isBranch: (itemValue: TreeItemValue) => boolean,
  changedModels: TItem[],
): readonly TItem[] {
  const { items, itemCollection } = state;
  // `result` stays null while the siblings are unchanged, so untouched
  // branches are returned as they are rather than copied.
  type Frame = { items: readonly TItem[]; index: number; result: TItem[] | null };
  const pending: Frame[] = [{ items, index: 0, result: null }];
  while (pending.length > 0) {
    const frame = pending[pending.length - 1];
    if (frame.index === frame.items.length) {
      pending.pop();
      const parent = pending[pending.length - 1];
      if (!parent) {
        return frame.result ?? frame.items;
      }
      const item = parent.items[parent.index];
      if (frame.result != null) {
        const changedItem = writeItemChildren(
          itemCollection,
          item,
          frame.result,
          'a Tree structural mutation',
        );
        changedModels.push(changedItem);
        parent.result ??= parent.items.slice(0, parent.index);
        parent.result.push(changedItem);
      } else {
        parent.result?.push(item);
      }
      parent.index += 1;
      continue;
    }
    const item = frame.items[frame.index];
    const itemValue = itemCollection.itemToValue(item);
    if (isRemoved(itemValue)) {
      frame.result ??= frame.items.slice(0, frame.index);
      frame.index += 1;
      continue;
    }
    const children = isBranch(itemValue) ? itemCollection.itemToChildren(item) : undefined;
    if (children && children.length > 0) {
      pending.push({ items: children, index: 0, result: null });
    } else {
      frame.result?.push(item);
      frame.index += 1;
    }
  }
  return items;
}

/**
 * Replaces a model in `items`, then copies its ancestor path. The path is read
 * from `state`, so `items` must keep the target's ancestors where `state` has them.
 */
function findAndTransformItem<TItem>(
  state: TreeState<TItem>,
  items: readonly TItem[],
  targetId: TreeItemValue,
  onMatch: (item: TItem) => TItem,
  changedModels: TItem[],
): readonly TItem[] {
  const { itemCollection } = state;
  const branchIds = collectAncestorIds(state, [targetId]);
  const pending = [{ items, index: 0 }];
  while (pending.length > 0) {
    const frame = pending[pending.length - 1];
    if (frame.index === frame.items.length) {
      pending.pop();
      if (pending.length > 0) {
        pending[pending.length - 1].index += 1;
      }
      continue;
    }
    const item = frame.items[frame.index];
    const itemValue = itemCollection.itemToValue(item);
    if (itemValue === targetId) {
      let changedItem = onMatch(item);
      changedModels.push(changedItem);
      let result = frame.items.slice();
      result[frame.index] = changedItem;
      pending.pop();
      while (pending.length > 0) {
        const parent = pending.pop()!;
        changedItem = writeItemChildren(
          itemCollection,
          parent.items[parent.index],
          result,
          'a Tree nested item mutation',
        );
        changedModels.push(changedItem);
        result = parent.items.slice();
        result[parent.index] = changedItem;
      }
      return result;
    }
    const children = branchIds.has(itemValue) ? itemCollection.itemToChildren(item) : undefined;
    if (children && children.length > 0) {
      pending.push({ items: children, index: 0 });
    } else {
      frame.index += 1;
    }
  }
  return items;
}

function insertItemModels<TItem>(
  state: TreeState<TItem>,
  items: readonly TItem[],
  newItems: readonly TItem[],
  parentValue: TreeItemValue | null,
  index: number,
  changedModels: TItem[],
): readonly TItem[] {
  if (parentValue === null) {
    return insertAt(items, index, newItems);
  }
  const { itemCollection } = state;
  return findAndTransformItem(
    state,
    items,
    parentValue,
    (item) =>
      writeItemChildren(
        itemCollection,
        item,
        insertAt(itemCollection.itemToChildren(item) ?? [], index, newItems),
        'a Tree insertion',
      ),
    changedModels,
  );
}

/**
 * Writes the models a mutation rebuilt into the model lookup, then re-derives
 * their metadata: an item a writer changed, and the ancestors that got new
 * children, since an accessor can read the children, such as a label with a
 * child count. Lookups the mutation already copied are written in place.
 */
function withChangedModels<TItem>(
  lookups: Partial<TreeItemsState<TItem>>,
  state: TreeState<TItem>,
  models: readonly TItem[],
): Partial<TreeItemsState<TItem>> {
  if (models.length === 0) {
    return lookups;
  }
  const { itemCollection } = state;
  const itemModelLookup = lookups.itemModelLookup ?? copyLookup(state.itemModelLookup);
  let itemMetaLookup = lookups.itemMetaLookup ?? state.itemMetaLookup;
  let copied = itemMetaLookup !== state.itemMetaLookup;
  for (const model of models) {
    const itemValue = itemCollection.itemToValue(model);
    const itemKey = getItemKey(itemValue);
    itemModelLookup[itemKey] = model;
    const meta = itemMetaLookup[itemKey];
    if (meta == null) {
      continue;
    }
    const label = itemCollection.itemToStringLabel(model);
    const disabled = itemCollection.isItemDisabled(model);
    const selectable = !itemCollection.isItemSelectionDisabled(model);
    if (label === meta.label && disabled === meta.disabled && selectable === meta.selectable) {
      continue;
    }
    if (!copied) {
      itemMetaLookup = copyLookup(itemMetaLookup);
      copied = true;
    }
    const parentResolvedDisabled =
      meta.parentValue != null
        ? (itemMetaLookup[getItemKey(meta.parentValue)]?.resolvedDisabled ?? false)
        : false;
    const resolvedDisabled = disabled || parentResolvedDisabled;
    itemMetaLookup[itemKey] = { ...meta, label, disabled, resolvedDisabled, selectable };
    if (resolvedDisabled !== meta.resolvedDisabled) {
      cascadeResolvedDisabled(
        itemMetaLookup,
        lookups.itemOrderedChildValuesLookup ?? state.itemOrderedChildValuesLookup,
        itemValue,
        resolvedDisabled,
      );
    }
  }
  return { ...lookups, itemModelLookup, itemMetaLookup };
}

/**
 * A copy of `array` with `values` inserted at `index`. Unlike a spread into
 * `splice()`, it accepts more values than a call accepts arguments.
 */
export function insertAt<T>(array: readonly T[], index: number, values: readonly T[]): T[] {
  return array.slice(0, index).concat(values, array.slice(index));
}
