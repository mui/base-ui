import { ReactStore } from '@base-ui/utils/store';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import { TimeoutManager } from '../../internals/TimeoutManager';
import type {
  TreeState,
  TreeStoreContext,
  TreeDefaultItem,
  TreeItemValue,
  TreeRootActions,
  TreeMultiple,
  TreeStoreParameters,
} from './types';

import { TreeRowsPlugin } from '../plugins/TreeRowsPlugin';
import { TreeItemMutationPlugin } from '../plugins/TreeItemMutationPlugin';
import { TreeSelectionPlugin } from '../plugins/TreeSelectionPlugin';
import { TreeExpansionPlugin } from '../plugins/TreeExpansionPlugin';
import { TreeInteractionPlugin } from '../plugins/TreeInteractionPlugin';
import { TreeFocusPlugin } from '../plugins/TreeFocusPlugin';
import type { TreeFilteringPlugin } from '../plugins/TreeFilteringPlugin';
import type { TreeGridPlugin } from '../grid/plugins/TreeGridPlugin';
import type { TreeStatusPlugin } from '../plugins/TreeStatusPlugin';
import { PLAIN_ROW_NAVIGATION } from '../plugins/TreeRowNavigation';
import type { TreeRowNavigation } from '../plugins/TreeRowNavigation';
import { selectors } from './selectors';
import { buildItemsState } from './itemIndex';
import { createTreeItemsSource } from './itemsSource';

/**
 * High enough to tolerate a few legitimate accessor swaps, low enough to catch a per-render inline
 * accessor.
 */
const ACCESSOR_REBUILD_WARNING_THRESHOLD = 20;

export class TreeStore<
  Multiple extends TreeMultiple | undefined = undefined,
  TItem = TreeDefaultItem,
> extends ReactStore<TreeState<TItem>, TreeStoreContext<TItem>, typeof selectors> {
  public rows = new TreeRowsPlugin<TItem>(this);

  public itemMutation = new TreeItemMutationPlugin<TItem>(this);

  public itemsSource = createTreeItemsSource<TItem, TreeState<TItem>>(this, (effect) =>
    this.itemMutation.applyItemsEffect(effect),
  );

  public selection = new TreeSelectionPlugin<TItem>(this);

  public expansion = new TreeExpansionPlugin<TItem>(this);

  public interaction = new TreeInteractionPlugin<TItem>(this);

  public focus = new TreeFocusPlugin<TItem>(this);

  // The plugins below are installed by the parts that need them, so Root-only bundles exclude them.
  public filtering: TreeFilteringPlugin<TItem> | undefined;

  public grid: TreeGridPlugin<TItem> | undefined;

  public rowNavigation: TreeRowNavigation = PLAIN_ROW_NAVIGATION;

  public status: TreeStatusPlugin | undefined;

  public timeoutManager = new TimeoutManager();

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
      activateOnFocus,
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
        activateOnFocus,
        checkboxSelectionPropagation,
        focusedItemValue: null,
        lastFocusedItemValue: null,
        itemFocusableWhenDisabled,
        direction,
        groupTransitions: new Map(),
        activeLinkCounts: new Map(),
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

    // The store subscribes to its own state, so there is nothing to unsubscribe from. `itemsProp`
    // and the collection are observed together, so the lookups are rebuilt once.
    void this.observe(selectors.itemsConfiguration, (next, previous) => {
      const nextItems = next.itemsProp ?? this.state.items;
      if (nextItems === this.state.items) {
        if (next.itemCollection === previous.itemCollection) {
          return;
        }
        // New source data is the documented memoization pattern, not accessor churn.
        if (next.itemCollection.data === previous.itemCollection.data) {
          this.warnOnAccessorChurn();
        }
      }
      this.itemsSource.receive(nextItems);
    });

    void this.observe(
      (state: TreeState<TItem>) => state.itemOrderedChildValuesLookup,
      this.expansion.reconcileGroupTransitions,
    );

    void this.observe(
      (state: TreeState<TItem>) => state.expandedValueProp,
      this.expansion.value.handlePropChange,
    );
    void this.observe(
      (state: TreeState<TItem>) => state.selectedValueProp,
      this.selection.value.handlePropChange,
    );

    void this.observe(
      (state: TreeState<TItem>) => state.multiple,
      this.selection.handleMultipleChange,
    );
  }

  public mountEffect = () => {
    return () => {
      this.timeoutManager.clearAll();
    };
  };

  public layoutMountEffect = () => {
    const cleanupTransactions = this.itemMutation.mount();
    const cleanupFocus = this.focus.mount();
    return () => {
      cleanupTransactions();
      cleanupFocus();
    };
  };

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
    hasItem: (itemValue) => selectors.hasItem(this.state, itemValue),
    getItemModels: (itemValues) => {
      const models: TItem[] = [];
      for (const id of itemValues) {
        const model = selectors.itemModel(this.state, id);
        if (model != null) {
          models.push(model);
        }
      }
      return models;
    },
    getItemIndex: (itemValue) => selectors.itemIndex(this.state, itemValue),
    isItemDisabled: (itemValue) => selectors.isItemDisabled(this.state, itemValue),
    getItemModel: (itemValue) => selectors.itemModel(this.state, itemValue),
    getChildValues: (itemValue) => selectors.itemOrderedChildValues(this.state, itemValue).slice(),
    getItemDOMElement: (itemValue) => this.rows.getItemDOMElement(itemValue),
    getParentValue: (itemValue) => selectors.itemParentValue(this.state, itemValue),
    getAncestorValues: (itemValue) => selectors.ancestorValues(this.state, itemValue).slice(),
    ...this.itemMutation.actions,
    ...this.expansion.actions,
    ...this.selection.actions,
    ...this.focus.actions,
  };

  public updateItemCount(field: 'activeLinkCounts', itemValue: TreeItemValue, delta: number): void {
    const next = new Map(this.state[field]);
    const count = (next.get(itemValue) ?? 0) + delta;
    if (count > 0) {
      next.set(itemValue, count);
    } else {
      next.delete(itemValue);
    }
    this.set(field, next);
  }

  public updateCount(field: 'visibleItemsHookCount' | 'renderedTabStopCount', delta: number): void {
    this.set(field, this.state[field] + delta);
  }

  public getActions = (): TreeRootActions<TItem> => {
    return this.actions;
  };
}
