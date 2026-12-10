import { clamp } from '@base-ui/utils/clamp';
import { warn } from '@base-ui/utils/warn';
import type {
  TreeItemValue,
  TreeItemPosition,
  TreeItemDestination,
  TreeItemChange,
  TreeItemTransaction,
  TreeState,
} from './types';
import { selectors } from './selectors';
import { getItemKey } from '../utils/itemKey';
import {
  createInsertableItemFilter,
  getInsertionEdit,
  withDraftLookups,
  withoutDuplicateItems,
  getItemReplacementEdit,
  getItemsReplacementEdit,
  getMoveEdit,
  getRemovalEdit,
  getReorderEdit,
  insertAt,
} from './itemIndex';
import type { TreeItemsEdit } from './itemIndex';

/**
 * An operation of an items change. The ID of an inserted item is read when the
 * operation is recorded.
 */
export type TreeItemsOperation<TItem> =
  | {
      type: 'add' | 'set';
      itemValue: TreeItemValue;
      item: TItem;
      position: TreeItemPosition | undefined;
    }
  | { type: 'update'; itemValue: TreeItemValue; patch: Partial<TItem> }
  | { type: 'move'; itemValues: readonly TreeItemValue[]; position: TreeItemPosition }
  | { type: 'remove'; itemValue: TreeItemValue };

/**
 * Calls `callback` with a transaction and returns the operations it recorded, in call order.
 */
export function recordItemsTransaction<TItem>(
  callback: (transaction: TreeItemTransaction<TItem>) => void,
  itemToValue: (item: TItem) => TreeItemValue,
): TreeItemsOperation<TItem>[] {
  const operations: TreeItemsOperation<TItem>[] = [];
  let recording = true;

  const record = (createOperation: () => TreeItemsOperation<TItem>) => {
    if (!recording) {
      throw new Error(
        'Base UI: An items transaction was used after its callback returned. ' +
          'The transaction is applied when the callback returns, so this change would be lost. ' +
          'Record every change synchronously within the callback, and apply a new transaction for changes that come later.',
      );
    }
    operations.push(createOperation());
  };

  const transaction: TreeItemTransaction<TItem> = {
    add: (item, position) =>
      record(() => ({ type: 'add', itemValue: itemToValue(item), item, position })),
    set: (item, position) =>
      record(() => ({ type: 'set', itemValue: itemToValue(item), item, position })),
    update: (itemValue, patch) => record(() => ({ type: 'update', itemValue, patch })),
    // An array rather than an iterable, since a string ID is iterable too.
    move: (itemValues, position) =>
      record(() => ({
        type: 'move',
        itemValues: typeof itemValues === 'object' ? itemValues.slice() : [itemValues],
        position,
      })),
    remove: (itemValue) => record(() => ({ type: 'remove', itemValue })),
  };

  try {
    callback(transaction);
  } finally {
    recording = false;
  }

  return operations;
}

export interface TreeTransactionResult<TItem> {
  /** The items change, or `null` when no operation changed anything. */
  edit: TreeItemsEdit<TItem> | null;
}

/**
 * Applies the operations of a transaction to `state`, in order, as a single edit.
 * Each operation applies to the items as the previous ones left them.
 */
export function getTransactionEdit<TItem>(
  state: TreeState<TItem>,
  operations: readonly TreeItemsOperation<TItem>[],
): TreeTransactionResult<TItem> {
  return withDraftLookups(() => applyOperations(withoutDuplicateItems(state), operations));
}

function applyOperations<TItem>(
  state: TreeState<TItem>,
  operations: readonly TreeItemsOperation<TItem>[],
): TreeTransactionResult<TItem> {
  let next = state;
  const changes: TreeItemChange<TItem>[] = [];
  const removedValues = new Set<TreeItemValue>();
  for (let index = 0; index < operations.length;) {
    // Each edit copies the items and the children lists it changes, so consecutive
    // insertions next to each other, removals, replacements, and moves within a
    // parent are applied as one.
    const run = getRunEdit(next, operations, index);
    const edit = run?.edit ?? getOperationEdit(next, operations[index]);
    const end = index + (run?.length ?? 1);
    for (; index < end; index += 1) {
      const operation = operations[index];
      // An unknown ID may still be selected or expanded: a transaction that
      // changes the tree drops it from both.
      if (operation.type === 'remove' && selectors.itemMeta(next, operation.itemValue) == null) {
        removedValues.add(operation.itemValue);
      }
    }
    if (edit == null || edit.items === next.items) {
      continue;
    }
    next = { ...next, items: edit.items, ...edit.lookups };
    changes.push(...edit.changes);
    edit.removedValues?.forEach((id) => removedValues.add(id));
  }
  if (next === state) {
    return { edit: null };
  }

  // An item removed and added again is the same item, so it stays selected and expanded.
  for (const id of removedValues) {
    if (selectors.itemMeta(next, id) != null) {
      removedValues.delete(id);
    }
  }

  const { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup } = next;
  return {
    edit: {
      items: next.items,
      lookups: { itemModelLookup, itemMetaLookup, itemOrderedChildValuesLookup },
      changes,
      removedValues,
    },
  };
}

/**
 * The edit of the operations from `start` that apply as one: removals in a row,
 * model replacements in a row, moves in a row within one parent, or insertions
 * in a row that each land right after the previous one. Returns
 * `null` for a single operation, or a run that skips an item, which then applies
 * one operation at a time.
 */
function getRunEdit<TItem>(
  state: TreeState<TItem>,
  operations: readonly TreeItemsOperation<TItem>[],
  start: number,
): { edit: TreeItemsEdit<TItem> | null; length: number } | null {
  const first = operations[start];
  if (first.type === 'remove') {
    // Unknown IDs edit nothing; `applyOperations` handles them.
    const itemValues = new Set<TreeItemValue>();
    let end = start;
    for (; end < operations.length; end += 1) {
      const operation = operations[end];
      if (operation.type !== 'remove') {
        break;
      }
      if (selectors.itemMeta(state, operation.itemValue) != null) {
        itemValues.add(operation.itemValue);
      }
    }
    if (end - start === 1) {
      return null;
    }
    return {
      edit: itemValues.size > 0 ? getRemovalEdit(state, itemValues) : null,
      length: end - start,
    };
  }

  if (
    (first.type === 'update' || first.type === 'set') &&
    selectors.itemMeta(state, first.itemValue) != null
  ) {
    return getReplacementRunEdit(state, operations, start);
  }

  if (first.type === 'move') {
    return getMoveRunEdit(state, operations, start);
  }

  // A run stops before an item with a duplicate ID, which then applies on its own and warns.
  const isInsertable = createInsertableItemFilter(
    (id) => selectors.itemMeta(state, id) != null,
    state,
  );
  if (!isInsertion(state, first) || !isInsertable(first.item)) {
    return null;
  }
  const destination = resolvePosition(state, first.position);
  if (destination == null) {
    return null;
  }
  const childCount = selectors.itemOrderedChildValues(state, destination.parentValue).length;
  const items = [first.item];
  for (let index = start + 1; index < operations.length; index += 1) {
    const operation = operations[index];
    const previous = operations[index - 1] as typeof first;
    if (
      !isInsertion(state, operation) ||
      !continuesInsertion(
        state,
        operation.position,
        destination,
        childCount,
        items.length,
        previous,
      ) ||
      !isInsertable(operation.item)
    ) {
      break;
    }
    items.push(operation.item);
  }
  if (items.length === 1) {
    return null;
  }
  return {
    edit: getInsertionEdit(state, items, destination),
    length: items.length,
  };
}

/**
 * The edit of the `update` and `set` operations from `start` that replace models
 * of items the tree has, keeping their IDs and children. The run stops before an
 * operation on an ancestor of an item it replaces, which would rebuild the
 * ancestor from the children it had before the run.
 */
function getReplacementRunEdit<TItem>(
  state: TreeState<TItem>,
  operations: readonly TreeItemsOperation<TItem>[],
  start: number,
): { edit: TreeItemsEdit<TItem> | null; length: number } | null {
  const { itemToValue, itemToChildren } = state.itemCollection;
  const replacements = new Map<string, { itemValue: TreeItemValue; item: TItem }>();
  const ancestorKeys = new Set<string>();
  const changes: TreeItemChange<TItem>[] = [];
  let end = start;
  for (; end < operations.length; end += 1) {
    const operation = operations[end];
    if (operation.type !== 'update' && operation.type !== 'set') {
      break;
    }
    const { itemValue } = operation;
    const key = getItemKey(itemValue);
    const current = replacements.get(key)?.item ?? selectors.itemModel(state, itemValue);
    if (current === undefined || ancestorKeys.has(key)) {
      break;
    }
    let item: TItem;
    if (operation.type === 'update') {
      if (isNoopPatch(current, operation.patch)) {
        continue;
      }
      item = { ...current, ...operation.patch };
    } else if (current === operation.item) {
      continue;
    } else {
      item = operation.item;
    }
    // An operation that changes the ID or the children applies on its own.
    if (itemToValue(item) !== itemValue || itemToChildren(item) !== itemToChildren(current)) {
      break;
    }
    replacements.set(key, { itemValue, item });
    changes.push({ type: 'update', itemValue, item });
    for (
      let parentValue = selectors.itemParentValue(state, itemValue);
      parentValue != null && !ancestorKeys.has(getItemKey(parentValue));
      parentValue = selectors.itemParentValue(state, parentValue)
    ) {
      ancestorKeys.add(getItemKey(parentValue));
    }
  }
  if (end - start < 2) {
    return null;
  }
  if (replacements.size === 0) {
    return { edit: null, length: end - start };
  }
  const edit = getItemsReplacementEdit(state, replacements, changes);
  return edit == null ? null : { edit, length: end - start };
}

/**
 * The edit of the `move` operations from `start` that reorder the children of
 * one parent, applied to a copy of its list of children. The run stops before a
 * move that places items elsewhere or takes one from another parent.
 */
function getMoveRunEdit<TItem>(
  state: TreeState<TItem>,
  operations: readonly TreeItemsOperation<TItem>[],
  start: number,
): { edit: TreeItemsEdit<TItem> | null; length: number } | null {
  const first = operations[start] as Extract<TreeItemsOperation<TItem>, { type: 'move' }>;
  const destination = resolvePosition(state, first.position);
  if (destination == null) {
    return null;
  }
  const { parentValue } = destination;
  // The parent of each item stays the same along the run, but not its index.
  let childValues = selectors.itemOrderedChildValues(state, parentValue).slice();
  // Items the index skipped for repeating an ID stay among the models, and the
  // run rebuilds the models from the IDs, so the moves apply one at a time.
  const models =
    parentValue == null
      ? state.items
      : state.itemCollection.itemToChildren(selectors.itemModel(state, parentValue)!);
  if (models?.length !== childValues.length) {
    return null;
  }
  const changes: TreeItemChange<TItem>[] = [];
  let end = start;
  for (; end < operations.length; end += 1) {
    const operation = operations[end];
    if (operation.type !== 'move') {
      break;
    }
    const index = resolveIndexAmongChildren(state, operation.position, parentValue, childValues);
    const positions =
      index == null
        ? null
        : getChildPositions(state, operation.itemValues, parentValue, childValues);
    if (index == null || positions == null) {
      break;
    }
    // As in `getMoveEdit`: the removal of the moved items before the target shifts it down.
    let adjustedIndex = index;
    for (const position of positions) {
      if (position < index) {
        adjustedIndex -= 1;
      }
    }
    if (positions.every((position, offset) => position === adjustedIndex + offset)) {
      continue;
    }
    const movedIds: TreeItemValue[] = [];
    for (const position of positions) {
      movedIds.push(childValues[position]);
    }
    if (movedIds.length === 1) {
      childValues.splice(positions[0], 1);
      childValues.splice(adjustedIndex, 0, movedIds[0]);
    } else {
      const movedIdSet = new Set(movedIds);
      childValues = insertAt(
        childValues.filter((id) => !movedIdSet.has(id)),
        adjustedIndex,
        movedIds,
      );
    }
    changes.push({ type: 'move', itemValues: movedIds, parentValue, index: adjustedIndex });
  }
  if (end - start < 2) {
    return null;
  }
  return {
    edit: changes.length === 0 ? null : getReorderEdit(state, parentValue, childValues, changes),
    length: end - start,
  };
}

/**
 * The index a position points to among `childValues`, the children of `parentValue`,
 * or `null` when it points to another parent or to an item the tree doesn't have.
 */
function resolveIndexAmongChildren(
  state: TreeState,
  position: TreeItemPosition | undefined,
  parentValue: TreeItemValue | null,
  childValues: readonly TreeItemValue[],
): number | null {
  if (position == null) {
    return parentValue === null ? childValues.length : null;
  }
  if ('parentValue' in position) {
    if (position.parentValue !== parentValue) {
      return null;
    }
    return clamp(Math.trunc(position.index ?? childValues.length) || 0, 0, childValues.length);
  }
  const before = 'before' in position;
  const referenceId = before ? position.before : position.after;
  const meta = selectors.itemMeta(state, referenceId);
  if (meta == null || meta.parentValue !== parentValue) {
    return null;
  }
  return childValues.indexOf(referenceId) + (before ? 0 : 1);
}

/**
 * The positions among `childValues`, in order, of the items with the given values, or
 * `null` when one of them isn't a child of `parentValue`. Unknown values are skipped.
 */
function getChildPositions(
  state: TreeState,
  itemValues: readonly TreeItemValue[],
  parentValue: TreeItemValue | null,
  childValues: readonly TreeItemValue[],
): number[] | null {
  const movedIds = new Set<TreeItemValue>();
  for (const itemValue of itemValues) {
    const meta = selectors.itemMeta(state, itemValue);
    if (meta == null) {
      continue;
    }
    if (meta.parentValue !== parentValue) {
      return null;
    }
    movedIds.add(itemValue);
  }
  if (movedIds.size <= 1) {
    return Array.from(movedIds, (itemValue) => childValues.indexOf(itemValue));
  }
  const positions: number[] = [];
  childValues.forEach((itemValue, position) => {
    if (movedIds.has(itemValue)) {
      positions.push(position);
    }
  });
  return positions;
}

/** Whether a patch leaves every field of `current` as it is. Symbol keys count too, as the spread copies them. */
function isNoopPatch<TItem>(current: TItem, patch: Partial<TItem>): boolean {
  return Reflect.ownKeys(patch).every(
    (key) =>
      !Object.prototype.propertyIsEnumerable.call(patch, key) ||
      Object.is(current[key as keyof TItem], patch[key as keyof TItem]),
  );
}

function isInsertion<TItem>(
  state: TreeState<TItem>,
  operation: TreeItemsOperation<TItem>,
): operation is Extract<TreeItemsOperation<TItem>, { type: 'add' | 'set' }> {
  return (
    (operation.type === 'add' || operation.type === 'set') &&
    selectors.itemMeta(state, operation.itemValue) == null
  );
}

/**
 * Whether an insertion lands right after the `offset` items a run inserts at
 * `destination`, where the parent had `childCount` children before the run.
 */
function continuesInsertion(
  state: TreeState,
  position: TreeItemPosition | undefined,
  destination: TreeItemDestination,
  childCount: number,
  offset: number,
  previous: { itemValue: TreeItemValue },
): boolean {
  const index = destination.index + offset;
  if (position == null || 'parentValue' in position) {
    const parentValue = position == null ? null : position.parentValue;
    const count = childCount + offset;
    return (
      parentValue === destination.parentValue &&
      clamp(Math.trunc(position?.index ?? count) || 0, 0, count) === index
    );
  }
  if ('after' in position) {
    return position.after === previous.itemValue;
  }
  // The run inserts before this item, which moves along as the run grows.
  const meta = selectors.itemMeta(state, position.before);
  return (
    meta != null &&
    meta.parentValue === destination.parentValue &&
    selectors.itemIndex(state, position.before) === destination.index
  );
}

function getOperationEdit<TItem>(
  state: TreeState<TItem>,
  operation: TreeItemsOperation<TItem>,
): TreeItemsEdit<TItem> | null {
  if (operation.type === 'remove') {
    return selectors.itemMeta(state, operation.itemValue) == null
      ? null
      : getRemovalEdit(state, new Set([operation.itemValue]));
  }

  if (operation.type === 'move') {
    const destination = resolvePosition(state, operation.position, 'move');
    return destination == null
      ? null
      : getMoveEdit(state, operation.itemValues, destination.parentValue, destination.index);
  }

  const current = selectors.itemModel(state, operation.itemValue);
  if (operation.type === 'update') {
    if (current === undefined) {
      if (process.env.NODE_ENV !== 'production') {
        warn(
          `applyTransaction() \`update\` received a patch for the value ${JSON.stringify(operation.itemValue)}, which does not match any item.`,
          'There is no item to merge the patch into, so it was skipped.',
          'Use `add` or `set` to insert the item instead.',
        );
      }
      return null;
    }
    const { patch } = operation;
    // A patch that changes no field leaves the model as it is, so it doesn't notify.
    if (isNoopPatch(current, patch)) {
      return null;
    }
    return getReplacement(state, operation.itemValue, { ...current, ...patch });
  }

  if (current === undefined) {
    const destination = resolvePosition(state, operation.position, operation.type);
    const edit =
      destination == null ? null : getInsertionEdit(state, [operation.item], destination);
    if (destination != null && edit == null && process.env.NODE_ENV !== 'production') {
      warn(
        `applyTransaction() \`${operation.type}\` received an item with value ${JSON.stringify(operation.itemValue)} whose descendants repeat a value.`,
        'Inserting it would duplicate the value, so the item was skipped.',
        'Give every descendant a value the tree does not have yet.',
      );
    }
    return edit;
  }

  if (operation.type === 'add') {
    if (process.env.NODE_ENV !== 'production') {
      warn(
        `applyTransaction() \`add\` received an item with value ${JSON.stringify(operation.itemValue)}, which already exists.`,
        'Inserting it would duplicate the value, so the item was skipped.',
        'Use `set` to replace the item wholesale, or `update` to merge fields into it.',
      );
    }
    return null;
  }

  // The tree already holds this model, so sending it again changes nothing.
  return current === operation.item
    ? null
    : getReplacement(state, operation.itemValue, operation.item);
}

function getReplacement<TItem>(
  state: TreeState<TItem>,
  itemValue: TreeItemValue,
  item: TItem,
): TreeItemsEdit<TItem> | null {
  const newValue = state.itemCollection.itemToValue(item);
  if (newValue !== itemValue) {
    if (process.env.NODE_ENV !== 'production') {
      warn(
        `applyTransaction() changed the value of an item from ${JSON.stringify(itemValue)} to ${JSON.stringify(newValue)}.`,
        'The item would stay stored under its previous value, so the change was skipped.',
        'Remove the item and `add` it with the new value instead.',
      );
    }
    return null;
  }
  const edit = getItemReplacementEdit(state, itemValue, item);
  if (edit == null && process.env.NODE_ENV !== 'production') {
    warn(
      `applyTransaction() received children for the item with value ${JSON.stringify(itemValue)} that repeat a value.`,
      'Replacing its children would duplicate the value, so the change was skipped.',
      'Give every child a value the tree does not have outside the item.',
    );
  }
  return edit;
}

/**
 * The destination a position points to, or `null` when it references an item the tree doesn't have.
 * Unlike a data grid, which can append a row whose reference is unknown, this skips the operation:
 * in a tree the end of the root is usually the wrong level, and a consumer saving
 * `onItemsChange` would persist the item there.
 */
function resolvePosition(
  state: TreeState,
  position: TreeItemPosition | undefined,
  operation?: string,
): TreeItemDestination | null {
  if (position == null) {
    return { parentValue: null, index: selectors.itemOrderedChildValues(state, null).length };
  }
  let referenceId: TreeItemValue | null;
  let destination: TreeItemDestination | null = null;
  if ('parentValue' in position) {
    referenceId = position.parentValue;
    if (referenceId === null || selectors.itemMeta(state, referenceId) != null) {
      const childCount = selectors.itemOrderedChildValues(state, referenceId).length;
      destination = {
        parentValue: referenceId,
        index: clamp(Math.trunc(position.index ?? childCount) || 0, 0, childCount),
      };
    }
  } else {
    const before = 'before' in position;
    referenceId = before ? position.before : position.after;
    const meta = selectors.itemMeta(state, referenceId);
    if (meta != null) {
      destination = {
        parentValue: meta.parentValue,
        index: selectors.itemIndex(state, referenceId) + (before ? 0 : 1),
      };
    }
  }
  if (destination == null && operation != null && process.env.NODE_ENV !== 'production') {
    warn(
      `applyTransaction() \`${operation}\` received a position next to or under the value ${JSON.stringify(referenceId)}, which does not match any item.`,
      'There is nowhere to place the item, so the operation was skipped.',
      'Pass the value of an existing item, or `parentValue: null` for the root.',
    );
  }
  return destination;
}
