import type {
  BaseUIChangeEventDetails,
  BaseUIHighlightEventDetails,
} from '../../internals/createBaseUIEventDetails';
import type { REASONS } from '../../internals/reasons';

import type { InternalTreeItemCollection } from '../items/itemCollection';
import type { TreeStatusChange } from '../status/TreeStatus';

/**
 * The value that identifies an item in the tree.
 */
export type TreeItemValue = string | number;

/** `'opt-in'` moves the selection to an item unless a modifier key is held. */
export type TreeMultiple = boolean | 'opt-in';

/** How a filtered tree shows the items that don't match. */
export type TreeFilterMode = 'hide-non-matches' | 'collapse-non-matches' | 'expand-matches';

/**
 * Returns whether an item matches the filter query.
 *
 * @param text The item's label.
 * @param query The trimmed filter query.
 * @param item The item model.
 */
export type TreeFilterFunction<TItem> = (text: string, query: string, item: TItem) => boolean;

export type TreeSelectedValueType<
  Multiple extends TreeMultiple | undefined,
  TValue extends TreeItemValue = TreeItemValue,
> = Multiple extends true | 'opt-in' ? readonly TValue[] : TValue;

/** Mutable arrays, as the tree doesn't keep the ones it reports. */
export type TreeSelectedValueChangeType<
  Multiple extends TreeMultiple | undefined,
  TValue extends TreeItemValue = TreeItemValue,
> = Multiple extends true | 'opt-in' ? TValue[] : TValue;

/**
 * The standard item model for `<Tree.Root>` and `Tree.createItems()`.
 * To add fields, extend it and redeclare `children` with your own type.
 */
export interface TreeDefaultItem<TValue extends TreeItemValue = TreeItemValue> {
  /**
   * A unique value that identifies the item.
   */
  value: TValue;
  /**
   * The text label of the item, used as its accessible name and for typeahead and filtering.
   */
  label: string;
  /**
   * The child items.
   */
  children?: readonly TreeDefaultItem<TValue>[] | undefined;
  /**
   * Whether the item is disabled.
   */
  disabled?: boolean | undefined;
}

export interface TreeItemMeta {
  value: TreeItemValue;
  parentValue: TreeItemValue | null;
  level: number;
  expandable: boolean;
  disabled: boolean;
  /** Whether the item or one of its ancestors is disabled. */
  resolvedDisabled: boolean;
  selectable: boolean;
  label: string;
}

/**
 * Which related items checking an item selects or deselects along with it.
 * Pressing an item without a checkbox, replacing the selection, or selecting a range doesn't
 * propagate.
 */
export interface TreeCheckboxSelectionPropagation {
  /**
   * Whether selecting all of a parent's descendants selects the parent, and deselecting
   * one of them deselects it.
   */
  parents?: boolean | undefined;
  /**
   * Whether selecting or deselecting a parent does the same to all its descendants.
   */
  descendants?: boolean | undefined;
}

/**
 * A `Map`, since object keys would coerce `1` and `'1'` to the same one, and an object is slower to
 * read and much slower to copy with many items.
 */
export type TreeItemKeyed<V> = Map<TreeItemValue, V>;

/** A lookup by parent, where `null` is the parent of the top-level items. */
export type TreeParentKeyed<V> = Map<TreeItemValue | null, V>;

export interface TreeItemsState<TItem = any> {
  itemModelLookup: TreeItemKeyed<TItem>;
  itemMetaLookup: TreeItemKeyed<TreeItemMeta>;
  itemOrderedChildValuesLookup: TreeParentKeyed<TreeItemValue[]>;
}

export type TreeRootExpansionChangeEventReason =
  | typeof REASONS.itemPress
  | typeof REASONS.triggerPress
  | typeof REASONS.listNavigation
  | typeof REASONS.imperativeAction
  | typeof REASONS.missing
  | typeof REASONS.none;

export type TreeRootExpansionChangeEventDetails =
  BaseUIChangeEventDetails<TreeRootExpansionChangeEventReason>;

export type TreeRootSelectionChangeEventReason =
  | typeof REASONS.itemPress
  | typeof REASONS.listNavigation
  | typeof REASONS.imperativeAction
  | typeof REASONS.missing
  | typeof REASONS.none;

export type TreeRootSelectionChangeEventDetails =
  BaseUIChangeEventDetails<TreeRootSelectionChangeEventReason>;

export type TreeRootHighlightEventReason =
  typeof REASONS.keyboard | typeof REASONS.pointer | typeof REASONS.none;

export type TreeRootHighlightEventDetails = BaseUIHighlightEventDetails<
  TreeRootHighlightEventReason,
  {
    /**
     * The index of the highlighted item among the items `Tree.useVisibleItems()` returns.
     * It's `-1` when no item is highlighted.
     */
    index: number;
  }
>;

/** `'imperative-action'`: `actionsRef.applyTransaction()` changed the items. */
export type TreeRootItemsChangeEventReason = typeof REASONS.imperativeAction;

/** A transition keeps its wrapper after interaction so its controls stay mounted. */
export interface TreeTransitionGroup {
  parentValue: TreeItemValue;
  type: 'expanding' | 'collapsing' | 'retained';
  /** The rows currently animating, empty once the group settles. */
  childValues: TreeItemValue[];
}

export interface TreeFilterOptions<TItem = any> {
  query: string;
  filter: TreeFilterFunction<TItem> | null;
  filteredItems: readonly TItem[] | undefined;
  mode: TreeFilterMode;
}

export interface TreeFilterExpansionOverrides {
  /** The filter session the overrides belong to; they are ignored once the filter inputs change. */
  session: object;
  /** `false` collapses a row the filter expands; `true` expands a row the filter keeps collapsed. */
  values: ReadonlyMap<TreeItemValue, boolean>;
  /** The rows whose collapse also collapsed them in the model, which expanding them again restores. */
  modelCollapsedIds: ReadonlySet<TreeItemValue>;
}

/**
 * The hierarchy as the tree presents it, which features such as filtering derive from the items
 * with a {@link TreeViewTransform}.
 */
export interface TreeView {
  childrenLookup: TreeParentKeyed<TreeItemValue[]>;
  expandedSet: ReadonlySet<TreeItemValue>;
  /** Group transitions assume the canonical hierarchy, so they pause while this is `true`. */
  transformed: boolean;
}

/**
 * Must return the same object while its inputs are unchanged, so the selectors derived from the
 * view stay memoized.
 */
export type TreeViewTransform = (state: TreeState, view: TreeView) => TreeView;

/**
 * Where items land in the tree: a parent and an index among its children.
 * It's a valid position for the `add`, `set`, and `move` operations of `applyTransaction()`.
 */
export interface TreeItemDestination {
  /**
   * The value of the parent.
   * It's `null` for the root.
   */
  parentValue: TreeItemValue | null;
  /**
   * The index among the parent's children.
   */
  index: number;
}

/**
 * Where `add`, `set`, or `move` places items: `before` or `after` the item with the given value,
 * or under a parent at an index.
 * The tree resolves positions against the items as the earlier operations of the transaction
 * left them.
 */
export type TreeItemPosition =
  | {
      /**
       * The value of the item to place the items before.
       */
      before: TreeItemValue;
    }
  | {
      /**
       * The value of the item to place the items after.
       */
      after: TreeItemValue;
    }
  | {
      /**
       * The value of the parent to place the items in.
       * Pass `null` for the root.
       */
      parentValue: TreeItemValue | null;
      /**
       * The index among the parent's children, clamped to the valid range.
       * Defaults to the end of the parent's children.
       * A `move` counts the moved items at their old positions: in `[a, b, c]`, moving `a`
       * to index `2` gives `[b, a, c]`.
       */
      index?: number | undefined;
    };

/**
 * Records the item changes of an `applyTransaction()` call.
 * The operations apply in the order they're called, once the callback returns.
 * Each one applies to the items as the earlier operations left them.
 */
export interface TreeItemTransaction<TItem> {
  /**
   * Inserts an item with its descendants, at the end of the root unless `position` places it elsewhere.
   * Skipped when the tree has an item with the same value: use `set` to replace an item wholesale or
   * `update` to merge fields into it.
   */
  add: (item: TItem, position?: TreeItemPosition) => void;
  /**
   * Inserts an item, or replaces the item with the same value wholesale.
   * The item is stored exactly as passed, and its children replace the previous ones.
   * A replaced item keeps its position, and an item the tree already holds is skipped.
   */
  set: (item: TItem, position?: TreeItemPosition) => void;
  /**
   * Merges a patch into the item with the given value (`{ ...item, ...patch }`).
   * Skipped when no item has the value, or when the patch changes no field.
   */
  update: (itemValue: TreeItemValue, patch: Partial<TItem>) => void;
  /**
   * Moves items with their descendants, keeping their tree order.
   * Values the tree doesn't have are skipped, and so is a move to a position inside one of the
   * moved items.
   */
  move: (itemValues: TreeItemValue | readonly TreeItemValue[], position: TreeItemPosition) => void;
  /**
   * Removes an item with its descendants.
   * An unknown value changes no items.
   * It still leaves the selection and the expanded items when the transaction changes the tree.
   */
  remove: (itemValue: TreeItemValue) => void;
}

/**
 * One change of an `onItemsChange` event.
 * `eventDetails.changes` lists them in the order they applied, each relative to the items as the
 * previous ones left them.
 * Applying them in order to the previous items gives the new items.
 */
export type TreeItemChange<TItem> =
  | {
      type: 'add';
      /**
       * The added items, each with its descendants, placed one after the other.
       */
      items: TItem[];
      /**
       * The value of the parent the items were added to.
       * It's `null` for the root.
       */
      parentValue: TreeItemValue | null;
      /**
       * The index of the first added item among its new siblings.
       */
      index: number;
    }
  | {
      type: 'remove';
      /**
       * The removed items. Their descendants were removed along with them.
       */
      itemValues: TreeItemValue[];
    }
  | {
      type: 'move';
      /**
       * The moved items, with their descendants, in the order they were placed in.
       */
      itemValues: TreeItemValue[];
      /**
       * The value of the parent the items were moved to.
       * It's `null` for the root.
       */
      parentValue: TreeItemValue | null;
      /**
       * The index of the first moved item among its new siblings, counted once the
       * moved items left their previous positions.
       */
      index: number;
    }
  | {
      type: 'update';
      /**
       * The value of the replaced item.
       */
      itemValue: TreeItemValue;
      /**
       * The new model, whose children replaced the previous ones.
       */
      item: TItem;
    };

// An interface, so the docs keep the name of this generic type instead of expanding it.
export interface TreeRootItemsChangeEventDetails<
  TItem,
> extends BaseUIChangeEventDetails<TreeRootItemsChangeEventReason> {
  /**
   * The changes, in the order they applied.
   */
  changes: TreeItemChange<TItem>[];
}

export interface TreeState<TItem = any> extends TreeItemsState<TItem> {
  disabled: boolean;
  items: readonly TItem[];
  itemsProp: readonly TItem[] | undefined;
  itemCollection: InternalTreeItemCollection<TItem>;
  viewTransform: TreeViewTransform | undefined;
  filterOptions?: TreeFilterOptions<TItem> | undefined;
  focusReturnsToLastItem?: boolean | undefined;
  filterExpansionOverrides?: TreeFilterExpansionOverrides | undefined;
  listId?: string | undefined;
  labelId?: string | undefined;
  emptyId?: string | undefined;
  expandedValue: readonly TreeItemValue[];
  expandedValueProp: readonly TreeItemValue[] | undefined;
  expandOnClick: boolean;
  /** In milliseconds. */
  transactionThrottle: number;
  selectedValue: TreeItemValue | null | readonly TreeItemValue[];
  selectedValueProp: TreeItemValue | null | readonly TreeItemValue[] | undefined;
  multiple: TreeMultiple;
  activateOnFocus: boolean;
  checkboxSelectionPropagation: TreeCheckboxSelectionPropagation;
  focusedItemValue: TreeItemValue | null;
  /** The item that held focus when focus last left the tree. */
  lastFocusedItemValue: TreeItemValue | null;
  itemFocusableWhenDisabled: boolean;
  direction: 'ltr' | 'rtl';
  groupTransitions: TreeItemKeyed<TreeTransitionGroup>;
  activeLinkCounts: TreeItemKeyed<number>;
  maxCellCount: number;
  /**
   * The store's context always holds a stable `onItemsChange` wrapper, so only this tells whether
   * the consumer passed one.
   */
  hasItemsChangeHandler: boolean;
  statusChange: TreeStatusChange | null;
  emptyCount?: number | undefined;
  /**
   * While a component calls `useVisibleItems`, such as in a virtualized list, a row in view may not
   * be rendered, so the list holds focus for it.
   */
  visibleItemsHookCount: number;
  /** Only counted while a component calls `useVisibleItems`. */
  renderedTabStopCount: number;
}

export interface TreeStoreContext<TItem> {
  rootRef: React.RefObject<HTMLElement | null>;
  onExpandedValueChange:
    | ((expandedValue: TreeItemValue[], eventDetails: TreeRootExpansionChangeEventDetails) => void)
    | undefined;
  onSelectedValueChange:
    | ((
        selectedValue: TreeItemValue | null | TreeItemValue[],
        eventDetails: TreeRootSelectionChangeEventDetails,
      ) => void)
    | undefined;
  onItemHighlighted:
    | ((itemValue: TreeItemValue | undefined, eventDetails: TreeRootHighlightEventDetails) => void)
    | undefined;
  onItemsChange:
    ((items: TItem[], eventDetails: TreeRootItemsChangeEventDetails<TItem>) => void) | undefined;
}

export type TreeStateDefaultedKeys =
  | 'disabled'
  | 'expandOnClick'
  | 'multiple'
  | 'activateOnFocus'
  | 'checkboxSelectionPropagation'
  | 'itemFocusableWhenDisabled';

export interface TreeStoreParameters<
  Multiple extends TreeMultiple | undefined = undefined,
  TItem = TreeDefaultItem,
  TValue extends TreeItemValue = TreeItemValue,
> extends Pick<TreeState<TItem>, TreeStateDefaultedKeys> {
  itemCollection: InternalTreeItemCollection<TItem>;
  items?: readonly TItem[] | undefined;
  defaultItems?: readonly TItem[] | undefined;
  /**
   * The values of the expanded items.
   *
   * To render an uncontrolled tree, use the `defaultExpandedValue` prop instead.
   */
  expandedValue?: readonly TValue[] | undefined;
  /**
   * The values of the items that are initially expanded.
   *
   * To render a controlled tree, use the `expandedValue` prop instead.
   * @default []
   */
  defaultExpandedValue?: readonly TValue[] | undefined;
  /**
   * Event handler called when items are expanded or collapsed.
   * The event `reason` is:
   * - `'item-press'` for Enter, or a click on an item with `expandOnClick`.
   * - `'trigger-press'` for a press on `<Tree.ItemExpansionTrigger>`.
   * - `'list-navigation'` for Arrow Right, Arrow Left, and `*`.
   * - `'imperative-action'` for the `actionsRef` methods.
   * - `'missing'` when a transaction removes expanded items.
   *
   * A change with the `'missing'` reason can't be canceled: `eventDetails.cancel()` has no effect.
   */
  onExpandedValueChange?:
    | ((expandedValue: TValue[], eventDetails: TreeRootExpansionChangeEventDetails) => void)
    | undefined;
  /**
   * The controlled selection: the values of the selected items with multiple selection, or the
   * value of the selected item.
   * `null` selects no item.
   *
   * To render an uncontrolled tree, use the `defaultSelectedValue` prop instead.
   */
  selectedValue?: TreeSelectedValueType<Multiple, TValue> | null | undefined;
  /**
   * The selection when the tree is initially rendered: the values of the selected items with
   * multiple selection, or the value of the selected item.
   * `null` selects no item.
   * Defaults to `null` with single selection and `[]` with multiple selection.
   *
   * To render a controlled tree, use the `selectedValue` prop instead.
   */
  defaultSelectedValue?: TreeSelectedValueType<Multiple, TValue> | null | undefined;
  /**
   * Event handler called when the selected items change.
   * The event `reason` is:
   * - `'item-press'` for a press on an item or its checkbox, including with Space or Enter.
   * - `'list-navigation'` for a key that moves focus, and for Ctrl+A.
   * - `'imperative-action'` for `actionsRef.setItemSelection()`.
   * - `'missing'` when a transaction removes selected items.
   * - `'none'` when the tree applies checkbox propagation again after a transaction, such as one
   *   that adds children to a checked item.
   *
   * A change with the `'missing'` or `'none'` reason can't be canceled: `eventDetails.cancel()`
   * has no effect.
   *
   * With multiple selection, Ctrl+A (Cmd+A on macOS) selects every item, including the ones
   * under collapsed items, and passes their values in tree order.
   * It leaves disabled items as they are.
   * While the tree is filtered, it adds the items the filter shows and keeps the rest of the
   * selection.
   */
  onSelectedValueChange?:
    | ((
        selectedValue:
          | TreeSelectedValueChangeType<Multiple, TValue>
          | (Multiple extends true | 'opt-in' ? never : null),
        eventDetails: TreeRootSelectionChangeEventDetails,
      ) => void)
    | undefined;
  /**
   * Event handler called when an item is highlighted or unhighlighted.
   * An item is highlighted while it has focus, or one of its controls does.
   * `itemValue` is `undefined` when no item is highlighted anymore, such as when focus leaves the
   * tree.
   * The event `reason` is:
   * - `'keyboard'` when a key press moved focus.
   * - `'pointer'` when a press moved focus.
   * - `'none'` otherwise, such as when tabbing into or out of the tree, calling
   *   `actionsRef.focusItem()`, or when focus moves away from a removed item.
   *
   * `eventDetails.index` is the index of the item among the items `Tree.useVisibleItems()`
   * returns.
   * It's `-1` when no item is highlighted.
   * In a virtualized tree, a key such as Space or Enter that acts on an item that isn't rendered
   * reports the item again.
   * Scroll it into view in this handler: it takes focus once it renders.
   */
  onItemHighlighted?:
    | ((itemValue: TValue | undefined, eventDetails: TreeRootHighlightEventDetails) => void)
    | undefined;
  direction: 'ltr' | 'rtl';
  rootRef: React.RefObject<HTMLElement | null>;
  /**
   * Event handler called when `actionsRef.applyTransaction()` adds, removes, moves, or updates
   * items.
   * `eventDetails.changes` lists the changes in the order they applied.
   * With `groupBy()`, it receives the top-level items in group order as a single array.
   * Call `groupBy()` again when you pass the new collection back.
   *
   * With controlled `items`, pass the items back right away. Consecutive transactions in the
   * same handler build on one another. A later transaction starts from the rendered items.
   * If you defer an update, apply `eventDetails.changes` to your own items to keep both changes.
   */
  onItemsChange?:
    ((items: TItem[], eventDetails: TreeRootItemsChangeEventDetails<TItem>) => void) | undefined;
}

/**
 * Actions that can be performed imperatively on a tree via `actionsRef`.
 */
export interface TreeRootActions<TItem = TreeDefaultItem> {
  /**
   * Returns whether the item is disabled, including by an ancestor or the tree.
   */
  isItemDisabled: (itemValue: TreeItemValue) => boolean;
  /** Returns whether the tree has an item with the given value. */
  hasItem: (itemValue: TreeItemValue) => boolean;
  /** Returns a copy of the values of the selected items. */
  getSelectedValues: () => Set<TreeItemValue>;
  /** Returns the item models for the given values, skipping the values the tree doesn't have. */
  getItemModels: (itemValues: Iterable<TreeItemValue>) => TItem[];
  /**
   * Returns the zero-based index of an item among its siblings.
   * Returns `-1` when the item isn't in the tree.
   */
  getItemIndex: (itemValue: TreeItemValue) => number;
  /**
   * Returns the item model with the given value.
   * Returns `undefined` when the tree doesn't have the item.
   */
  getItemModel: (itemValue: TreeItemValue) => TItem | undefined;
  /**
   * Returns the values of an item's children in order, or of the root's when `itemValue` is
   * `null`.
   * Returns an empty array for an item that has no children or isn't in the tree.
   */
  getChildValues: (itemValue: TreeItemValue | null) => readonly TreeItemValue[];
  /**
   * Returns the value of an item's parent.
   * Returns `null` for a root item, or an item that isn't in the tree.
   */
  getParentValue: (itemValue: TreeItemValue) => TreeItemValue | null;
  /**
   * Returns the values of an item's ancestors, from the root down to its parent.
   * Returns an empty array for a root item or an item that isn't in the tree.
   */
  getAncestorValues: (itemValue: TreeItemValue) => TreeItemValue[];
  /**
   * Returns the element rendered for an item.
   * Returns `null` when the item isn't rendered.
   */
  getItemDOMElement: (itemValue: TreeItemValue) => HTMLElement | null;
  /**
   * Returns the value of the focused item.
   * Returns `null` when no item has focus.
   */
  getFocusedValue: () => TreeItemValue | null;
  /**
   * Returns whether an item is expanded.
   */
  isItemExpanded: (itemValue: TreeItemValue) => boolean;
  /**
   * Returns whether an item has children to expand.
   */
  isItemExpandable: (itemValue: TreeItemValue) => boolean;
  /**
   * Returns whether an item is selected.
   */
  isItemSelected: (itemValue: TreeItemValue) => boolean;

  /**
   * Applies item changes as a single change, which `onItemsChange` reports once.
   * The callback records `add`, `set`, `update`, `move`, and `remove` operations on the
   * transaction.
   * They apply in the order they're called, once the callback returns.
   * Using the transaction after the callback returns throws an error.
   *
   * The changes apply before this method returns, unless `transactionThrottle` holds them until
   * its window ends.
   * With a controlled `items`, they go to `onItemsChange` instead, and show once you pass the
   * new items back.
   * Resolves with whether any item changed, or, with a controlled `items`, whether
   * `onItemsChange` received a change.
   * Rejects when the callback throws, which applies none of its operations, or when an
   * operation is invalid.
   */
  applyTransaction: (
    callback: (transaction: TreeItemTransaction<TItem>) => void,
  ) => Promise<boolean>;
  /**
   * Commits the transactions that `transactionThrottle` holds back right away,
   * instead of when their window ends.
   */
  flushTransactions: () => void;

  /**
   * Expands every expandable item.
   */
  expandAll: () => void;
  /**
   * Collapses every expanded item.
   */
  collapseAll: () => void;
  /**
   * Expands or collapses a single item.
   * In an uncontrolled tree, an item that isn't in the tree yet, such as one just added with
   * `applyTransaction()`, keeps the expansion for when it appears, and no callback reports it.
   * A controlled tree must add its value to `expandedValue` itself.
   */
  setItemExpansion: (itemValue: TreeItemValue, expanded: boolean) => void;
  /**
   * Selects or deselects an item, keeping the rest of a multiple selection.
   * The change propagates through the hierarchy like the item's checkbox, following `checkboxSelectionPropagation`.
   * Does nothing for an item that doesn't support selection. An item that isn't in the tree
   * yet, such as one just added with `applyTransaction()`, is selected for when it appears.
   */
  setItemSelection: (itemValue: TreeItemValue, selected: boolean) => void;
  /**
   * Moves focus to an item.
   * Does nothing while a collapsed ancestor or the filter hides it, or when it can't take focus.
   * An item that hasn't rendered yet, such as one just added or whose parent was just expanded,
   * takes focus once it renders.
   * With a controlled `items` or `expandedValue`, an item that isn't shown yet takes focus once
   * the parent passes back a value that shows it.
   * It doesn't when a key, a press, or a focus change comes first, or when the next value
   * doesn't show it.
   */
  focusItem: (itemValue: TreeItemValue) => void;
}

export type TreeRowEntry =
  | TreeItemValue
  | {
      parentValue: TreeItemValue;
      animation: TreeTransitionGroup['type'];
      children: TreeRowEntry[];
    };
