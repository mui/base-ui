import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import type {
  TreeDefaultItem,
  TreeItemValue,
  TreeItemKeyed,
  TreeItemMeta,
  TreeItemDestination,
  TreeItemChange,
  TreeItemsState,
  TreeState,
} from './types';
import { reportDuplicateItemValue } from '../items/itemCollection';
import type { TreeItemReaders } from '../items/itemCollection';
import { selectors } from './selectors';
import { forEachDescendant } from '../utils/forEachDescendant';
import { haveSameMembers } from '../utils/haveSameMembers';
import {
  collectAncestorIds,
  getIndexAfterRemoval,
  pruneDescendantIds,
} from '../utils/pruneDescendantIds';
import { sortIdsByTreeOrder } from '../utils/sortIdsByTreeOrder';
import { writeItemChildren } from '../utils/requireItemWriter';

// Each edit must give the same items and lookups as building them again from its items.

export interface TreeItemsEdit<TItem> {
  items: readonly TItem[];
  /** A lookup left out is the same as in the state the edit was made on. */
  lookups: Partial<TreeItemsState<TItem>>;
  changes: TreeItemChange<TItem>[];
  /** Includes descendants, and can hold an item that a later operation added back. */
  removedValues?: ReadonlySet<TreeItemValue> | undefined;
}

/**
 * The lookups the current transaction copied, which its later edits write in place instead of
 * copying again.
 */
let draftLookups: WeakSet<object> | null = null;

/** The lookups `apply` returns must not be written once it returns. */
export function withDraftLookups<T>(apply: () => T): T {
  const previous = draftLookups;
  draftLookups = new WeakSet();
  try {
    return apply();
  } finally {
    draftLookups = previous;
  }
}

function copyLookup<Key, Value>(lookup: Map<Key, Value>): Map<Key, Value> {
  if (draftLookups?.has(lookup)) {
    return lookup;
  }
  const copy = new Map(lookup);
  draftLookups?.add(copy);
  return copy;
}

/**
 * Selection follows membership, so a reorder doesn't count. Neither does the root, which isn't an
 * item.
 */
export function getChangedParentValues(
  previous: TreeItemsState['itemOrderedChildValuesLookup'],
  next: TreeItemsState['itemOrderedChildValuesLookup'],
): Set<TreeItemValue> {
  const changed = new Set<TreeItemValue>();
  if (previous === next) {
    return changed;
  }
  for (const [parentValue, children] of next) {
    if (parentValue !== null && !haveSameMembers(previous.get(parentValue), children)) {
      changed.add(parentValue);
    }
  }
  for (const parentValue of previous.keys()) {
    if (parentValue !== null && !next.has(parentValue)) {
      changed.add(parentValue);
    }
  }
  return changed;
}

function deriveExpandable<TItem>(item: TItem, readers: TreeItemReaders<TItem>): boolean {
  return (readers.itemToChildren(item)?.length ?? 0) > 0;
}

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

export function getMoveEdit<TItem>(
  state: TreeState<TItem>,
  itemValues: Iterable<TreeItemValue>,
  newParentId: TreeItemValue | null,
  newIndex: number,
): TreeItemsEdit<TItem> | null {
  const knownIds = new Set<TreeItemValue>();
  for (const id of itemValues) {
    if (selectors.itemMeta(state, id) != null) {
      knownIds.add(id);
    }
  }
  const prunedIds = sortIdsByTreeOrder(pruneDescendantIds(knownIds, state), state);

  if (prunedIds.length === 0) {
    return null;
  }

  const prunedIdSet = new Set(prunedIds);

  // `insertItemModels` silently finds nowhere to put the items under an unknown parent, which would
  // drop them.
  if (newParentId != null && selectors.itemMeta(state, newParentId) == null) {
    return null;
  }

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

/** `childValues` must hold the current children of `parentValue`, in their new order. */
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
  itemOrderedChildValuesLookup.set(parentValue, childValues);
  return {
    items,
    lookups: withChangedModels({ itemOrderedChildValuesLookup }, state, changedModels),
    changes,
  };
}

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
      state.itemOrderedChildValuesLookup.get(itemValue) ?? EMPTY_ARRAY,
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

/** Each replacement must keep the value and the children of its item. */
export function getItemsReplacementEdit<TItem>(
  state: TreeState<TItem>,
  replacements: ReadonlyMap<TreeItemValue, TItem>,
  changes: TreeItemChange<TItem>[],
): TreeItemsEdit<TItem> | null {
  const { itemCollection } = state;
  const targetIds = Array.from(replacements.keys());
  const rebuiltIds = collectAncestorIds(state, targetIds);
  targetIds.forEach((itemValue) => rebuiltIds.add(itemValue));
  // Deepest first, so a parent is rebuilt once every changed child is in place.
  const itemValues = [...rebuiltIds].sort(
    (a, b) => selectors.itemLevel(state, b) - selectors.itemLevel(state, a),
  );
  const childrenCopies = new Map<TreeItemValue | null, TItem[]>();
  const changedModels: TItem[] = [];
  for (const itemValue of itemValues) {
    let model = replacements.get(itemValue) ?? selectors.itemModel(state, itemValue)!;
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

function cloneItemsState<TItem>(state: TreeItemsState<TItem>): TreeItemsState<TItem> {
  return {
    itemModelLookup: copyLookup(state.itemModelLookup),
    itemMetaLookup: copyLookup(state.itemMetaLookup),
    itemOrderedChildValuesLookup: copyLookup(state.itemOrderedChildValuesLookup),
  };
}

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
      lookups.itemOrderedChildValuesLookup.set(frame.parentValue, frame.orderedChildrenIds);
      pending.pop();
      continue;
    }

    const item = frame.siblings[frame.index];
    frame.index += 1;
    const itemValue = accessors.itemToValue(item);

    // A repeated ID would show twice in the flat list and break navigation, so the duplicate is
    // skipped with its subtree.
    if (lookups.itemMetaLookup.has(itemValue)) {
      hasDuplicates = true;
      if (process.env.NODE_ENV !== 'production') {
        reportDuplicateItemValue(itemValue);
      }
      continue;
    }

    const children = accessors.itemToChildren(item);
    // An empty array is a common shape for a childless node.
    const expandable = children != null && children.length > 0;

    frame.orderedChildrenIds.push(itemValue);

    const disabled = accessors.isItemDisabled(item);
    const resolvedDisabled = disabled || frame.parentResolvedDisabled;

    lookups.itemModelLookup.set(itemValue, item);
    lookups.itemMetaLookup.set(itemValue, {
      value: itemValue,
      parentValue: frame.parentValue,
      level: frame.level,
      expandable,
      disabled,
      resolvedDisabled,
      selectable: !accessors.isItemSelectionDisabled(item),
      label: accessors.itemToStringLabel(item),
    });

    if (expandable) {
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

const itemsWithDuplicateIds = new WeakSet<readonly unknown[]>();

export function buildItemsState<TItem = TreeDefaultItem>(
  items: readonly TItem[],
  accessors: TreeItemReaders<TItem>,
): TreeItemsState<TItem> {
  const lookups: TreeItemsState<TItem> = {
    itemMetaLookup: new Map(),
    itemModelLookup: new Map(),
    itemOrderedChildValuesLookup: new Map(),
  };

  if (populateLookups(items, null, 1, false, accessors, lookups).hasDuplicates) {
    itemsWithDuplicateIds.add(items);
  }

  return lookups;
}

/**
 * Drops the items the index skipped for repeating an ID. Otherwise, removing or moving the first
 * item with an ID would let a rebuild find the next one.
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
 * Checks whole subtrees: a colliding descendant would land in the items while the index skips it.
 */
function filterInsertableItems<TItem>(items: readonly TItem[], state: TreeState<TItem>): TItem[] {
  return items.filter(createInsertableItemFilter((id) => state.itemMetaLookup.has(id), state));
}

function createSubtreeReplacementFilter<TItem>(
  state: TreeState<TItem>,
  parentValue: TreeItemValue | null,
): (item: TItem) => boolean {
  const replacedIds = new Set<TreeItemValue>();
  forEachDescendant(state.itemOrderedChildValuesLookup, parentValue, (id) => {
    replacedIds.add(id);
  });
  return createInsertableItemFilter(
    (id) => !replacedIds.has(id) && state.itemMetaLookup.has(id),
    state,
  );
}

/** Stateful: the IDs of an item it accepts count as taken for the next ones. */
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
    const model = modelLookup.get(parentValue);
    const meta = metaLookup.get(parentValue);
    if (model === undefined || meta == null) {
      continue;
    }
    const expandable = deriveExpandable(model, state.itemCollection);
    if (meta.expandable !== expandable) {
      if (!copied) {
        metaLookup = copyLookup(metaLookup);
        copied = true;
      }
      metaLookup.set(parentValue, { ...meta, expandable });
    }
  }
  return copied ? { ...lookups, itemMetaLookup: metaLookup } : lookups;
}

function cascadeResolvedDisabled(
  metaLookup: TreeItemKeyed<TreeItemMeta>,
  childrenLookup: ReadonlyMap<TreeItemValue | null, readonly TreeItemValue[]>,
  itemValue: TreeItemValue,
  parentResolvedDisabled: boolean,
): void {
  const pending = [{ itemValue, parentResolvedDisabled }];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const childValue of childrenLookup.get(current.itemValue) ?? EMPTY_ARRAY) {
      const meta = metaLookup.get(childValue);
      if (!meta) {
        continue;
      }
      const resolvedDisabled = meta.disabled || current.parentResolvedDisabled;
      if (meta.resolvedDisabled !== resolvedDisabled) {
        metaLookup.set(childValue, { ...meta, resolvedDisabled });
        pending.push({ itemValue: childValue, parentResolvedDisabled: resolvedDisabled });
      }
    }
  }
}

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
    const meta = state.itemMetaLookup.get(itemValue);
    if (!meta) {
      continue;
    }
    affectedParentIds.add(meta.parentValue);
    remove(itemValue);
    forEachDescendant(state.itemOrderedChildValuesLookup, itemValue, remove);
  }

  const lookups = cloneItemsState(state);
  for (const id of allIdsToRemove) {
    lookups.itemModelLookup.delete(id);
    lookups.itemMetaLookup.delete(id);
    lookups.itemOrderedChildValuesLookup.delete(id);
  }

  for (const parentValue of affectedParentIds) {
    // A parent removed along with its child has no lookup entries left to update.
    if (parentValue != null && allIdsToRemove.has(parentValue)) {
      affectedParentIds.delete(parentValue);
      continue;
    }
    const oldChildren = state.itemOrderedChildValuesLookup.get(parentValue);
    if (!oldChildren) {
      continue;
    }
    lookups.itemOrderedChildValuesLookup.set(
      parentValue,
      oldChildren.filter((id) => !allIdsToRemove.has(id)),
    );
  }

  return { lookups, removedValues: allIdsToRemove, parentValues: affectedParentIds };
}

function addItemsToLookups<TItem>(
  items: readonly TItem[],
  parentValue: TreeItemValue | null,
  insertIndex: number,
  lookups: TreeItemsState<TItem>,
  state: TreeState<TItem>,
): void {
  const parentMeta = parentValue != null ? state.itemMetaLookup.get(parentValue) : null;

  // `populateLookups` replaces the parent's children with the new items, so
  // the existing siblings are read first and the new ids inserted among them.
  const siblingIds = lookups.itemOrderedChildValuesLookup.get(parentValue) ?? EMPTY_ARRAY;
  const newChildIds = populateLookups(
    items,
    parentValue,
    parentMeta ? parentMeta.level + 1 : 1,
    parentMeta?.resolvedDisabled ?? false,
    state.itemCollection,
    lookups,
  ).childValues;
  if (siblingIds.length > 0) {
    lookups.itemOrderedChildValuesLookup.set(
      parentValue,
      insertAt(siblingIds, insertIndex, newChildIds),
    );
  }
}

function moveItemsInLookups(
  itemValues: TreeItemValue[],
  newParentId: TreeItemValue | null,
  newIndex: number,
  state: TreeState,
): { lookups: Partial<TreeItemsState>; parentValues: Set<TreeItemValue | null> } {
  const newParentMeta = newParentId != null ? state.itemMetaLookup.get(newParentId) : null;
  const newLevel = newParentMeta ? newParentMeta.level + 1 : 1;

  const staysUnderSameParent = itemValues.every(
    (id) => state.itemMetaLookup.get(id)?.parentValue === newParentId,
  );
  const itemMetaLookup = staysUnderSameParent
    ? state.itemMetaLookup
    : copyLookup(state.itemMetaLookup);
  const itemOrderedChildValuesLookup = copyLookup(state.itemOrderedChildValuesLookup);

  const affectedOldParentIds = new Set<TreeItemValue | null>();
  const itemIdSet = new Set(itemValues);

  for (const id of itemValues) {
    const meta = state.itemMetaLookup.get(id);
    if (meta) {
      affectedOldParentIds.add(meta.parentValue);
    }
  }

  for (const parentValue of affectedOldParentIds) {
    const oldChildren = itemOrderedChildValuesLookup.get(parentValue) ?? [];
    itemOrderedChildValuesLookup.set(
      parentValue,
      oldChildren.filter((id) => !itemIdSet.has(id)),
    );
  }

  const currentNewParentChildren = itemOrderedChildValuesLookup.get(newParentId) ?? [];
  itemOrderedChildValuesLookup.set(
    newParentId,
    insertAt(currentNewParentChildren, newIndex, itemValues),
  );

  if (!staysUnderSameParent) {
    const newParentResolvedDisabled = newParentMeta?.resolvedDisabled ?? false;

    const pending = itemValues.map((id) => ({
      id,
      parentValue: newParentId,
      level: newLevel,
      parentResolvedDisabled: newParentResolvedDisabled,
    }));
    while (pending.length > 0) {
      const current = pending.pop()!;
      const oldMeta = itemMetaLookup.get(current.id);
      if (!oldMeta) {
        continue;
      }
      const resolvedDisabled = oldMeta.disabled || current.parentResolvedDisabled;
      itemMetaLookup.set(current.id, {
        ...oldMeta,
        parentValue: current.parentValue,
        level: current.level,
        resolvedDisabled,
      });
      for (const childValue of itemOrderedChildValuesLookup.get(current.id) ?? EMPTY_ARRAY) {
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
 * Reads the ancestor path from `state`, so `items` must keep the target's ancestors where `state`
 * has them.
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
 * The metadata of rebuilt ancestors is derived again too, since an accessor can read the children,
 * such as a label with a child count.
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
    itemModelLookup.set(itemValue, model);
    const meta = itemMetaLookup.get(itemValue);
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
        ? (itemMetaLookup.get(meta.parentValue)?.resolvedDisabled ?? false)
        : false;
    const resolvedDisabled = disabled || parentResolvedDisabled;
    itemMetaLookup.set(itemValue, { ...meta, label, disabled, resolvedDisabled, selectable });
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

/** Unlike a spread into `splice()`, it accepts more values than a call accepts arguments. */
export function insertAt<T>(array: readonly T[], index: number, values: readonly T[]): T[] {
  return array.slice(0, index).concat(values, array.slice(index));
}
