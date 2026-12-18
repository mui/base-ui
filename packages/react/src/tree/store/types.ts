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

/**
 * Whether multiple items can be selected, and how selecting an item affects the selection:
 * `false` for single selection, `true` to toggle each item independently, and `'opt-in'` to
 * move the selection to an item unless a modifier key is held.
 */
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

/**
 * Conditional type that narrows the selected value type based on the `multiple` prop.
 */
export type TreeSelectedValueType<
  Multiple extends TreeMultiple | undefined,
  TValue extends TreeItemValue = TreeItemValue,
> = Multiple extends true | 'opt-in' ? readonly TValue[] : TValue;

/**
 * The value `onSelectedValueChange` receives: the shape of `TreeSelectedValueType`, with
 * mutable arrays the tree doesn't keep.
 */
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

/**
 * Internal metadata about an item, derived from the items prop processing.
 */
export interface TreeItemMeta {
  value: TreeItemValue;
  parentValue: TreeItemValue | null;
  level: number;
  expandable: boolean;
  disabled: boolean;
  /**
   * Pre-computed disabled state that accounts for ancestor disabled states.
   * `true` when either the item itself or any of its ancestors is disabled.
   */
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
 * Sentinel key standing in for "no parent" in the internal parent-keyed lookups.
 *
 * A symbol, not a string: item ids are `string | number`, so no consumer id can
 * collide with it.
 */
export const TREE_VIEW_ROOT_PARENT_ID: unique symbol = Symbol('treeRootParent');

/** A key in the parent-keyed lookups: an item id, or the root sentinel. */
export type TreeItemLookupKey = string;

export type TreeParentKey = TreeItemValue | typeof TREE_VIEW_ROOT_PARENT_ID;

export type TreeParentLookupKey = TreeItemLookupKey | typeof TREE_VIEW_ROOT_PARENT_ID;

export type TreeItemKeyed<V> = Record<TreeItemLookupKey, V>;

/**
 * A lookup keyed by parent. The root entry is optional so it can be `delete`d,
 * and every read is already written defensively (`?? EMPTY_ARRAY`, `if (!x)`)
 * because an arbitrary id may not be present.
 */
export type TreeParentKeyed<V> = TreeItemKeyed<V> & {
  [TREE_VIEW_ROOT_PARENT_ID]?: V | undefined;
};

/**
 * The computed lookup tables derived from the items prop and accessor functions.
 */
export interface TreeItemsState<TItem = any> {
  /**
   * Maps each item key to its full item model.
   */
  itemModelLookup: TreeItemKeyed<TItem>;
  /**
   * Maps each item key to its computed metadata (level, parent, disabled, etc.).
   */
  itemMetaLookup: TreeItemKeyed<TreeItemMeta>;
  /**
   * Maps each item key to the values of its children, in order.
   * The root's children are keyed by `TREE_VIEW_ROOT_PARENT_ID`.
   */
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

/** The filter inputs `Tree.FilterProvider` passes to the store. */
export interface TreeFilterOptions<TItem = any> {
  /** The trimmed query. */
  query: string;
  filter: TreeFilterFunction<TItem> | null;
  filteredItems: readonly TItem[] | undefined;
  mode: TreeFilterMode;
}

/** Expansion changes the user made while filtering, applied over the filter-forced expansion. */
export interface TreeFilterExpansionOverrides {
  /** The filter session the overrides belong to; they are ignored once the filter inputs change. */
  session: object;
  /** `false` collapses a row the filter expands; `true` expands a row the filter keeps collapsed. */
  values: ReadonlyMap<TreeItemValue, boolean>;
  /** The rows whose collapse also collapsed them in the model, which expanding them again restores. */
  modelCollapsedIds: ReadonlySet<TreeItemValue>;
}

/**
 * The hierarchy as the tree presents it. Features that change the presentation
 * without changing the items, such as filtering, derive it from the canonical
 * lookups with a {@link TreeViewTransform}.
 */
export interface TreeView {
  /** Maps each parent to its presented children, in order. */
  childrenLookup: TreeParentKeyed<TreeItemValue[]>;
  /** The expanded items as presented. */
  expandedSet: ReadonlySet<TreeItemValue>;
  /**
   * Whether the view departs from the canonical hierarchy. Group transitions
   * assume the canonical hierarchy, so they pause while it does.
   */
  transformed: boolean;
}

/**
 * Derives a view from the previous one. Must return the same object while its
 * inputs are unchanged so the selectors derived from the view stay memoized.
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

/**
 * The full store state for the Tree component.
 */
export interface TreeState<TItem = any> extends TreeItemsState<TItem> {
  /**
   * Whether the entire tree is disabled
   */
  disabled: boolean;
  /**
   * The item models the tree renders from.
   */
  items: readonly TItem[];
  /**
   * The raw `items` prop; `undefined` when the tree is uncontrolled. See
   * `expandedValueProp` — a mutation commits `items` internally only while this
   * is `undefined`, so a controlled tree that does not feed a change back stays
   * exactly as its parent rendered it.
   */
  itemsProp: readonly TItem[] | undefined;
  /** The active normalized collection descriptor, tracked by identity. */
  itemCollection: InternalTreeItemCollection<TItem>;
  /** Derives the presented view; installed by `Tree.FilterProvider`. */
  viewTransform: TreeViewTransform | undefined;
  /** The filter inputs; `undefined` until `Tree.FilterProvider` installs filtering. */
  filterOptions?: TreeFilterOptions<TItem> | undefined;
  /**
   * Whether focus that comes back into the tree returns to the item it left, as in the APG
   * grid pattern, rather than to the default tab stop, as in the APG tree view pattern.
   * Set by `Tree.ActionProvider`.
   */
  focusReturnsToLastItem?: boolean | undefined;
  /** Expansion changes the user made during the current filter session. */
  filterExpansionOverrides?: TreeFilterExpansionOverrides | undefined;
  /** The id of the rendered list, published for `Tree.Input` to reference. */
  listId?: string | undefined;
  /** The id of `Tree.Label`, which names the list. */
  labelId?: string | undefined;
  /** The id of `Tree.Empty`, which describes the list while the tree is empty. */
  emptyId?: string | undefined;
  /**
   * The values of the currently expanded items.
   */
  expandedValue: readonly TreeItemValue[];
  /**
   * The controlled `expandedValue` prop, or `undefined` when uncontrolled.
   * Internal expansion state is only mutated when this is `undefined`; otherwise
   * the prop drives `expandedValue` (synced via an observer in the store).
   */
  expandedValueProp: readonly TreeItemValue[] | undefined;
  /**
   * Whether clicking anywhere on an item row toggles expansion
   */
  expandOnClick: boolean;
  /**
   * The minimum time between two commits of `applyTransaction()`, in milliseconds.
   */
  transactionThrottle: number;
  /**
   * Currently selected items.
   * - `TreeItemValue | null` with single selection
   * - `TreeItemValue[]` with multiple selection
   */
  selectedValue: TreeItemValue | null | readonly TreeItemValue[];
  /**
   * The controlled `selectedValue` prop, or `undefined` when uncontrolled.
   * Internal selection state is only mutated when this is `undefined`; otherwise
   * the prop drives `selectedValue` (synced via an observer in the store).
   */
  selectedValueProp: TreeItemValue | null | readonly TreeItemValue[] | undefined;
  /**
   * Whether multiple items can be selected, and how a press affects the selection.
   */
  multiple: TreeMultiple;
  /** Whether selection follows keyboard navigation. */
  activateOnFocus: boolean;
  /**
   * How checking an item, with its checkbox or `setItemSelection()`, propagates through the
   * hierarchy.
   */
  checkboxSelectionPropagation: TreeCheckboxSelectionPropagation;
  /**
   * The value of the currently focused item, or null
   */
  focusedItemValue: TreeItemValue | null;
  /**
   * The item that held focus when focus last left the tree. When it leaves the view
   * with the focus, such as with a menu opened from it, focus comes back to it or to
   * the row that replaced it.
   */
  lastFocusedItemValue: TreeItemValue | null;
  /**
   * Whether disabled items can receive focus. Nothing in a disabled tree can.
   */
  itemFocusableWhenDisabled: boolean;
  /**
   * The layout direction of the tree
   */
  direction: 'ltr' | 'rtl';
  /** The groups whose transition wrapper still renders their children. */
  groupTransitions: TreeItemKeyed<TreeTransitionGroup>;
  /** How many active `Tree.LinkAction` parts each item renders. */
  activeLinkCounts: TreeItemKeyed<number>;
  /**
   * The most cells a rendered row has, with `Tree.ActionProvider`, so a group label spans
   * them all.
   */
  maxCellCount: number;
  /**
   * Whether the consumer passed `onItemsChange`. The store's context always holds
   * a stable wrapper for it, so checking that would never tell a supplied handler
   * from an absent one — which is what the controlled-`items` warning needs.
   */
  hasItemsChangeHandler: boolean;
  /** The latest change `Tree.Status` announces. */
  statusChange: TreeStatusChange | null;
  /** How many `Tree.Empty` parts are mounted, which announce that nothing matches instead of `Tree.Status`. */
  emptyCount?: number | undefined;
  /**
   * How many components call `useVisibleItems`. While one does, the rows rendered can be a
   * part of the items in view, such as in a virtualized list, so the list holds focus for a
   * row that isn't rendered.
   */
  visibleItemsHookCount: number;
  /**
   * How many rows of the item with the tab stop are mounted. Only counted while a component
   * calls `useVisibleItems`.
   */
  renderedTabStopCount: number;
}

/**
 * Non-reactive context values stored alongside state in the TreeStore.
 */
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

/**
 * Keys from TreeState that have default values applied by TreeRoot.
 * TreeStoreParameters picks them as required; TreeRootProps makes them optional again.
 */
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
  /** The active normalized collection descriptor. */
  itemCollection: InternalTreeItemCollection<TItem>;
  /**
   * The items to render.
   * Each item must have a unique identifier.
   *
   * Controlled: the component renders exactly what is passed and never changes it on
   * its own. Anything that would modify the model, such as the `actionsRef`
   * mutation methods, reports
   * through `onItemsChange`, and only shows up once the new items come back in
   * through this prop.
   *
   * To let the component own the items, use the `defaultItems` prop instead.
   */
  items?: readonly TItem[] | undefined;
  /**
   * The items that are initially rendered.
   *
   * To render a controlled component, use the `items` prop instead.
   */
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
  /**
   * The direction of the tree layout.
   */
  direction: 'ltr' | 'rtl';
  /**
   * A ref to the root element of the tree.
   */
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
  // --- Queries ---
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

  // --- Mutations ---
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

  // --- Expansion / selection / focus ---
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
