import { createSelectorMemoized, createSelectorMemoizedWithOptions } from '@base-ui/utils/store';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { activeElement } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { warn } from '@base-ui/utils/warn';
import { TREE_VIEW_ROOT_PARENT_ID } from '../store/types';
import type {
  TreeDefaultItem,
  TreeFilterExpansionOverrides,
  TreeFilterMode,
  TreeItemValue,
  TreeParentKeyed,
  TreeParentLookupKey,
  TreeMultiple,
  TreeState,
  TreeView,
} from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import { EMPTY_SET, selectors } from '../store/selectors';
import { createLookup } from '../utils/lookup';
import { getItemKey } from '../utils/itemKey';
import { haveSameMembers } from '../utils/haveSameMembers';

const EMPTY_OVERRIDES: Omit<TreeFilterExpansionOverrides, 'session'> = {
  values: new Map(),
  modelCollapsedIds: EMPTY_SET,
};

interface TreeFilterResult {
  /** Whether the filter changes the view. */
  active: boolean;
  mode: TreeFilterMode;
  /** The exact matches in canonical preorder. */
  matchIds: readonly TreeItemValue[];
  matchSet: ReadonlySet<TreeItemValue>;
  /** The `filteredItems` entries missing from the canonical items. Empty in production. */
  unknownMatchIds: readonly TreeItemValue[];
  /** The matches with their ancestors and descendants, in `hide-non-matches` mode only. */
  retainedItemIds: ReadonlySet<TreeItemValue> | null;
  /** The expandable items that are or contain a match. */
  expandedSet: ReadonlySet<TreeItemValue>;
}

const INACTIVE_RESULT: TreeFilterResult = {
  active: false,
  mode: 'hide-non-matches',
  matchIds: EMPTY_ARRAY,
  matchSet: EMPTY_SET,
  unknownMatchIds: EMPTY_ARRAY,
  retainedItemIds: null,
  expandedSet: EMPTY_SET,
};

/**
 * The ids of the `filteredItems` entries, without duplicates, or `undefined`
 * without external filtering. The same ids keep the same array, so an inline
 * `filteredItems` neither matches the items again nor starts a new filter session.
 */
const externalMatchIdsSelector = createSelectorMemoizedWithOptions({
  memoizeOptions: {
    resultEqualityCheck: (
      a: readonly TreeItemValue[] | undefined,
      b: readonly TreeItemValue[] | undefined,
    ) => a === b || (a !== undefined && b !== undefined && haveSameMembers(a, b)),
  },
})(
  (state: TreeState) => state.filterOptions?.filteredItems,
  (state: TreeState) => state.itemCollection,
  (filteredItems, itemCollection): readonly TreeItemValue[] | undefined => {
    if (filteredItems === undefined) {
      return undefined;
    }
    const keys = new Set<string>();
    const ids: TreeItemValue[] = [];
    for (const item of filteredItems) {
      const id = itemCollection.itemToValue(item);
      const key = getItemKey(id);
      if (!keys.has(key)) {
        keys.add(key);
        ids.push(id);
      }
    }
    return ids;
  },
);

// Matching runs against the canonical items, so an expansion change never
// re-runs the filter function.
const filterResultSelector = createSelectorMemoized(
  (state: TreeState) => state.filterOptions?.query,
  (state: TreeState) => state.filterOptions?.filter,
  (state: TreeState) => state.filterOptions?.mode,
  externalMatchIdsSelector,
  (state: TreeState) => state.itemModelLookup,
  (state: TreeState) => state.itemMetaLookup,
  (state: TreeState) => state.itemOrderedChildValuesLookup,
  (
    query,
    filter,
    mode,
    externalMatchIds,
    modelLookup,
    metaLookup,
    childrenLookup,
  ): TreeFilterResult => {
    // `undefined` until the provider syncs its options.
    if (query === undefined || mode === undefined) {
      return INACTIVE_RESULT;
    }
    if (externalMatchIds === undefined && (filter == null || query === '')) {
      return INACTIVE_RESULT;
    }

    const externalMatchKeys = new Set<string>();
    const unknownMatchIds: TreeItemValue[] = [];
    if (externalMatchIds !== undefined) {
      for (const id of externalMatchIds) {
        const key = getItemKey(id);
        externalMatchKeys.add(key);
        // Only for the development warning.
        if (process.env.NODE_ENV !== 'production' && metaLookup[key] == null) {
          unknownMatchIds.push(id);
        }
      }
    }

    const matchIds: TreeItemValue[] = [];
    const matchSet = new Set<TreeItemValue>();
    const retainedItemIds = mode === 'hide-non-matches' ? new Set<TreeItemValue>() : null;
    const expandedSet = new Set<TreeItemValue>();

    // Iterative depth-first walk: matches are recorded in preorder, while
    // `containsMatch` bubbles up once all of an item's children are done.
    interface VisitFrame {
      itemValue: TreeItemValue;
      key: string;
      ancestorMatches: boolean;
      entered: boolean;
      containsMatch: boolean;
      /** Whether the item has children. */
      hasLoadedChildren: boolean;
      parent: VisitFrame | null;
    }
    const pending: VisitFrame[] = [];
    const pushChildren = (
      children: readonly TreeItemValue[] | undefined,
      ancestorMatches: boolean,
      parent: VisitFrame | null,
    ) => {
      if (children == null) {
        return;
      }
      for (let index = children.length - 1; index >= 0; index -= 1) {
        pending.push({
          itemValue: children[index],
          key: getItemKey(children[index]),
          ancestorMatches,
          entered: false,
          containsMatch: false,
          hasLoadedChildren: false,
          parent,
        });
      }
    };
    pushChildren(childrenLookup[TREE_VIEW_ROOT_PARENT_ID], false, null);
    while (pending.length > 0) {
      const frame = pending[pending.length - 1];

      if (!frame.entered) {
        frame.entered = true;
        const { key } = frame;
        const meta = metaLookup[key];
        const children = childrenLookup[key];
        const exactMatch =
          meta != null &&
          (externalMatchIds !== undefined
            ? externalMatchKeys.has(key)
            : filter!(meta.label, query, modelLookup[key]));
        if (exactMatch) {
          matchIds.push(frame.itemValue);
          matchSet.add(frame.itemValue);
        }
        frame.containsMatch = exactMatch;
        frame.hasLoadedChildren = !!meta?.expandable && !!children?.length;
        pushChildren(children, frame.ancestorMatches || exactMatch, frame);
        continue;
      }

      pending.pop();
      const { itemValue, ancestorMatches, containsMatch } = frame;
      if (containsMatch && frame.parent !== null) {
        frame.parent.containsMatch = true;
      }
      if (retainedItemIds !== null && (ancestorMatches || containsMatch)) {
        retainedItemIds.add(itemValue);
      }
      // A leaf has nothing to expand.
      if (containsMatch && frame.hasLoadedChildren) {
        expandedSet.add(itemValue);
      }
    }

    return {
      active: true,
      mode,
      matchIds,
      matchSet,
      unknownMatchIds,
      retainedItemIds,
      expandedSet,
    };
  },
);

/** A visible expansion change planned by {@link TreeFilteringPlugin.planItemsExpansion}. */
interface TreeFilterExpansionPlan {
  /** The items whose expansion model must also change. */
  modelItemIds: TreeItemValue[];
  /** Writes the filter's part of the change. */
  apply: () => void;
}

/**
 * Identifies the current filter session: a new object whenever what decides the
 * matches changes, including when the same query is typed again after being
 * changed. That is the external matches when set, otherwise the query, and the
 * mode. The filter function is left out so an inline function does not discard
 * the user's expansion changes on every render.
 */
const filterSessionSelector = createSelectorMemoized(
  (state: TreeState) => externalMatchIdsSelector(state) ?? state.filterOptions?.query,
  (state: TreeState) => state.filterOptions?.mode,
  (matchSource, mode) => ({ matchSource, mode }),
);

function getSessionOverrides(state: TreeState): Omit<TreeFilterExpansionOverrides, 'session'> {
  const overrides = state.filterExpansionOverrides;
  return overrides != null && overrides.session === filterSessionSelector(state)
    ? overrides
    : EMPTY_OVERRIDES;
}

const expansionOverridesSelector = (state: TreeState): ReadonlyMap<TreeItemValue, boolean> =>
  getSessionOverrides(state).values;

function projectExpansion(
  view: TreeView,
  result: TreeFilterResult,
  overrides: ReadonlyMap<TreeItemValue, boolean>,
): ReadonlySet<TreeItemValue> {
  // `collapse-non-matches` ignores the expansion model; the other modes add
  // the filter's expansion to it.
  const modelDriven = result.mode !== 'collapse-non-matches';
  const base = modelDriven ? view.expandedSet : result.expandedSet;
  let expanded: Set<TreeItemValue> | null = null;
  if (modelDriven && result.expandedSet.size > 0) {
    expanded = new Set(base);
    for (const itemValue of result.expandedSet) {
      expanded.add(itemValue);
    }
  }
  if (overrides.size > 0) {
    expanded ??= new Set(base);
    for (const [itemValue, isExpanded] of overrides) {
      if (isExpanded) {
        expanded.add(itemValue);
      } else if (!modelDriven || !view.expandedSet.has(itemValue)) {
        // A collapse override only hides the filter's forced expansion; an item
        // the expansion model itself expands stays expanded.
        expanded.delete(itemValue);
      }
    }
  }
  return expanded ?? base;
}

type TreeHierarchy = Pick<TreeView, 'childrenLookup'>;

function projectHierarchy(view: TreeView, retained: ReadonlySet<TreeItemValue>): TreeHierarchy {
  const childrenLookup: TreeParentKeyed<TreeItemValue[]> = createLookup();
  const isRetained = (itemValue: TreeItemValue) => retained.has(itemValue);
  const projectChildren = (parentKey: TreeParentLookupKey) => {
    const children = view.childrenLookup[parentKey];
    if (children == null || children.length === 0) {
      return;
    }
    if (children.every(isRetained)) {
      // Nothing excluded: keep the incoming arrays so their identities hold.
      childrenLookup[parentKey] = children;
      return;
    }
    const projected = children.filter(isRetained);
    if (projected.length > 0) {
      childrenLookup[parentKey] = projected;
    }
  };
  projectChildren(TREE_VIEW_ROOT_PARENT_ID);
  for (const itemValue of retained) {
    projectChildren(getItemKey(itemValue));
  }

  return { childrenLookup };
}

/**
 * Filters the tree for `Tree.FilterProvider`: matches items against the
 * `filterOptions` the provider syncs into the store, and projects the view that
 * presents them.
 */
export class TreeFilteringPlugin<TItem = TreeDefaultItem> {
  /** Adds filtering to a store. Installed by `Tree.FilterProvider`. */
  static install(store: TreeStore<any, any>) {
    if (store.filtering == null) {
      store.filtering = new TreeFilteringPlugin(store);
    }
  }

  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private inputElement: HTMLInputElement | null = null;

  private projection: {
    result: TreeFilterResult;
    overrides: ReadonlyMap<TreeItemValue, boolean>;
    view: TreeView;
    output: TreeView;
  } | null = null;

  /** The hierarchy of the last projection, which an expansion change keeps. */
  private hierarchy: {
    view: TreeView;
    retained: ReadonlySet<TreeItemValue>;
    output: TreeHierarchy;
  } | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    store.set('viewTransform', this.transform);

    // The `void`s below: store-lifetime subscriptions, like the store's own.
    if (process.env.NODE_ENV !== 'production') {
      void store.observe(
        (state) => filterResultSelector(state).unknownMatchIds,
        (unknownIds) => this.warnUnknownFilteredItemIds(unknownIds),
      );
    }
    // Also keeps the session memoized across states that don't read it, such
    // as while the query is empty.
    void store.observe(filterSessionSelector, (session) => {
      const overrides = store.state.filterExpansionOverrides;
      if (overrides != null && overrides.session !== session) {
        store.set('filterExpansionOverrides', undefined);
      }
    });
    void store.observe(selectors.isViewTransformed, (transformed) => {
      if (transformed) {
        // Stop animations, but keep the controls of rows that still match mounted.
        const groups = Object.entries(store.state.groupTransitions);
        const retained = groups.filter(([, group]) => group.type === 'retained');
        if (retained.length !== groups.length) {
          store.set('groupTransitions', Object.fromEntries(retained));
        }
      }
    });
  }

  private transform = (state: TreeState, view: TreeView): TreeView => {
    const result = filterResultSelector(state);
    if (!result.active) {
      return view;
    }
    const overrides = expansionOverridesSelector(state);
    const cached = this.projection;
    if (cached?.result === result && cached.overrides === overrides && cached.view === view) {
      return cached.output;
    }
    const retained = result.retainedItemIds;
    const output: TreeView = {
      ...(retained === null ? view : this.getHierarchy(view, retained)),
      expandedSet: projectExpansion(view, result, overrides),
      transformed: true,
    };
    this.projection = { result, overrides, view, output };
    return output;
  };

  private getHierarchy(view: TreeView, retained: ReadonlySet<TreeItemValue>): TreeHierarchy {
    const cached = this.hierarchy;
    if (cached?.retained === retained && cached.view.childrenLookup === view.childrenLookup) {
      return cached.output;
    }
    const output = projectHierarchy(view, retained);
    this.hierarchy = { view, retained, output };
    return output;
  }

  public isActive = (state: TreeState): boolean => filterResultSelector(state).active;

  /** The current filter session, a new object whenever what decides the matches changes. */
  public getSession = filterSessionSelector;

  /** The number of items matching the filter, or `null` while it is inactive. */
  public getMatchCount = (state: TreeState): number | null => {
    const result = filterResultSelector(state);
    return result.active ? result.matchIds.length : null;
  };

  public isItemMatch = (state: TreeState, itemValue: TreeItemValue): boolean =>
    filterResultSelector(state).matchSet.has(itemValue);

  /** Whether the filter is active and nothing matches it. */
  public hasNoMatches = (state: TreeState): boolean => {
    const result = filterResultSelector(state);
    return result.active && result.matchIds.length === 0;
  };

  /**
   * Plans a user expansion change to the rows whose visible expansion the filter
   * decides: filter-expanded rows, or any row in `collapse-non-matches` mode,
   * which ignores the expansion model. The change is view state for the current
   * filter session only, so it fires no callbacks. Call `apply` once the model
   * change is accepted, so that a canceled change leaves the view as it was.
   *
   * @returns The items whose expansion model must also change, and `apply`, which
   * writes the filter's part of the change.
   */
  public planItemsExpansion(
    itemValues: readonly TreeItemValue[],
    isExpanded: boolean,
  ): TreeFilterExpansionPlan | undefined {
    const { state } = this.store;
    const result = filterResultSelector(state);
    if (!result.active) {
      return undefined;
    }
    const session = filterSessionSelector(state);
    const modelDriven = result.mode !== 'collapse-non-matches';
    const current = getSessionOverrides(state);
    // The override each row gets, or `null` to remove it.
    const updates: [TreeItemValue, boolean | null][] = [];
    // The rows to add to (`true`) or remove from (`false`) `modelCollapsedIds`.
    const modelCollapses: [TreeItemValue, boolean][] = [];
    const modelItemIds: TreeItemValue[] = [];
    for (const itemValue of itemValues) {
      const filterExpanded = result.expandedSet.has(itemValue);
      if (modelDriven && !filterExpanded) {
        modelItemIds.push(itemValue);
        continue;
      }
      const overridden = isExpanded !== filterExpanded;
      if (
        overridden ? current.values.get(itemValue) !== isExpanded : current.values.has(itemValue)
      ) {
        updates.push([itemValue, overridden ? isExpanded : null]);
      }
      if (!modelDriven) {
        continue;
      }
      // Collapsing a filter-expanded row must also collapse it in the model when
      // the model expands it too, and expanding it again must restore that.
      // Otherwise, expanding it is already visible.
      if (!isExpanded) {
        modelItemIds.push(itemValue);
        if (selectors.isItemModelExpanded(state, itemValue)) {
          modelCollapses.push([itemValue, true]);
        }
      } else if (current.modelCollapsedIds.has(itemValue)) {
        modelItemIds.push(itemValue);
        modelCollapses.push([itemValue, false]);
      }
    }
    const apply = () => {
      // A controlled parent can switch filters synchronously in onExpandedValueChange.
      if (
        (updates.length === 0 && modelCollapses.length === 0) ||
        session !== filterSessionSelector(this.store.state)
      ) {
        return;
      }
      const previous = getSessionOverrides(this.store.state);
      const values = new Map(previous.values);
      for (const [itemValue, value] of updates) {
        if (value == null) {
          values.delete(itemValue);
        } else {
          values.set(itemValue, value);
        }
      }
      const modelCollapsedIds = new Set(previous.modelCollapsedIds);
      for (const [itemValue, collapsed] of modelCollapses) {
        if (collapsed) {
          modelCollapsedIds.add(itemValue);
        } else {
          modelCollapsedIds.delete(itemValue);
        }
      }
      this.store.set('filterExpansionOverrides', {
        session,
        values,
        modelCollapsedIds,
      });
    };
    return { modelItemIds, apply };
  }

  /** The first visible, focusable match from the start, or from the end for `'last'`. */
  public getFocusableMatch(state: TreeState, from: 'first' | 'last'): TreeItemValue | null {
    const { matchIds } = filterResultSelector(state);
    return from === 'first'
      ? findFocusableMatch(state, matchIds, 0, 1)
      : findFocusableMatch(state, matchIds, matchIds.length - 1, -1);
  }

  /**
   * Moves focus from the input into the tree: to the first or last match while
   * filtering, otherwise to the row that holds the tree's tab stop.
   *
   * @returns Whether a row received focus.
   */
  public focusTree(from: 'first' | 'last', event: KeyboardEvent): boolean {
    const { state } = this.store;
    // Some modes still show rows when nothing matches.
    const target =
      (filterResultSelector(state).active ? this.getFocusableMatch(state, from) : null) ??
      selectors.tabbableItemValue(state);
    if (target == null) {
      return false;
    }
    this.store.interaction.navigateTo(target, event);
    return true;
  }

  public registerInput(element: HTMLInputElement): () => void {
    this.inputElement = element;
    return () => {
      if (this.inputElement === element) {
        this.inputElement = null;
      }
    };
  }

  /**
   * Moves focus to the input, with the caret at the end, so a character typed
   * on a row continues the query.
   *
   * @returns Whether the input received focus.
   */
  public focusInput(): boolean {
    const input = this.inputElement;
    if (input == null || input.disabled || input.readOnly) {
      return false;
    }
    input.focus();
    if (activeElement(ownerDocument(input)) !== input) {
      return false;
    }
    const end = input.value.length;
    input.setSelectionRange(end, end);
    return true;
  }

  private warnUnknownFilteredItemIds(unknownIds: readonly TreeItemValue[]): void {
    if (process.env.NODE_ENV === 'production' || unknownIds.length === 0) {
      return;
    }
    warn(
      `Tree.FilterProvider received \`filteredItems\` containing item values that do not exist ` +
        `in the tree: ${unknownIds.map(String).join(', ')}. These matches are ignored ` +
        'because filtered items must first exist in `items` or `defaultItems`.',
    );
  }
}

/** The first match from `start`, stepping by `step`, that focus can move to. */
function findFocusableMatch(
  state: TreeState,
  matchIds: readonly TreeItemValue[],
  start: number,
  step: 1 | -1,
): TreeItemValue | null {
  for (let index = start; index >= 0 && index < matchIds.length; index += step) {
    if (selectors.isItemFocusTarget(state, matchIds[index])) {
      return matchIds[index];
    }
  }
  return null;
}
