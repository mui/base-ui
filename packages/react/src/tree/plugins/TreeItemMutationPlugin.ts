import { warn } from '@base-ui/utils/warn';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type {
  TreeItemValue,
  TreeRootItemsChangeEventReason,
  TreeMultiple,
  TreeState,
  TreeItemTransaction,
  TreeItemLookupKey,
  TreeItemsState,
} from '../store/types';
import type { InternalTreeItemCollection } from '../items/itemCollection';

import type { TreeStore } from '../store/TreeStore';
import { EMPTY_SET, normalizeSelectedItems, selectors } from '../store/selectors';
import { buildItemsState, getChangedParentKeys } from '../store/itemIndex';
import type { TreeItemsEdit } from '../store/itemIndex';
import { getTransactionEdit, recordItemsTransaction } from '../store/itemsTransaction';
import type { TreeItemsOperation } from '../store/itemsTransaction';
import { TreeItemsProposals } from '../store/itemsProposals';
import { canPropagate, reconcileCheckboxSelection } from '../store/checkboxHierarchy';
import { areItemModelsEquivalent } from '../utils/areItemModelsEquivalent';

export class TreeItemMutationPlugin<TItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /** The changes proposed to a parent that controls `items`. */
  private proposals = new TreeItemsProposals<TItem>((items, expected) =>
    this.matchesItemModels(items, expected),
  );

  /**
   * The lookups `prepareItemsState` returned last, with the items and collection they
   * describe. Only kept while `items` is controlled: nothing reuses them otherwise, and
   * they would keep the items an uncontrolled tree removed since in memory.
   */
  declare private prepared: {
    items: readonly TItem[];
    itemCollection: InternalTreeItemCollection<TItem>;
    state: TreeItemsState<TItem>;
  } | null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    const state = store.state;
    // The lookups the store was created with, which the root prepares on its first render.
    this.prepared = selectors.isItemsControlled(state)
      ? {
          items: state.items,
          itemCollection: state.itemCollection,
          state: {
            itemModelLookup: state.itemModelLookup,
            itemMetaLookup: state.itemMetaLookup,
            itemOrderedChildValuesLookup: state.itemOrderedChildValuesLookup,
          },
        }
      : null;
  }

  private getMutationState(): TreeState<TItem> {
    if (this.proposals.isStale()) {
      // The store already holds the rendered items, so none of their children is new.
      this.acceptControlledItems(
        this.store.state.items,
        this.store.state.itemOrderedChildValuesLookup,
      );
    }
    return this.proposals.baseState ?? this.store.state;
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
    const state = this.getMutationState();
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
    const previouslyHeld = this.heldTransactions;
    const held: Array<() => void> = [];
    this.heldTransactions = held;
    let committed = false;
    try {
      committed = edit != null && this.applyEdit(state, edit, REASONS.imperativeAction);
      if (committed) {
        this.lastTransactionTime = performance.now();
      }
    } finally {
      this.heldTransactions = previouslyHeld;
      held.forEach((run) => run());
    }
    return Promise.resolve(committed);
  }

  /**
   * Commits an items state and what follows from it, in the order the plugins
   * rely on: drops the removed items from the expansion and the selection, writes
   * the state, reports the pruned models, then applies checkbox propagation again
   * around the parents whose children changed, from `previousChildren`, the
   * children before the change.
   *
   * `focusedItemValue` deliberately keeps pointing at a removed item. The
   * focus-recovery subscriber (see `TreeInteractionPlugin.setupFocusRecovery`)
   * needs it to work out which neighbour to move to, and clears it itself when
   * there is none. Clearing it here ran first and left focus on `<body>`.
   */
  private commitItemsState(
    nextState: TreeState<TItem>,
    removedValues: ReadonlySet<TreeItemValue> | undefined,
    changedParentKeys: ReadonlySet<TreeItemLookupKey>,
    previousChildren: TreeState['itemOrderedChildValuesLookup'],
  ): void {
    const expansion = removedValues?.size
      ? this.store.expansion.value.prune(removedValues, nextState)
      : null;
    const selection = removedValues?.size
      ? this.store.selection.value.prune(removedValues, nextState)
      : null;
    const updates = { ...expansion?.updates, ...selection?.updates };
    if (nextState !== this.store.state || Object.keys(updates).length > 0) {
      this.store.setState({ ...nextState, ...updates });
    }
    expansion?.dispatch();
    selection?.dispatch();
    if (changedParentKeys.size === 0) {
      return;
    }
    // Read after the dispatches, which a controlled parent can answer. A controlled selection
    // can still hold the removed items, which the selection doesn't report.
    const { state } = this.store;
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

  /**
   * @internal Whether controlled items hold the content a proposal described. An
   * equivalent copy counts; the same ids with other labels or data do not.
   */
  public matchesItemModels = (items: readonly TItem[], expected: readonly TItem[]): boolean =>
    areItemModelsEquivalent(items, expected, this.store.state.itemCollection);

  public actions = {
    applyTransaction: this.applyTransaction,
    flushTransactions: this.flushTransactions,
  };

  /**
   * @internal The lookups of `items` read with `itemCollection`. The root prepares
   * them as it renders controlled items, so that its rows render them in the same
   * commit, and the store installs the same lookups when it syncs.
   */
  public prepareItemsState(
    items: readonly TItem[],
    itemCollection: InternalTreeItemCollection<TItem>,
  ): TreeItemsState<TItem> {
    const prepared = this.prepared;
    if (
      prepared != null &&
      prepared.items === items &&
      prepared.itemCollection === itemCollection
    ) {
      return prepared.state;
    }
    const state =
      this.proposals.getPreparedItemsState(items, this.store.state, itemCollection) ??
      buildItemsState(items, itemCollection);
    this.prepared = selectors.isItemsControlled(this.store.state)
      ? { items, itemCollection, state }
      : null;
    return state;
  }

  /**
   * @internal Installs an `items` value this plugin did not commit, along with
   * its lookups, then settles the controlled proposals against it.
   */
  public syncItems(items: readonly TItem[]): void {
    const previousChildren = this.store.state.itemOrderedChildValuesLookup;
    this.store.update({
      items,
      ...this.prepareItemsState(items, this.store.state.itemCollection),
    });
    this.acceptControlledItems(items, previousChildren);
  }

  /**
   * Settles the controlled proposals against rendered `items`, pruning what the accepted one
   * removed. `previousChildren` are the children before the store installed `items`.
   */
  private acceptControlledItems(
    items: readonly TItem[],
    previousChildren: TreeState['itemOrderedChildValuesLookup'],
  ): void {
    const acceptance = this.proposals.accept(items);
    if (acceptance == null) {
      return;
    }
    // A later proposal in the chain may have added back an item an earlier one
    // removed, and that item stays selected and expanded.
    const removedValues = new Set(acceptance.removedValues);
    for (const id of removedValues) {
      if (selectors.itemMeta(this.store.state, id) != null) {
        removedValues.delete(id);
      }
    }
    // Against the current state: selection or expansion may have changed while
    // the parent was deciding.
    this.commitItemsState(
      this.store.state,
      removedValues,
      acceptance.changedParentKeys,
      previousChildren,
    );
  }

  /**
   * Whether the selection reconcile after an items change can act: it only adds
   * items next to selected ones, following checkbox propagation.
   */
  private canReconcileSelection(itemsControlled: boolean): boolean {
    // The selection can change while a controlled parent decides on the items.
    const { state } = this.store;
    return (
      canPropagate(state.checkboxSelectionPropagation) &&
      (itemsControlled || normalizeSelectedItems(state.selectedValue).length > 0)
    );
  }

  /**
   * Fire `onItemsChange`, check cancellation, and commit an edit of `state`, or
   * propose it to a controlled parent. Returns `false` when the change is
   * canceled or dropped.
   */
  private applyEdit(
    state: TreeState<TItem>,
    edit: TreeItemsEdit<TItem>,
    reason: TreeRootItemsChangeEventReason,
  ): boolean {
    const { items: newItems, lookups: lookupUpdates, removedValues } = edit;
    const hierarchy = lookupUpdates.itemOrderedChildValuesLookup;
    const itemsControlled = selectors.isItemsControlled(this.store.state);

    if (itemsControlled && !this.store.state.hasItemsChangeHandler) {
      if (process.env.NODE_ENV !== 'production') {
        warn(
          'a component with a controlled `items` prop tried to change its items, ' +
            'but no `onItemsChange` handler is set, so the change is dropped and the hierarchy ' +
            'stays as rendered. Handle `onItemsChange` and pass the new items back through ' +
            '`items`, or use `defaultItems` to let the component own them.',
        );
      }
      return false;
    }

    const details = createChangeEventDetails(reason, undefined, undefined, {
      changes: edit.changes,
    });
    const { items: itemsBeforeNotify, itemOrderedChildValuesLookup: childrenBeforeNotify } =
      this.store.state;
    const base = this.proposals.latest;
    const notified = this.proposals.notify(newItems, () => {
      // A copy, so a handler that sorts it in place doesn't reorder the items the tree keeps.
      this.store.context.onItemsChange?.([...newItems], details);
      return !details.isCanceled;
    });
    if (!notified) {
      return false;
    }
    // `onItemsChange` committed other changes, with `flushTransactions()`, which
    // changed the hierarchy this one was built on: committing would overwrite them,
    // such as by putting back a removed parent.
    if (!itemsControlled && this.store.state.items !== state.items) {
      return false;
    }

    // Selection follows the hierarchy, which an edit that only replaces item
    // models leaves as is. Read after `onItemsChange`, which can change the selection.
    const changedParentKeys =
      hierarchy != null && this.canReconcileSelection(itemsControlled)
        ? getChangedParentKeys(state.itemOrderedChildValuesLookup, hierarchy)
        : EMPTY_SET;

    // Controlled `items`: the parent owns the model. Committing it here as well
    // would move the tree even when the parent kept the same prop — the classic
    // controlled-component drift. The lookups go with it: they describe
    // `newItems`, so applying them against unchanged `items` would leave the
    // tree rendering a structure its own model does not have. If the parent
    // *does* feed `newItems` back, `syncItems` can install the prepared lookups
    // only after checking that their source lookups and accessors are still
    // current.
    //
    // Selection and expansion pruning waits for the same acceptance: applying it
    // here would leave a still-rendered controlled item deselected or collapsed
    // merely because the parent ignored `onItemsChange`.
    if (itemsControlled) {
      this.proposals.propose({
        base,
        items: newItems,
        state: { ...state, items: newItems, ...lookupUpdates },
        baseItemsState: this.store.state,
        removedValues,
        changedParentKeys,
      });
      // A `flushSync` parent already answered from `onItemsChange`.
      if (this.store.state.items !== itemsBeforeNotify) {
        this.acceptControlledItems(this.store.state.items, childrenBeforeNotify);
      }
      return true;
    }

    this.commitItemsState(
      { ...this.store.state, items: newItems, ...lookupUpdates },
      removedValues,
      changedParentKeys,
      this.store.state.itemOrderedChildValuesLookup,
    );
    return true;
  }
}
