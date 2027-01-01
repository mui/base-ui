import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { TreeMultiple, TreeState, TreeItemTransaction } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { getSelectedValues, selectors } from '../store/selectors';
import type { TreeItemsEdit } from '../store/itemIndex';
import { getTransactionEdit, recordItemsTransaction } from '../store/itemsTransaction';
import type { TreeItemsOperation } from '../store/itemsTransaction';
import type { TreeItemsEffect } from '../store/itemsSource';
import { canPropagate, reconcileCheckboxSelection } from '../store/checkboxHierarchy';

interface PendingTransaction<TItem> {
  operations: TreeItemsOperation<TItem>[];
  resolve: (changed: boolean) => void;
  reject: (error: unknown) => void;
}

export class TreeItemMutationPlugin<TItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  private mounted = false;

  private throttled: PendingTransaction<TItem>[] = [];

  private lastTransactionTime = -Infinity;

  /**
   * The transactions started from `onItemsChange` of an uncontrolled tree, held until that change
   * commits. Applied first, they would be built on the items before it, and it would be dropped.
   */
  private heldTransactions: PendingTransaction<TItem>[] | null = null;

  /** An unmounted tree must settle its queued transactions without notifying the parent. */
  public mount(): () => void {
    this.mounted = true;
    return () => {
      this.mounted = false;
      this.store.timeoutManager.clear('transaction-throttle');
      this.throttled.forEach(({ resolve }) => resolve(false));
      this.throttled = [];
      if (this.heldTransactions != null) {
        this.heldTransactions.forEach(({ resolve }) => resolve(false));
        this.heldTransactions.length = 0;
      }
    };
  }

  public applyTransaction = (
    callback: (transaction: TreeItemTransaction<TItem>) => void,
  ): Promise<boolean> => {
    return new Promise((resolve, reject) => {
      if (!this.mounted) {
        resolve(false);
        return;
      }
      // Record the whole transaction first so a callback that throws applies nothing.
      const operations = recordItemsTransaction(
        callback,
        this.store.state.itemCollection.itemToValue,
      );
      this.scheduleTransaction({ operations, resolve, reject });
    });
  };

  private scheduleTransaction(transaction: PendingTransaction<TItem>): void {
    if (!this.mounted || transaction.operations.length === 0) {
      transaction.resolve(false);
      return;
    }
    if (this.heldTransactions != null && !selectors.isItemsControlled(this.store.state)) {
      this.heldTransactions.push(transaction);
      return;
    }
    const remaining = this.getRemainingWindow();
    this.throttled.push(transaction);
    if (remaining <= 0) {
      this.flushTransactions();
    } else if (this.throttled.length === 1) {
      this.store.timeoutManager.start('transaction-throttle', remaining, this.flushWhenDue);
    }
  }

  private getRemainingWindow(): number {
    return this.store.state.transactionThrottle - (performance.now() - this.lastTransactionTime);
  }

  private flushWhenDue = (): void => {
    const remaining = this.getRemainingWindow();
    if (remaining > 0) {
      this.store.timeoutManager.start('transaction-throttle', remaining, this.flushWhenDue);
    } else {
      this.flushTransactions();
    }
  };

  public flushTransactions = (): void => {
    this.store.timeoutManager.clear('transaction-throttle');
    const batch = this.throttled;
    if (batch.length === 0) {
      return;
    }
    this.throttled = [];
    const previouslyHeld = this.heldTransactions;
    const held: PendingTransaction<TItem>[] = [];
    this.heldTransactions = held;
    try {
      const operations =
        batch.length === 1 ? batch[0].operations : batch.flatMap((tx) => tx.operations);
      const committed = this.store.itemsSource.submit(
        (state) => getGroupedTransactionEdit(state, operations),
        this.notifyItemsChange,
      );
      if (committed) {
        this.lastTransactionTime = performance.now();
      }
      batch.forEach(({ resolve }) => resolve(committed));
    } catch (error) {
      batch.forEach(({ reject }) => reject(error));
    } finally {
      this.heldTransactions = previouslyHeld;
      held.forEach((transaction) => this.scheduleTransaction(transaction));
    }
  };

  private notifyItemsChange = (items: TItem[], edit: TreeItemsEdit<TItem>): boolean => {
    const details = createChangeEventDetails(REASONS.imperativeAction, undefined, undefined, {
      changes: edit.changes,
    });
    this.store.context.onItemsChange?.(items, details);
    return !details.isCanceled;
  };

  /**
   * @internal `focusedItemValue` deliberately keeps pointing at a removed item: the focus-recovery
   * subscriber (see `TreeFocusPlugin.mount`) needs it to find the neighbor to move to, and clears
   * it itself when there is none.
   */
  public applyItemsEffect(effect: TreeItemsEffect<TreeState<TItem>>): void {
    const { state: nextState, removedValues } = effect;
    const expansion = this.store.expansion.value.prune(removedValues, nextState);
    const selection = this.store.selection.value.prune(removedValues, nextState);
    const updates = { ...expansion.updates, ...selection.updates };
    if (nextState !== this.store.state || Object.keys(updates).length > 0) {
      this.store.setState({ ...nextState, ...updates });
    }
    expansion.dispatch();
    selection.dispatch();
    // Read after the dispatches, which a controlled parent can answer. A controlled selection
    // can still hold the removed items, which the selection doesn't report.
    const { state } = this.store;
    if (!canPropagate(state.checkboxSelectionPropagation)) {
      return;
    }
    const reconciled = reconcileCheckboxSelection(
      state,
      getSelectedValues(state),
      effect,
      this.store.rows.getCheckboxPredicateForMutation(),
      // A replacement follows a previously checked branch, even if pruning
      // already dropped the selected item it replaced.
      removedValues.size > 0 ? selectors.selectedValueSet(nextState) : undefined,
    );
    if (reconciled != null) {
      this.store.selection.value.adjust(reconciled);
    }
  }

  public actions = {
    applyTransaction: this.applyTransaction,
    flushTransactions: this.flushTransactions,
  };
}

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
        'The groups would no longer match the top-level items rendered by the tree. ' +
        'Update your data, call `groupBy()` again, and pass the new collection to `items`. ' +
        'See https://base-ui.com/react/components/tree#grouped',
    );
  }
  return edit;
}
