import { ReactStore } from '@base-ui/utils/store';
import { EMPTY_ARRAY, EMPTY_OBJECT } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import { TimeoutManager } from '../../internals/TimeoutManager';
import { getItemKey } from '../utils/itemKey';
import type {
  TreeState,
  TreeStoreContext,
  TreeDefaultItem,
  TreeItemValue,
  TreeRootActions,
  TreeMultiple,
  TreeStoreParameters,
} from './types';

import { TreeItemsPlugin } from '../plugins/TreeItemsPlugin';
import { TreeItemMutationPlugin } from '../plugins/TreeItemMutationPlugin';
import { TreeSelectionPlugin } from '../plugins/TreeSelectionPlugin';
import { TreeExpansionPlugin } from '../plugins/TreeExpansionPlugin';
import { TreeInteractionPlugin } from '../plugins/TreeInteractionPlugin';
import { TreeFocusPlugin } from '../plugins/TreeFocusPlugin';
import type { TreeFilteringPlugin } from '../plugins/TreeFilteringPlugin';
import type { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';
import type { TreeStatusPlugin } from '../plugins/TreeStatusPlugin';
import { createPlainRowNavigation } from '../plugins/TreeRowNavigation';
import type { TreeRowNavigation } from '../plugins/TreeRowNavigation';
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

  public focus = new TreeFocusPlugin<TItem>(this);

  /** Installed by `Tree.FilterProvider`. */
  public filtering: TreeFilteringPlugin<TItem> | undefined;

  /** Installed by `Tree.ActionProvider`. */
  public grid: TreeGridPlugin<TItem> | undefined;

  /** How the keyboard moves inside the rows: the grid's with `Tree.ActionProvider`. */
  public rowNavigation: TreeRowNavigation = createPlainRowNavigation(this);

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
      expandedValue,
      defaultExpandedValue,
      onExpandedValueChange,
      selectedValue,
      defaultSelectedValue,
      onSelectedValueChange,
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
        expandedValue: expandedValue ?? defaultExpandedValue ?? EMPTY_ARRAY,
        expandedValueProp: expandedValue,
        expandOnClick,
        transactionThrottle: 0,
        selectedValue: selectedValue ?? defaultSelectedValue ?? (multiple ? EMPTY_ARRAY : null),
        selectedValueProp: selectedValue,
        multiple,
        checkboxSelectionPropagation,
        focusedItemValue: null,
        lastFocusedItemValue: null,
        itemFocusableWhenDisabled,
        direction,
        animatingGroups: EMPTY_OBJECT,
        activeLinkCounts: EMPTY_OBJECT,
        maxCellCount: 0,
        hasItemsChangeHandler: false,
        statusChange: null,
        visibleItemsHookCount: 0,
        renderedTabStopCount: 0,
      },
      {
        onExpandedValueChange,
        onSelectedValueChange:
          onSelectedValueChange as TreeStoreContext<TItem>['onSelectedValueChange'],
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
      (state: TreeState<TItem>) => state.itemOrderedChildValuesLookup,
      this.expansion.reconcileGroupTransitions,
    );

    // Controlled `expandedValue`/`selectedValue`: the plugins never mutate the
    // internal state while the corresponding prop is set, so drive it from the
    // prop here whenever the controlled value changes.
    void this.observe(
      (state: TreeState<TItem>) => state.expandedValueProp,
      (newExpandedValue) => {
        if (newExpandedValue !== undefined) {
          // Animate what actually changed, now that the controlled value has.
          this.expansion.applyExpandedItems(this.state.expandedValue, newExpandedValue);
        }
      },
    );

    void this.observe(
      (state: TreeState<TItem>) => state.selectedValueProp,
      (newSelectedValue) => {
        if (newSelectedValue !== undefined) {
          this.selection.handleControlledSelectedItemsChange(newSelectedValue);
          this.set('selectedValue', newSelectedValue);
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
    ...this.focus.actions,
  };

  /** Adds `delta` to an item's count in a counter lookup, dropping the entry at zero. */
  public updateItemCount(field: 'activeLinkCounts', itemValue: TreeItemValue, delta: number): void {
    const key = getItemKey(itemValue);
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

  public getActions = (): TreeRootActions<TItem> => {
    return this.actions;
  };
}
