import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { TreeMultiple, TreeState, TreeItemTransaction } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { normalizeSelectedItems, selectors } from '../store/selectors';
import type { TreeItemsEdit } from '../store/itemIndex';
import { getTransactionEdit, recordItemsTransaction } from '../store/itemsTransaction';
import type { TreeItemsOperation } from '../store/itemsTransaction';
import type { TreeItemsEffect } from '../store/itemsSource';
import { canPropagate, reconcileCheckboxSelection } from '../store/checkboxHierarchy';

export class TreeItemMutationPlugin<TItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /** The operations of the throttled transactions waiting for their window to end. */
  private pendingOperations: TreeItemsOperation<TItem>[] = [];

  /** Settle the throttled transactions with the outcome of the batch they joined. */
  private pendingSettlements: Array<{
    resolve: (changed: boolean) => void;
    reject: (error: unknown) => void;
  }> = [];

  /** When the last transaction committed, which starts a `transactionThrottle` window. */
  private lastTransactionTime = -Infinity;

  /**
   * The transactions that `onItemsChange` of an uncontrolled tree starts, held until the
   * change that called it commits. Applied first, they would be built on the items before
   * it, and the change would then be dropped.
   */
  private heldTransactions: Array<() => void> | null = null;

  /**
   * Applies the operations a callback records as a single items change, or adds
   * them to the batch of the current `transactionThrottle` window.
   * With a custom item model, an operation that edits a nested position requires
   * `setChildren` in `Tree.createItems()` to rebuild the ancestors.
   */
  public applyTransaction = (
    callback: (transaction: TreeItemTransaction<TItem>) => void,
  ): Promise<boolean> => {
    // A throttle window turns an error into a rejection, so every error rejects.
    try {
      return this.startTransaction(callback);
    } catch (error) {
      return Promise.reject(error);
    }
  };

  private startTransaction(
    callback: (transaction: TreeItemTransaction<TItem>) => void,
  ): Promise<boolean> {
    // An unmounted tree renders nothing, so a change would only reach `onItemsChange`.
    if (!this.store.mounted) {
      return Promise.resolve(false);
    }
    // Recorded in full before anything is applied, so a callback that throws applies nothing.
    const operations = recordItemsTransaction(
      callback,
      this.store.state.itemCollection.itemToValue,
    );
    if (operations.length === 0) {
      return Promise.resolve(false);
    }
    const held = this.heldTransactions;
    if (held != null && !selectors.isItemsControlled(this.store.state)) {
      return new Promise((resolve, reject) => {
        held.push(() => {
          try {
            resolve(this.scheduleOperations(operations));
          } catch (error) {
            reject(error);
          }
        });
      });
    }
    return this.scheduleOperations(operations);
  }

  /** Commits the operations, or adds them to the batch of the current `transactionThrottle` window. */
  private scheduleOperations(operations: readonly TreeItemsOperation<TItem>[]): Promise<boolean> {
    const remaining = this.getRemainingWindow();
    const opensBatch = this.pendingOperations.length === 0;
    if (opensBatch && remaining <= 0) {
      return this.commitOperations(operations);
    }
    for (const operation of operations) {
      this.pendingOperations.push(operation);
    }
    const settled = new Promise<boolean>((resolve, reject) => {
      this.pendingSettlements.push({ resolve, reject });
    });
    if (remaining <= 0) {
      this.flushTransactions();
    } else if (opensBatch) {
      this.store.timeoutManager.start('transaction-throttle', remaining, this.flushWhenDue);
    }
    return settled;
  }

  private getRemainingWindow(): number {
    return this.store.state.transactionThrottle - (performance.now() - this.lastTransactionTime);
  }

  /** Commits the throttled transactions when their window ends. */
  private flushWhenDue = (): void => {
    const remaining = this.getRemainingWindow();
    if (remaining > 0) {
      this.store.timeoutManager.start('transaction-throttle', remaining, this.flushWhenDue);
    } else {
      this.flushTransactions();
    }
  };

  /** Commits the throttled transactions waiting for their window to end. */
  public flushTransactions = (): void => {
    this.store.timeoutManager.clear('transaction-throttle');
    if (this.pendingOperations.length === 0) {
      return;
    }
    const operations = this.pendingOperations;
    const settlements = this.pendingSettlements;
    this.pendingOperations = [];
    this.pendingSettlements = [];
    let committed: Promise<boolean>;
    try {
      committed = this.commitOperations(operations);
    } catch (error) {
      committed = Promise.reject(error);
    }
    committed.then(
      (changed) => settlements.forEach(({ resolve }) => resolve(changed)),
      (error) => settlements.forEach(({ reject }) => reject(error)),
    );
  };

  /** @internal Drops the throttled transactions of a tree that unmounted. */
  public discardPendingTransactions(): void {
    const settlements = this.pendingSettlements;
    this.pendingOperations = [];
    this.pendingSettlements = [];
    settlements.forEach(({ resolve }) => resolve(false));
  }

  private commitOperations(operations: readonly TreeItemsOperation<TItem>[]): Promise<boolean> {
    const previouslyHeld = this.heldTransactions;
    const held: Array<() => void> = [];
    this.heldTransactions = held;
    let committed = false;
    try {
      committed = this.store.itemsSource.submit(
        (state) => getGroupedTransactionEdit(state, operations),
        this.notifyItemsChange,
      );
      if (committed) {
        this.lastTransactionTime = performance.now();
      }
    } finally {
      this.heldTransactions = previouslyHeld;
      held.forEach((run) => run());
    }
    return Promise.resolve(committed);
  }

  /** Reports an items change to `onItemsChange`. Returns whether it wasn't canceled. */
  private notifyItemsChange = (items: TItem[], edit: TreeItemsEdit<TItem>): boolean => {
    const details = createChangeEventDetails(REASONS.imperativeAction, undefined, undefined, {
      changes: edit.changes,
    });
    this.store.context.onItemsChange?.(items, details);
    return !details.isCanceled;
  };

  /**
   * @internal Applies an items change that took effect, in the order the plugins rely on:
   * drops the removed items from the expansion and the selection, writes the state, reports
   * the pruned models, then applies checkbox propagation again around the parents whose
   * children changed.
   *
   * `focusedItemValue` deliberately keeps pointing at a removed item. The
   * focus-recovery subscriber (see `TreeInteractionPlugin.setupFocusRecovery`)
   * needs it to work out which neighbour to move to, and clears it itself when
   * there is none. Clearing it here ran first and left focus on `<body>`.
   */
  public applyItemsEffect(effect: TreeItemsEffect<TreeState<TItem>>): void {
    const { state: nextState, removedValues, changedParentKeys, previousChildren } = effect;
    const expansion =
      removedValues.size > 0 ? this.store.expansion.value.prune(removedValues, nextState) : null;
    const selection =
      removedValues.size > 0 ? this.store.selection.value.prune(removedValues, nextState) : null;
    const updates = { ...expansion?.updates, ...selection?.updates };
    if (nextState !== this.store.state || Object.keys(updates).length > 0) {
      this.store.setState({ ...nextState, ...updates });
    }
    expansion?.dispatch();
    selection?.dispatch();
    // Read after the dispatches, which a controlled parent can answer. A controlled selection
    // can still hold the removed items, which the selection doesn't report.
    const { state } = this.store;
    if (changedParentKeys.size === 0 || !canPropagate(state.checkboxSelectionPropagation)) {
      return;
    }
    const reconciled = reconcileCheckboxSelection(
      state,
      normalizeSelectedItems(state.selectedValue),
      { previousChildren, changedParentKeys },
      (itemValue) => this.store.items.isCheckboxItem(itemValue),
    );
    if (reconciled != null) {
      this.store.selection.value.adjust(reconciled, createChangeEventDetails(REASONS.none));
    }
  }

  public actions = {
    applyTransaction: this.applyTransaction,
    flushTransactions: this.flushTransactions,
  };
}

/**
 * The edit of a transaction's operations. The top-level items of a grouped tree belong to its
 * groups, so an edit can't add, move, or remove them.
 */
function getGroupedTransactionEdit<TItem>(
  state: TreeState<TItem>,
  operations: readonly TreeItemsOperation<TItem>[],
): TreeItemsEdit<TItem> | null {
  const { edit } = getTransactionEdit(state, operations);
  if (
    edit != null &&
    state.itemCollection.groups !== undefined &&
    !areArraysEqual(
      selectors.itemOrderedChildValues(state, null),
      selectors.itemOrderedChildValues({ ...state, ...edit.lookups }, null),
    )
  ) {
    throw new Error(
      "Base UI: `applyTransaction()` can't add, move, or remove the top-level items of a grouped <Tree.Root>. " +
        "They belong to the groups passed to `Tree.createItems()`, which the tree can't update, " +
        'so the groups would no longer hold its top-level items. ' +
        'Update the groups and pass a new collection to `items` instead. Changes inside an item still apply. ' +
        'See https://base-ui.com/react/components/tree#grouped',
    );
  }
  return edit;
}
