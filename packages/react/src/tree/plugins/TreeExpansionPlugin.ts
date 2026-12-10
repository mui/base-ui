import * as ReactDOM from 'react-dom';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { NOOP } from '@base-ui/utils/empty';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type {
  TreeItemValue,
  TreeRootExpansionChangeEventReason,
  TreeMultiple,
  TreeDefaultItem,
  TreeState,
} from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import type { TreeFilterExpansionPlan } from './TreeFilteringPlugin';
import {
  areAncestorsExpanded,
  effectiveExpandedItemsSetSelector,
  selectors,
} from '../store/selectors';
import { cloneLookup } from '../utils/lookup';
import { getItemIdKey } from '../utils/itemIdKey';
import { forEachDescendant, getVisibleDescendants } from '../utils/forEachDescendant';
import { haveSameMembers } from '../utils/haveSameMembers';
import { NestedChanges } from '../utils/NestedChanges';

export class TreeExpansionPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /**
   * Mounted `Tree.GroupTransition` instances, counted per row item ID key. Only
   * a row that renders one animates its children: the list moves them into
   * the transition, so animating any other row would hide them for good.
   */
  private groupTransitionCounts = new Map<string, number>();

  /** The latest event whose expansion change called `eventDetails.allowPropagation()`. */
  private propagationAllowedEvent: Event | undefined = undefined;

  /** The actions called while a change is written, which run once it is. */
  private nestedChanges = new NestedChanges();

  /**
   * The ids a removal dropped from a controlled `expandedValue`, and the prop they were
   * dropped from. The prop holds them until the parent applies the removal, so a change
   * made meanwhile must not report them again.
   */
  private prunedIds: { prop: readonly TreeItemValue[]; ids: ReadonlySet<TreeItemValue> } | null =
    null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /**
   * Registers a mounted `Tree.GroupTransition` rendered by the row of `itemValue`.
   * Returns a dispose function to call on unmount.
   */
  public registerGroupTransition = (itemValue: TreeItemValue): (() => void) => {
    const key = getItemIdKey(itemValue);
    this.groupTransitionCounts.set(key, (this.groupTransitionCounts.get(key) ?? 0) + 1);
    return () => {
      const count = (this.groupTransitionCounts.get(key) ?? 0) - 1;
      if (count > 0) {
        this.groupTransitionCounts.set(key, count);
        return;
      }
      this.groupTransitionCounts.delete(key);
      // Nothing is left to finish this group's transition and release its children.
      if (this.store.state.animatingGroups[key] != null) {
        this.completeGroupTransition(itemValue);
      }
    };
  };

  public canToggleItemExpansion = (itemValue: TreeItemValue): boolean => {
    return (
      !selectors.isItemDisabled(this.store.state, itemValue) &&
      selectors.isItemExpandable(this.store.state, itemValue)
    );
  };

  public setItemExpansion = (
    itemValue: TreeItemValue,
    shouldBeExpanded: boolean | undefined,
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
  ) => {
    const isExpandedBefore = selectors.isItemModelExpanded(this.store.state, itemValue);
    // A toggle flips what the user sees, which differs from the model while a
    // filter forces rows open or, in `collapse-non-matches` mode, closed.
    const cleanShouldBeExpanded =
      shouldBeExpanded ?? !selectors.isItemExpanded(this.store.state, itemValue);

    const viewChange = this.planVisibleExpansion([itemValue], cleanShouldBeExpanded);
    const commitModel = viewChange.modelItemIds.length > 0;
    if (commitModel && isExpandedBefore === cleanShouldBeExpanded) {
      viewChange.apply();
      return;
    }

    if (commitModel) {
      this.applyItemExpansion(itemValue, cleanShouldBeExpanded, reason, event, viewChange.apply);
    } else {
      viewChange.apply();
    }
  };

  /**
   * Plans a change to the visible expansion. While filtering, the filter decides
   * part of it, writes that part with `apply` once the change is accepted, and
   * returns the rows whose model must change too; otherwise the model is all of it.
   */
  private planVisibleExpansion(
    itemValues: TreeItemValue[],
    isExpanded: boolean,
  ): TreeFilterExpansionPlan {
    return (
      this.store.filtering?.planItemsExpansion(itemValues, isExpanded) ?? {
        modelItemIds: itemValues,
        apply: NOOP,
      }
    );
  }

  /** Whether the expansion change caused by `event` called `eventDetails.allowPropagation()`. */
  public isPropagationAllowed = (event: Event): boolean => this.propagationAllowedEvent === event;

  /** Toggles an item's expansion when it can be toggled. Returns whether it could. */
  public toggleItemExpansion = (
    itemValue: TreeItemValue,
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
  ): boolean => {
    if (!this.canToggleItemExpansion(itemValue)) {
      return false;
    }
    this.setItemExpansion(itemValue, undefined, reason, event);
    return true;
  };

  /**
   * Toggles an item together with its descendants, like Option-clicking a macOS
   * disclosure triangle: a collapsed item expands with every descendant that can
   * be toggled, and an expanded one collapses with them, so expanding it again
   * later shows its children collapsed. Returns whether the item could be toggled.
   */
  public toggleSubtreeExpansion = (
    itemValue: TreeItemValue,
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
  ): boolean => {
    if (!this.canToggleItemExpansion(itemValue)) {
      return false;
    }
    if (selectors.isItemExpanded(this.store.state, itemValue)) {
      this.collapseAll(reason, itemValue, event);
    } else {
      this.expandAll(reason, itemValue, event);
    }
    return true;
  };

  private applyItemExpansion = (
    itemValue: TreeItemValue,
    shouldBeExpanded: boolean,
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
    applyView?: () => void,
  ) => {
    // No-op when the item is already in the target state.
    if (selectors.isItemModelExpanded(this.store.state, itemValue) === shouldBeExpanded) {
      applyView?.();
      return;
    }

    const oldExpanded = this.store.state.expandedValue;
    this.commitExpansion(
      shouldBeExpanded ? [...oldExpanded, itemValue] : oldExpanded.filter((id) => id !== itemValue),
      reason,
      event,
      oldExpanded,
      applyView,
    );
  };

  /**
   * Called when a group transition animation completes.
   * Removes the animating group entry, causing the wrapper to be removed from the DOM.
   */
  public completeGroupTransition = (parentValue: TreeItemValue) => {
    const rest = cloneLookup(this.store.state.animatingGroups);
    delete rest[getItemIdKey(parentValue)];
    this.store.set('animatingGroups', rest);
  };

  /**
   * Ends the expand transitions that render the row of `itemValue`, so the row is in its
   * final place before the keyboard moves focus to it or into it. Rows render inside
   * the transition's wrapper and are replaced once it ends, which would move focus
   * from a control back to its row and drop the unsaved value of an input.
   * Call it from event handlers only: it renders the change synchronously.
   */
  public settleItem = (itemValue: TreeItemValue): void => {
    const groups = Object.values(this.store.state.animatingGroups).filter(
      (group) => group.type === 'expanding' && group.childValues.includes(itemValue),
    );
    if (groups.length === 0) {
      return;
    }
    ReactDOM.flushSync(() => {
      for (const group of groups) {
        this.completeGroupTransition(group.parentValue);
      }
    });
  };

  public expandAllSiblings = (
    itemValue: TreeItemValue,
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
  ) => {
    const meta = selectors.itemMeta(this.store.state, itemValue);
    if (meta == null) {
      return;
    }

    // While filtering, the siblings the filter hides stay as they are.
    const siblings = selectors.projectedItemOrderedChildrenIds(this.store.state, meta.parentValue);
    const candidates = siblings.filter(
      (child) =>
        this.canToggleItemExpansion(child) && !selectors.isItemExpanded(this.store.state, child),
    );

    const viewChange = this.planVisibleExpansion(candidates, true);
    this.expandItems(candidates, reason, event, new Set(viewChange.modelItemIds), viewChange.apply);
  };

  /**
   * Expands every expandable item, or, with `rootId`, the item and those of its
   * descendants that can be toggled.
   */
  public expandAll = (
    reason: TreeRootExpansionChangeEventReason,
    rootId?: TreeItemValue,
    event?: Event,
  ): void => {
    const { state } = this.store;
    const expandedSet = selectors.expandedItemsSet(state);
    const expandable: TreeItemValue[] = [];
    if (rootId === undefined) {
      for (const meta of Object.values(selectors.itemMetaLookup(state))) {
        if (meta.expandable) {
          expandable.push(meta.value);
        }
      }
    } else {
      for (const itemValue of this.getSubtreeIds(rootId)) {
        if (this.canToggleItemExpansion(itemValue)) {
          expandable.push(itemValue);
        }
      }
    }
    // While filtering, the rows the filter shows collapsed expand in its view too.
    const viewChange = this.planVisibleExpansion(
      expandable.filter((itemValue) => !selectors.isItemExpanded(state, itemValue)),
      true,
    );
    this.expandItems(
      expandable.filter((itemValue) => !expandedSet.has(itemValue)),
      reason,
      event,
      // A subtree toggle is a user interaction, so like a single toggle it leaves
      // the model alone where the filter view decides the expansion.
      rootId === undefined ? undefined : new Set(viewChange.modelItemIds),
      viewChange.apply,
    );
  };

  /** Collapses every item, or, with `rootId`, the item and its descendants. */
  public collapseAll = (
    reason: TreeRootExpansionChangeEventReason,
    rootId?: TreeItemValue,
    event?: Event,
  ) => {
    const oldExpanded = this.store.state.expandedValue;
    const effectiveExpanded = [...effectiveExpandedItemsSetSelector(this.store.state)];
    if (rootId === undefined) {
      const viewChange = this.planVisibleExpansion(effectiveExpanded, false);
      if (oldExpanded.length === 0) {
        viewChange.apply();
        return;
      }
      this.commitExpansion([], reason, event, undefined, viewChange.apply);
      return;
    }

    const subtree = new Set(this.getSubtreeIds(rootId));
    const isInSubtree = (itemValue: TreeItemValue) => subtree.has(itemValue);
    // The subtree only holds items the tree has, so this drops the detached ids too.
    const expandedInSubtree = oldExpanded.filter(isInSubtree);
    const viewChange = this.planVisibleExpansion(
      [...new Set([...effectiveExpanded.filter(isInSubtree), ...expandedInSubtree])],
      false,
    );
    // Like a single toggle, a subtree toggle leaves the model alone where the
    // filter view decides the expansion.
    const modelItemIds = new Set(viewChange.modelItemIds);
    const collapsed = new Set(expandedInSubtree.filter((itemValue) => modelItemIds.has(itemValue)));
    if (collapsed.size === 0) {
      viewChange.apply();
      return;
    }
    this.commitExpansion(
      oldExpanded.filter((itemValue) => !collapsed.has(itemValue)),
      reason,
      event,
      undefined,
      viewChange.apply,
    );
  };

  /** The item and its descendants, in tree order. */
  private getSubtreeIds(rootId: TreeItemValue): TreeItemValue[] {
    const ids = [rootId];
    forEachDescendant(this.store.state.itemOrderedChildrenIdsLookup, rootId, (itemValue) => {
      ids.push(itemValue);
    });
    return ids;
  }

  /**
   * Expands a batch of candidate items in one change. `modelItemIds` limits the
   * committed items when a filter view expanded the others itself. `applyView`
   * writes that view's part once the change is accepted.
   */
  private expandItems = (
    candidates: TreeItemValue[],
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
    modelItemIds?: ReadonlySet<TreeItemValue>,
    applyView?: () => void,
  ): void => {
    const toCommit =
      modelItemIds == null
        ? candidates
        : candidates.filter((itemValue) => modelItemIds.has(itemValue));
    if (toCommit.length > 0) {
      const newExpanded = [...this.store.state.expandedValue, ...toCommit];
      this.commitExpansion(newExpanded, reason, event, undefined, applyView);
    } else {
      applyView?.();
    }
  };

  /**
   * Commits a new `expandedValue` model: invokes `onExpandedValueChange`, then
   * writes the store unless the change was canceled. Shared by single and bulk
   * expansion changes.
   *
   * @param previousExpanded The model the group transitions start from. A single
   * toggle captures it before `onExpandedValueChange`; a bulk change reads the
   * model that callback leaves.
   * @param applyView Writes a filtered view's part of the change, once the change
   * is accepted.
   */
  private commitExpansion = (
    newExpanded: TreeItemValue[],
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
    previousExpanded?: readonly TreeItemValue[],
    applyView?: () => void,
  ) => {
    // An action called from `onExpandedValueChange` waits for the write, which would
    // overwrite it.
    this.nestedChanges.write(() => {
      const details = createChangeEventDetails(reason, event);
      const reported = this.withoutDetachedIds(newExpanded);
      // A change to items the tree doesn't have yet, such as expanding a folder
      // added in the same handler, is kept below but leaves nothing to report.
      if (!haveSameMembers(this.withoutDetachedIds(this.store.state.expandedValue), reported)) {
        // A copy, so the handler can't mutate the tree's own array.
        this.store.context.onExpandedValueChange?.([...reported], details);
      }
      if (details.isPropagationAllowed) {
        this.propagationAllowedEvent = event;
      }
      if (details.isCanceled) {
        return;
      }
      applyView?.();
      // Only persist internally when uncontrolled; when `expandedValue` is
      // controlled the prop drives the state (synced by the store observer), and
      // the transition is started from there. Animating here would play a
      // collapse the parent may never accept, leaving the children to snap back.
      if (this.store.state.expandedValueProp === undefined) {
        this.applyExpandedItems(previousExpanded ?? this.store.state.expandedValue, newExpanded);
      }
    });
  };

  /**
   * @internal Drops removed items from the expansion of `state`. Returns the
   * update to apply along with the removal, and a `dispatch` that reports the
   * change once it is applied. The removal already happened, so the change
   * can't be canceled.
   */
  public pruneRemovedItems(
    removedIds: ReadonlySet<TreeItemValue>,
    state: TreeState<TItem>,
  ): { updates: Partial<TreeState<TItem>>; dispatch: () => void } {
    const newExpanded = state.expandedValue.filter((id) => !removedIds.has(id));
    if (newExpanded.length === state.expandedValue.length) {
      return { updates: {}, dispatch: NOOP };
    }
    if (state.expandedValueProp !== undefined) {
      const ids = new Set(
        this.prunedIds?.prop === state.expandedValueProp ? this.prunedIds.ids : undefined,
      );
      for (const id of state.expandedValue) {
        if (removedIds.has(id)) {
          ids.add(id);
        }
      }
      this.prunedIds = { prop: state.expandedValueProp, ids };
    }
    const { context } = this.store;
    return {
      updates: state.expandedValueProp === undefined ? { expandedValue: newExpanded } : {},
      dispatch: () => {
        context.onExpandedValueChange?.(
          [...this.withoutDetachedIds(newExpanded)],
          createChangeEventDetails(REASONS.missing),
        );
      },
    };
  }

  public actions = {
    expandAll: () => this.nestedChanges.run(() => this.expandAll(REASONS.imperativeAction)),
    collapseAll: () => this.nestedChanges.run(() => this.collapseAll(REASONS.imperativeAction)),
    setItemExpansion: (itemValue: TreeItemValue, expanded: boolean) =>
      this.nestedChanges.run(() =>
        this.setItemExpansion(itemValue, expanded, REASONS.imperativeAction),
      ),
    isItemExpanded: (itemValue: TreeItemValue) =>
      selectors.isItemExpanded(this.store.state, itemValue),
    isItemExpandable: (itemValue: TreeItemValue) =>
      selectors.isItemExpandable(this.store.state, itemValue),
  };

  /**
   * Writes a new expansion model, with the transitions of whatever flipped
   * between `oldExpanded` and it, whether the tree asked for it or a controlled
   * parent drove it from the outside. A filtered view never animates.
   */
  public applyExpandedItems(
    oldExpanded: readonly TreeItemValue[],
    newExpanded: readonly TreeItemValue[],
  ): void {
    this.store.update({
      expandedValue: newExpanded,
      animatingGroups:
        this.buildGroupTransitionsForChange(oldExpanded, newExpanded) ??
        this.store.state.animatingGroups,
    });
  }

  /** The `animatingGroups` with the transitions of a change started, or `null` when none starts. */
  private buildGroupTransitionsForChange(
    oldExpanded: readonly TreeItemValue[],
    newExpanded: readonly TreeItemValue[],
  ): TreeState['animatingGroups'] | null {
    const { state } = this.store;
    if (this.groupTransitionCounts.size === 0 || selectors.isViewTransformed(state)) {
      return null;
    }
    const oldSet =
      oldExpanded === state.expandedValue
        ? selectors.expandedItemsSet(state)
        : new Set(oldExpanded);
    const newSet = new Set(newExpanded);
    const expanding = newExpanded.filter((itemValue) => !oldSet.has(itemValue));
    const collapsing = oldExpanded.filter((itemValue) => !newSet.has(itemValue));
    // Collected, then published once. Expanding K folders in one change used to
    // issue K store-wide notifications, each re-rendering every subscribed row.
    const groups = cloneLookup(state.animatingGroups);
    // Only the outermost group renders its rows, so a row that flips inside a
    // running group changes the rows of that group, rebuilt once at the end.
    const groupOfRow = new Map<TreeItemValue, TreeItemValue>();
    for (const group of Object.values(groups)) {
      for (const childValue of group.childValues) {
        groupOfRow.set(childValue, group.parentValue);
      }
    }
    const groupsToRebuild = new Set<TreeItemValue>();
    let changed = false;
    const startTransitions = (
      itemValues: readonly TreeItemValue[],
      shouldBeExpanded: boolean,
      expandedSet: ReadonlySet<TreeItemValue>,
    ) => {
      const covered = new Set<TreeItemValue>();
      for (const itemValue of this.getVisibleItems(itemValues, expandedSet)) {
        const groupId = groupOfRow.get(itemValue);
        if (groupId !== undefined) {
          groupsToRebuild.add(groupId);
          continue;
        }
        // Only a row that renders a `Tree.GroupTransition` animates.
        if (covered.has(itemValue) || !this.groupTransitionCounts.has(getItemIdKey(itemValue))) {
          continue;
        }
        const childValues = getVisibleDescendants(
          state.itemOrderedChildrenIdsLookup,
          itemValue,
          expandedSet,
        );
        if (childValues.length > 0) {
          for (const childValue of childValues) {
            covered.add(childValue);
            delete groups[getItemIdKey(childValue)];
          }
          groups[getItemIdKey(itemValue)] = {
            parentValue: itemValue,
            type: shouldBeExpanded ? 'expanding' : 'collapsing',
            childValues,
          };
          changed = true;
        }
      }
    };
    startTransitions(expanding, true, newSet);
    startTransitions(collapsing, false, oldSet);
    for (const parentValue of groupsToRebuild) {
      const key = getItemIdKey(parentValue);
      const group = groups[key];
      if (group != null) {
        groups[key] = {
          ...group,
          childValues: getVisibleDescendants(
            state.itemOrderedChildrenIdsLookup,
            parentValue,
            newSet,
          ),
        };
        changed = true;
      }
    }
    return changed ? groups : null;
  }

  /**
   * Keeps the running transitions in line with the hierarchy after items change.
   * An expanding group shows the current visible descendants of its parent; a
   * collapsing group keeps the rows it hides that only its parent's collapse
   * still hides, in their new order, but no row it did not show. A group that a
   * move put inside another one is dropped, as only the outer group renders rows.
   */
  public reconcileGroupTransitions = (): void => {
    const { state } = this.store;
    const entries = Object.entries(state.animatingGroups);
    if (entries.length === 0) {
      return;
    }
    const expandedSet = selectors.expandedItemsSet(state);
    const groups = cloneLookup(state.animatingGroups);
    const rows = new Set<TreeItemValue>();
    for (const [key, group] of entries) {
      let childValues: TreeItemValue[] = [];
      if (selectors.itemMeta(state, group.parentValue) != null) {
        childValues = getVisibleDescendants(
          state.itemOrderedChildrenIdsLookup,
          group.parentValue,
          expandedSet,
        );
        if (group.type === 'collapsing') {
          const exiting = new Set(group.childValues);
          childValues = childValues.filter((itemValue) => exiting.has(itemValue));
        }
      }
      for (const childValue of childValues) {
        rows.add(childValue);
      }
      groups[key] = { ...group, childValues };
    }
    let changed = false;
    for (const [key, group] of entries) {
      const { childValues } = groups[key];
      if (childValues.length === 0 || rows.has(group.parentValue)) {
        delete groups[key];
        changed = true;
      } else if (!areArraysEqual(childValues, group.childValues)) {
        changed = true;
      } else {
        groups[key] = group;
      }
    }
    if (changed) {
      this.store.set('animatingGroups', groups);
    }
  };

  /**
   * The items among `itemValues` whose ancestors are all in `expandedValue`, in tree
   * order. A single toggle reads its ancestors; a bulk change walks the visible
   * rows once.
   */
  private getVisibleItems(
    itemValues: readonly TreeItemValue[],
    expandedValue: ReadonlySet<TreeItemValue>,
  ): TreeItemValue[] {
    const { state } = this.store;
    if (itemValues.length < 2) {
      return itemValues.filter((itemValue) => {
        const meta = selectors.itemMeta(state, itemValue);
        return (
          meta != null &&
          areAncestorsExpanded(state.itemMetaLookup, meta.parentValue, expandedValue)
        );
      });
    }
    const remaining = new Set(itemValues);
    const result: TreeItemValue[] = [];
    forEachDescendant(
      state.itemOrderedChildrenIdsLookup,
      null,
      (itemValue) => {
        if (remaining.delete(itemValue)) {
          result.push(itemValue);
        }
        return remaining.size > 0;
      },
      (itemValue) => expandedValue.has(itemValue),
    );
    return result;
  }

  /**
   * Drop ids the tree no longer knows before handing the set to a consumer.
   *
   * Internal state deliberately keeps them: `items` legitimately shrinks and
   * grows (filtering), and discarding expansion on every rebuild
   * would collapse a row the moment it was filtered out. What must not happen is
   * a *callback* reporting an id that is not in the tree — a consumer storing
   * that payload would accumulate ids for items it removed long ago. The ids a
   * controlled parent passed stay: it would lose them otherwise. Not the ones a
   * removal dropped and the parent still passes because it hasn't re-rendered yet.
   */
  private withoutDetachedIds(itemValues: readonly TreeItemValue[]): readonly TreeItemValue[] {
    const { state } = this.store;
    const passedIds =
      state.expandedValueProp === undefined ? null : selectors.expandedItemsSet(state);
    if (this.prunedIds != null && this.prunedIds.prop !== state.expandedValueProp) {
      this.prunedIds = null;
    }
    const prunedIds = this.prunedIds?.ids;
    const kept = itemValues.filter(
      (itemValue) =>
        selectors.itemMeta(state, itemValue) != null ||
        (passedIds?.has(itemValue) && !prunedIds?.has(itemValue)),
    );
    return kept.length === itemValues.length ? itemValues : kept;
  }
}
