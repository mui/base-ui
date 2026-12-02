import { ReactStore } from '@base-ui/utils/store';
import { EMPTY_ARRAY, EMPTY_OBJECT } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import { TimeoutManager } from '../../internals/TimeoutManager';
import { getItemIdKey } from '../utils/itemIdKey';
import type {
  TreeState,
  TreeStoreContext,
  TreeDefaultItem,
  TreeItemId,
  TreeRootActions,
  TreeMultiple,
  TreeStoreParameters,
} from './types';

import { TreeItemsPlugin } from '../plugins/TreeItemsPlugin';
import { TreeItemMutationPlugin } from '../plugins/TreeItemMutationPlugin';
import { TreeSelectionPlugin } from '../plugins/TreeSelectionPlugin';
import { TreeExpansionPlugin } from '../plugins/TreeExpansionPlugin';
import { TreeInteractionPlugin } from '../plugins/TreeInteractionPlugin';
import type { TreeFilteringPlugin } from '../plugins/TreeFilteringPlugin';
import type { TreeGridPlugin } from '../../tree-grid/plugins/TreeGridPlugin';
import type { TreeStatusPlugin } from '../plugins/TreeStatusPlugin';
import { selectors } from './selectors';
import { buildItemsState } from './itemIndex';

/**
 * How many accessor-driven rebuilds to tolerate before warning. High enough that a
 * handful of legitimate accessor swaps (a filter predicate changing, a locale
 * change) stay quiet; low enough that a per-render inline accessor trips it early.
 */
const ACCESSOR_REBUILD_WARNING_THRESHOLD = 20;

export class TreeStore<
  Multiple extends TreeMultiple | undefined = undefined,
  TItem = TreeDefaultItem,
> extends ReactStore<TreeState<TItem>, TreeStoreContext<TItem>, typeof selectors> {
  public items = new TreeItemsPlugin<TItem>(this);

  public itemMutation = new TreeItemMutationPlugin<TItem>(this);

  public selection = new TreeSelectionPlugin<TItem>(this);

  public expansion = new TreeExpansionPlugin<TItem>(this);

  public interaction = new TreeInteractionPlugin<TItem>(this);

  /** Installed by `Tree.FilterProvider`. */
  public filtering: TreeFilteringPlugin<TItem> | undefined;

  /** Installed by `TreeGrid.Root`. */
  public grid: TreeGridPlugin<TItem> | undefined;

  /** Installed lazily by `Tree.Status` so Root-only bundles exclude it. */
  public status: TreeStatusPlugin | undefined;

  public timeoutManager = new TimeoutManager();

  /**
   * Whether the root is mounted, from its layout effects on, so that `actionsRef` calls
   * see it. Item changes made while it isn't do nothing.
   */
  public mounted = false;

  constructor(parameters: TreeStoreParameters<Multiple, TItem>) {
    const {
      disabled,
      items,
      defaultItems,
      itemCollection,
      expandedItems,
      defaultExpandedItems,
      onExpandedItemsChange,
      selectedItems,
      defaultSelectedItems,
      onSelectedItemsChange,
      multiple,
      expandOnClick,
      checkboxSelectionPropagation,
      itemFocusableWhenDisabled,
      onItemHighlighted,
      direction,
      rootRef,
      onItemsChange,
    } = parameters;

    const initialItems = items ?? defaultItems ?? EMPTY_ARRAY;
    const initialItemsState = buildItemsState(initialItems, itemCollection);
    super(
      {
        disabled,
        items: initialItems,
        itemsProp: items,
        itemCollection,
        viewTransform: undefined,
        ...initialItemsState,
        expandedItems: expandedItems ?? defaultExpandedItems ?? EMPTY_ARRAY,
        expandedItemsProp: expandedItems,
        expandOnClick,
        transactionThrottle: 0,
        selectedItems: selectedItems ?? defaultSelectedItems ?? (multiple ? EMPTY_ARRAY : null),
        selectedItemsProp: selectedItems,
        multiple,
        checkboxSelectionPropagation,
        focusedItemId: null,
        lastFocusedItemId: null,
        itemFocusableWhenDisabled,
        direction,
        animatingGroups: EMPTY_OBJECT,
        activeLinkCounts: EMPTY_OBJECT,
        groupItems: new Map(),
        hasItemsChangeHandler: false,
        statusChange: null,
        visibleItemsHookCount: 0,
        renderedTabStopCount: 0,
      },
      {
        onExpandedItemsChange,
        onSelectedItemsChange:
          onSelectedItemsChange as TreeStoreContext<TItem>['onSelectedItemsChange'],
        onItemHighlighted,
        onItemsChange,
        rootRef,
      },
      selectors,
    );

    // The `void`s below: these are store-lifetime subscriptions — the store
    // subscribes to its own state, so the two die together and there is nothing
    // to unsubscribe from.
    void this.observe(selectors.itemsConfiguration, (next, previous) => {
      const collectionChanged = next.itemCollection !== previous.itemCollection;
      const nextItems = next.itemsProp ?? this.state.items;

      // `itemsProp` and the collection descriptor arrive in one synchronized
      // update. Sync `items` only after both are current, so the lookups are
      // rebuilt once from the final pair.
      if (nextItems !== this.state.items) {
        this.itemMutation.syncItems(nextItems);
        return;
      }
      if (!collectionChanged) {
        return;
      }

      // A collection normally changes because its source data changed. That is
      // the documented memoization pattern, not accessor churn.
      if (next.itemCollection.data === previous.itemCollection.data) {
        this.warnOnAccessorChurn();
      }
      this.items.rebuildItemsState();
    });

    // Moved and removed rows must leave the running group transitions, whether
    // a mutation or a new `items` value changed the hierarchy.
    void this.observe(
      (state: TreeState<TItem>) => state.itemOrderedChildrenIdsLookup,
      this.expansion.reconcileGroupTransitions,
    );

    // Controlled `expandedItems`/`selectedItems`: the plugins never mutate the
    // internal state while the corresponding prop is set, so drive it from the
    // prop here whenever the controlled value changes.
    void this.observe(
      (state: TreeState<TItem>) => state.expandedItemsProp,
      (newExpandedItemsProp) => {
        if (newExpandedItemsProp !== undefined) {
          // Animate what actually changed, now that the controlled value has.
          this.expansion.applyExpandedItems(this.state.expandedItems, newExpandedItemsProp);
        }
      },
    );

    void this.observe(
      (state: TreeState<TItem>) => state.selectedItemsProp,
      (newSelectedItemsProp) => {
        if (newSelectedItemsProp !== undefined) {
          this.selection.handleControlledSelectedItemsChange(newSelectedItemsProp);
          this.set('selectedItems', newSelectedItemsProp);
        }
      },
    );

    void this.observe(
      (state: TreeState<TItem>) => state.multiple,
      this.selection.handleMultipleChange,
    );
  }

  public mountEffect = () => {
    return () => {
      this.timeoutManager.clearAll();
      this.itemMutation.discardPendingTransactions();
    };
  };

  /** Starts focus recovery. Runs in a layout effect once `actionsRef` is set. */
  public layoutMountEffect = () => {
    this.mounted = true;
    this.interaction.setupFocusRecovery();
    return () => {
      this.mounted = false;
      this.interaction.cleanupFocusRecovery();
    };
  };

  /** An item-collection accessor change rebuilds every lookup — O(N) over the whole tree. */
  private accessorRebuildCount = 0;

  private warnOnAccessorChurn(): void {
    if (process.env.NODE_ENV === 'production') {
      return;
    }
    this.accessorRebuildCount += 1;
    if (this.accessorRebuildCount === ACCESSOR_REBUILD_WARNING_THRESHOLD) {
      warn(
        'a hierarchical component rebuilt its item lookups ' +
          `${ACCESSOR_REBUILD_WARNING_THRESHOLD} times because a ` +
          '`createItems()` collection or one of its readers changed identity, which costs ' +
          'a full pass over every item each ' +
          'time. Create static collections outside the component, or memoize dynamic collections ' +
          'with `React.useMemo`.',
      );
    }
  }

  private actions: TreeRootActions<TItem> = {
    ...this.items.actions,
    ...this.itemMutation.actions,
    ...this.expansion.actions,
    ...this.selection.actions,
    ...this.interaction.actions,
  };

  /** Adds `delta` to an item's count in a counter lookup, dropping the entry at zero. */
  public updateItemCount(field: 'activeLinkCounts', itemId: TreeItemId, delta: number): void {
    const key = getItemIdKey(itemId);
    const count = (this.state[field][key] ?? 0) + delta;
    const next = { ...this.state[field] };
    if (count > 0) {
      next[key] = count;
    } else {
      delete next[key];
    }
    this.set(field, next);
  }

  /** Adds `delta` to a counter of mounted parts. */
  public updateCount(field: 'visibleItemsHookCount' | 'renderedTabStopCount', delta: number): void {
    this.set(field, this.state[field] + delta);
  }

  /**
   * Groups that passed `items` and unmounted, such as a virtualized group without a row in
   * view. They keep their items, so the items outside any group still count without them,
   * until a group that mounts claims those items.
   */
  private unmountedGroups = new Set<symbol>();

  /** Records the top-level items a `Tree.Group` renders, or forgets the group without any. */
  public setGroupItems(group: symbol, itemIds: ReadonlyMap<TreeItemId, true> | undefined): void {
    this.unmountedGroups.delete(group);
    const nextItemIds = itemIds?.size ? itemIds : undefined;
    if (this.state.groupItems.get(group) === nextItemIds) {
      return;
    }
    const next = new Map(this.state.groupItems);
    if (nextItemIds === undefined) {
      next.delete(group);
    } else {
      next.set(group, nextItemIds);
      this.unmountedGroups.forEach((unmountedGroup) => {
        const unmountedItemIds = next.get(unmountedGroup)!;
        const kept = new Map(unmountedItemIds);
        nextItemIds.forEach((_, itemId) => kept.delete(itemId));
        if (kept.size === 0) {
          next.delete(unmountedGroup);
          this.unmountedGroups.delete(unmountedGroup);
        } else if (kept.size < unmountedItemIds.size) {
          next.set(unmountedGroup, kept);
        }
      });
    }
    this.set('groupItems', next);
  }

  /** Keeps the items of a `Tree.Group` that passed `items` after it unmounts. */
  public keepUnmountedGroupItems(group: symbol): void {
    if (this.state.groupItems.has(group)) {
      this.unmountedGroups.add(group);
    }
  }

  public getActions = (): TreeRootActions<TItem> => {
    return this.actions;
  };
}
