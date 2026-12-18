'use client';
import * as React from 'react';
import { useOnMount } from '@base-ui/utils/useOnMount';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { warn } from '@base-ui/utils/warn';
import { useDirection } from '../../direction-provider';
import { TreeRootContext } from './TreeRootContext';
import { TreeItemModelsContext } from './TreeItemModelsContext';
import { TreeRootFeaturesContext } from './TreeRootFeatures';
import type { TreeRootFeatureState } from './TreeRootFeatures';
import { TreeStore } from '../store/TreeStore';
import type {
  TreeDefaultItem,
  TreeItemValue,
  TreeRootActions,
  TreeRootExpansionChangeEventReason,
  TreeRootExpansionChangeEventDetails,
  TreeRootSelectionChangeEventReason,
  TreeRootSelectionChangeEventDetails,
  TreeMultiple,
  TreeStoreContext,
  TreeRootHighlightEventReason,
  TreeRootHighlightEventDetails,
  TreeRootItemsChangeEventReason,
  TreeRootItemsChangeEventDetails,
  TreeStateDefaultedKeys,
  TreeStoreParameters,
  TreeCheckboxSelectionPropagation,
} from '../store/types';
import { normalizeTreeItemCollection } from '../items/itemCollection';
import type { TreeItemCollection } from '../items/itemCollection';

const CHECKBOX_SELECTION_PROPAGATION_DISABLED = { parents: false, descendants: false } as const;

/**
 * Groups all parts of the tree.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export function TreeRoot<
  TItem = TreeDefaultItem,
  Multiple extends boolean | 'opt-in' | undefined = false,
  TValue extends TreeItemValue = TreeItemValue,
>(componentProps: TreeRoot.Props<TItem, Multiple, TValue>): React.JSX.Element {
  // The public props narrow values to the collection's IDs and selection to the current mode.
  // The store handles both kinds of ID and every selection mode.
  const resolvedProps = componentProps as unknown as TreeRoot.Props<TItem, TreeMultiple>;
  const {
    // Data
    disabled = false,
    items,
    defaultItems,
    children,
    // Expansion
    expandedValue,
    defaultExpandedValue,
    expandOnClick = false,
    onExpandedValueChange,
    transactionThrottle = 0,
    // Selection
    selectedValue,
    defaultSelectedValue,
    onSelectedValueChange,
    multiple = false as TreeMultiple,
    activateOnFocus = false,
    checkboxSelectionPropagation,
    // Focus
    itemFocusableWhenDisabled = true,
    onItemHighlighted,
    // Actions
    actionsRef,
    // Items mutation
    onItemsChange,
  } = resolvedProps;

  const itemsControlled = items !== undefined;
  const itemsInput = itemsControlled ? items : defaultItems;
  const inputCollection = React.useMemo(
    () => normalizeTreeItemCollection(itemsInput),
    [itemsInput],
  );
  // `defaultItems` only seeds the initial items, so an uncontrolled tree ignores
  // later data identities (an inline array would otherwise rebuild every lookup
  // on each parent render). Accessor changes still apply.
  const uncontrolledCollection = React.useMemo(
    () => inputCollection,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      inputCollection.itemToValue,
      inputCollection.itemToStringLabel,
      inputCollection.itemToChildren,
      inputCollection.isItemDisabled,
      inputCollection.isItemSelectionDisabled,
      inputCollection.setItemChildren,
    ],
  );
  const itemCollection = itemsControlled ? inputCollection : uncontrolledCollection;
  const itemData = (itemCollection.data ?? EMPTY_ARRAY) as readonly TItem[];

  const direction = useDirection();

  const propagateToParents = checkboxSelectionPropagation?.parents ?? true;
  const propagateToDescendants = checkboxSelectionPropagation?.descendants ?? true;
  const multipleCheckboxSelectionPropagation = React.useMemo(
    () => ({ parents: propagateToParents, descendants: propagateToDescendants }),
    [propagateToParents, propagateToDescendants],
  );
  const effectiveCheckboxSelectionPropagation = multiple
    ? multipleCheckboxSelectionPropagation
    : CHECKBOX_SELECTION_PROPAGATION_DISABLED;

  if (process.env.NODE_ENV !== 'production') {
    if (
      !multiple &&
      (checkboxSelectionPropagation?.parents || checkboxSelectionPropagation?.descendants)
    ) {
      warn(
        'The `checkboxSelectionPropagation` prop has no effect with single selection. Set `multiple` to enable selection propagation.',
      );
    }
  }

  // With multiple selection, `null` selects nothing, so the tree stores it as `[]`.
  const selectedValueProp = multiple && selectedValue === null ? EMPTY_ARRAY : selectedValue;

  const rootRef = React.useRef<HTMLElement>(null);
  const features = React.useContext(TreeRootFeaturesContext);
  const featureState: TreeRootFeatureState = {};
  for (const feature of features) {
    Object.assign(featureState, feature.state);
  }

  const store = useRefWithInit(() => {
    const created = new TreeStore<TreeMultiple, TItem>({
      disabled,
      items: itemsControlled ? itemData : undefined,
      defaultItems: itemsControlled ? undefined : itemData,
      itemCollection,
      expandedValue,
      defaultExpandedValue,
      expandOnClick,
      onExpandedValueChange,
      selectedValue: selectedValueProp,
      defaultSelectedValue,
      onSelectedValueChange,
      multiple,
      activateOnFocus,
      checkboxSelectionPropagation: effectiveCheckboxSelectionPropagation,
      itemFocusableWhenDisabled,
      onItemHighlighted,
      direction,
      rootRef,
      onItemsChange,
    });
    for (const feature of features) {
      feature.install?.(created);
    }
    created.update(featureState);
    return created;
  }).current;

  useOnMount(store.mountEffect);

  // The store gets controlled items in a layout effect, after the rows render. Rows read the
  // new models from here, so they render them in the same commit: one that rendered its
  // previous model would reset a controlled input in it, moving its caret to the end.
  const itemModels = React.useMemo(
    () =>
      itemsControlled ? store.itemsSource.prepare(itemData, itemCollection).itemModelLookup : null,
    [store, itemsControlled, itemData, itemCollection],
  );

  // Sync these together so a removal prunes the selection and expansion the
  // parent passes with its new items. The store installs the items first.
  store.useSyncedValues({
    disabled,
    itemsProp: itemsControlled ? itemData : undefined,
    expandedValueProp: expandedValue,
    selectedValueProp,
    itemCollection,
    expandOnClick,
    transactionThrottle,
    multiple,
    activateOnFocus,
    checkboxSelectionPropagation: effectiveCheckboxSelectionPropagation,
    itemFocusableWhenDisabled,
    direction,
    hasItemsChangeHandler: onItemsChange != null,
    ...featureState,
  });

  if (process.env.NODE_ENV !== 'production') {
    // The values are already synced together. Keep the store's warnings for changes of mode.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    store.useControlledProp('expandedValueProp', expandedValue);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    store.useControlledProp('selectedValueProp', selectedValueProp);
  }

  store.useContextCallback('onExpandedValueChange', onExpandedValueChange);
  store.useContextCallback(
    'onSelectedValueChange',
    onSelectedValueChange as TreeStoreContext<TItem>['onSelectedValueChange'],
  );
  store.useContextCallback('onItemHighlighted', onItemHighlighted);
  store.useContextCallback('onItemsChange', onItemsChange);

  React.useImperativeHandle(actionsRef, () => store.getActions(), [store]);
  // After the imperative handle, so plugin callbacks can use `actionsRef`.
  useIsoLayoutEffect(() => store.layoutMountEffect(), [store]);

  return (
    <TreeRootContext.Provider value={store}>
      <TreeItemModelsContext.Provider value={itemModels}>
        <TreeRootFeaturesContext.Provider value={EMPTY_ARRAY}>
          {children}
        </TreeRootFeaturesContext.Provider>
      </TreeItemModelsContext.Provider>
    </TreeRootContext.Provider>
  );
}

export interface TreeRootState {
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
}

/**
 * Keys that are required on TreeStoreParameters but optional on
 * TreeRootProps because TreeRoot provides defaults.
 */
type TreeRootDefaultedKeys = TreeStateDefaultedKeys;

/**
 * The items of `<Tree.Root>`: a standard item array, or a collection returned by
 * `Tree.createItems()`.
 */
export type TreeRootItems<TItem, TValue extends TreeItemValue = TreeItemValue> =
  | TreeItemCollection<TItem, TValue>
  | ([TItem] extends [TreeDefaultItem<TValue>] ? readonly TItem[] : never);

type TreeRootInternalKeys = 'rootRef' | 'direction' | 'items' | 'defaultItems' | 'itemCollection';

interface TreeRootOwnProps<TItem, TValue extends TreeItemValue> {
  /**
   * The children of the component.
   */
  children?: React.ReactNode;
  /**
   * A ref to imperative actions on the tree.
   */
  actionsRef?: React.RefObject<TreeRootActions<TItem> | null> | undefined;
  /**
   * The controlled items of the tree: a standard item array, or a collection returned by
   * `Tree.createItems()` for standard or custom items.
   * An item type that extends `Tree.DefaultItem` must redeclare `children` with its own type.
   * Changes from `actionsRef.applyTransaction()` go to `onItemsChange`, and show once you pass
   * the new items back.
   *
   * To render an uncontrolled tree, use the `defaultItems` prop instead.
   */
  items?: TreeRootItems<TItem, TValue> | undefined;
  /**
   * The items that the tree initially renders, in the same forms as `items`.
   *
   * To render a controlled tree, use the `items` prop instead.
   */
  defaultItems?: TreeRootItems<TItem, TValue> | undefined;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * The minimum time between two commits of `actionsRef.applyTransaction()`.
   * Specified in milliseconds.
   * Set it to apply frequent transactions, such as from a live feed, in fewer renders.
   *
   * The first transaction after a quiet period commits at once.
   * The ones that follow within the window apply together, as a single items change, when the
   * window ends.
   * Until then, the actions and the rendered items show the items as the last commit left them.
   * Call `actionsRef.flushTransactions()` to commit them right away.
   * @default 0
   */
  transactionThrottle?: number | undefined;
  /**
   * Whether clicking anywhere on an item expands or collapses it.
   * Otherwise, only a click on its `<Tree.ItemExpansionTrigger>` does.
   * @default false
   */
  expandOnClick?: boolean | undefined;
  /**
   * How checking an item propagates through the hierarchy, with its checkbox or with
   * `actionsRef.setItemSelection()`.
   * - `descendants`: selecting or deselecting a parent does the same to all its descendants.
   * - `parents`: selecting all the descendants of a parent selects the parent, and deselecting
   *   one of them deselects it.
   *
   * Pressing an item without a checkbox, replacing the selection, or selecting a range doesn't
   * propagate.
   * It has no effect with single selection.
   * @default { parents: true, descendants: true }
   */
  checkboxSelectionPropagation?: TreeCheckboxSelectionPropagation | undefined;
  /**
   * Whether keyboard navigation selects the item that receives focus.
   * In either multiple selection mode, this replaces other enabled selections except those hidden by the filter.
   * Moving to a disabled item clears the selection.
   * Moving to an item with a `<Tree.Checkbox>` leaves the selection unchanged.
   * @default false
   */
  activateOnFocus?: boolean | undefined;
  /**
   * Whether disabled items should be focusable.
   * A disabled tree leaves the tab order whatever this prop is.
   * @default true
   */
  itemFocusableWhenDisabled?: boolean | undefined;
}

export interface TreeRootProps<
  TItem = TreeDefaultItem,
  Multiple extends boolean | 'opt-in' | undefined = false,
  TValue extends TreeItemValue = TreeItemValue,
>
  extends
    Omit<
      TreeStoreParameters<Multiple, TItem, NoInfer<TValue>>,
      TreeRootInternalKeys | TreeRootDefaultedKeys
    >,
    TreeRootOwnProps<TItem, TValue> {
  /**
   * Whether multiple items can be selected, and how selecting an item affects the current selection.
   * - `false`: only one item can be selected.
   * - `true`: each item is toggled independently.
   * - `'opt-in'`: clicking or tapping an item replaces the selection. Hold a modifier key
   *   to select more than one item. A press on an item with a `<Tree.Checkbox>` toggles it.
   *   Shift still selects a range on these items.
   * @default false
   */
  multiple?: Multiple | undefined;
}

export namespace TreeRoot {
  export type State = TreeRootState;
  export type Props<
    TItem = TreeDefaultItem,
    Multiple extends boolean | 'opt-in' | undefined = false,
    TValue extends TreeItemValue = TreeItemValue,
  > = TreeRootProps<TItem, Multiple, TValue>;
  export type Actions<TItem = TreeDefaultItem> = TreeRootActions<TItem>;
  export type ExpansionChangeEventReason = TreeRootExpansionChangeEventReason;
  export type ExpansionChangeEventDetails = TreeRootExpansionChangeEventDetails;
  export type SelectionChangeEventReason = TreeRootSelectionChangeEventReason;
  export type SelectionChangeEventDetails = TreeRootSelectionChangeEventDetails;
  export type HighlightEventReason = TreeRootHighlightEventReason;
  export type HighlightEventDetails = TreeRootHighlightEventDetails;
  export type ItemsChangeEventReason = TreeRootItemsChangeEventReason;
  export type ItemsChangeEventDetails<TItem = TreeDefaultItem> =
    TreeRootItemsChangeEventDetails<TItem>;
  export type Items<
    TItem = TreeDefaultItem,
    TValue extends TreeItemValue = TreeItemValue,
  > = TreeRootItems<TItem, TValue>;
}
