import * as ReactDOM from 'react-dom';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { REASONS } from '../../internals/reasons';
import type {
  TreeItemValue,
  TreeRootExpansionChangeEventReason,
  TreeMultiple,
  TreeDefaultItem,
  TreeState,
} from '../store/types';

import type { TreeStore } from '../store/TreeStore';
import {
  areAncestorsExpanded,
  effectiveExpandedItemsSetSelector,
  EMPTY_SET,
  selectors,
} from '../store/selectors';
import { TreeControlledValue } from '../store/controlledValue';
import { forEachDescendant, getVisibleDescendants } from '../utils/forEachDescendant';

export class TreeExpansionPlugin<TItem = TreeDefaultItem> {
  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /**
   * Only a row that renders a `Tree.GroupTransition` animates its children: the list moves them
   * into the transition, so animating any other row would hide them for good.
   */
  private groupTransitionCounts = new Map<TreeItemValue, number>();

  private propagationAllowedEvent: Event | undefined = undefined;

  /**
   * Transitions start once a change takes effect. Animating before a controlled parent passes it
   * back would play a collapse it may never accept, leaving the children to snap back.
   */
  declare public value: TreeControlledValue<
    readonly TreeItemValue[],
    never,
    TreeRootExpansionChangeEventReason
  >;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
    this.value = new TreeControlledValue(store, {
      key: 'expandedValue',
      report: (model, details) => {
        store.context.onExpandedValueChange?.(model, details);
        if (details.isPropagationAllowed) {
          this.propagationAllowedEvent = details.event;
        }
      },
      write: (model, previous) => this.applyExpandedItems(previous, model),
      // The expansion keeps the values the tree doesn't have, such as an item to add, which must
      // stay expanded once back. Only the ones a controlled parent passes are reported: a consumer
      // storing the others would keep the values of items it removed long ago.
      getKeptMissingValues: (state) =>
        state.expandedValueProp === undefined ? EMPTY_SET : selectors.expandedValueSet(state),
    });
  }

  public registerGroupTransition = (itemValue: TreeItemValue): (() => void) => {
    const counts = this.groupTransitionCounts;
    counts.set(itemValue, (counts.get(itemValue) ?? 0) + 1);
    return () => {
      const count = (counts.get(itemValue) ?? 0) - 1;
      if (count > 0) {
        counts.set(itemValue, count);
        return;
      }
      counts.delete(itemValue);
      // Nothing is left to finish this group's transition and release its children.
      if (this.store.state.groupTransitions.has(itemValue)) {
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
    // A toggle flips what the user sees, which can differ from the model while filtering.
    const expanded = shouldBeExpanded ?? !selectors.isItemExpanded(this.store.state, itemValue);
    this.changeExpansion([itemValue], expanded, reason, event);
  };

  /**
   * A filter can handle some rows entirely in the view. A bulk action also changes
   * the whole model, including rows the filter already shows in the requested state.
   * Apply the view change immediately only when there is no model change to cancel.
   */
  private changeExpansion(
    itemValues: readonly TreeItemValue[],
    expanded: boolean,
    reason: TreeRootExpansionChangeEventReason,
    event?: Event,
    bulkItems?: readonly TreeItemValue[],
  ): void {
    const state = this.value.getActionState(this.store.state, reason);
    const plan = this.store.filtering?.planItemsExpansion(itemValues, expanded);
    const modelItems = bulkItems ?? plan?.modelItemIds ?? itemValues;
    const changed = modelItems.filter(
      (id) => selectors.isItemModelExpanded(state, id) !== expanded,
    );
    if (changed.length === 0) {
      plan?.apply();
      return;
    }

    const previous = state.expandedValue;
    let next: TreeItemValue[];
    if (expanded) {
      next = [...previous, ...changed];
    } else if (changed.length === previous.length) {
      next = [];
    } else {
      const removed = new Set(changed);
      next = previous.filter((id) => !removed.has(id));
    }
    this.value.propose(next, reason, event, undefined, plan?.apply);
  }

  public isPropagationAllowed = (event: Event): boolean => this.propagationAllowedEvent === event;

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

  /** Like Option-clicking a macOS disclosure triangle. */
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

  /** `retain` keeps the wrapper of the rows mounted, once a control in them had an interaction. */
  public completeGroupTransition = (parentValue: TreeItemValue, retain = false) => {
    if (retain && this.store.state.groupTransitions.get(parentValue)?.type !== 'expanding') {
      return;
    }
    const groups = new Map(this.store.state.groupTransitions);
    if (retain) {
      groups.set(parentValue, { parentValue, type: 'retained', childValues: [] });
    } else {
      groups.delete(parentValue);
    }
    this.store.set('groupTransitions', groups);
  };

  /**
   * Puts the row in its final place before the keyboard moves focus to it or into it. Rows are
   * replaced once the transition that wraps them ends, which would move focus from a control back
   * to its row and drop the unsaved value of an input.
   * Call it from event handlers only: it renders the change synchronously.
   */
  public settleItem = (itemValue: TreeItemValue): void => {
    const groups = Array.from(this.store.state.groupTransitions.values()).filter(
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

    const siblings = selectors.projectedItemOrderedChildValues(this.store.state, meta.parentValue);
    const candidates = siblings.filter(
      (child) =>
        this.canToggleItemExpansion(child) && !selectors.isItemExpanded(this.store.state, child),
    );

    this.changeExpansion(candidates, true, reason, event);
  };

  public expandAll = (
    reason: TreeRootExpansionChangeEventReason,
    rootId?: TreeItemValue,
    event?: Event,
  ): void => {
    const state = this.value.getActionState(this.store.state, reason);
    const expandable: TreeItemValue[] = [];
    if (rootId === undefined) {
      for (const meta of selectors.itemMetaLookup(state).values()) {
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
    const collapsed = expandable.filter((id) => !selectors.isItemExpanded(state, id));
    this.changeExpansion(
      collapsed,
      true,
      reason,
      event,
      rootId === undefined ? expandable : undefined,
    );
  };

  public collapseAll = (
    reason: TreeRootExpansionChangeEventReason,
    rootId?: TreeItemValue,
    event?: Event,
  ) => {
    const state = this.value.getActionState(this.store.state, reason);
    const expanded = effectiveExpandedItemsSetSelector(state);
    if (rootId === undefined) {
      // Also drop expanded values for missing items.
      this.changeExpansion([...expanded], false, reason, event, state.expandedValue);
      return;
    }
    const subtree = this.getSubtreeIds(rootId).filter(
      (id) =>
        this.canToggleItemExpansion(id) &&
        (expanded.has(id) || selectors.isItemModelExpanded(state, id)),
    );
    this.changeExpansion(subtree, false, reason, event);
  };

  private getSubtreeIds(rootId: TreeItemValue): TreeItemValue[] {
    const ids = [rootId];
    forEachDescendant(this.store.state.itemOrderedChildValuesLookup, rootId, (itemValue) => {
      ids.push(itemValue);
    });
    return ids;
  }

  public actions = {
    expandAll: () => this.value.run(() => this.expandAll(REASONS.imperativeAction)),
    collapseAll: () => this.value.run(() => this.collapseAll(REASONS.imperativeAction)),
    setItemExpansion: (itemValue: TreeItemValue, expanded: boolean) =>
      this.value.run(() => this.setItemExpansion(itemValue, expanded, REASONS.imperativeAction)),
    isItemExpanded: (itemValue: TreeItemValue) =>
      selectors.isItemExpanded(this.store.state, itemValue),
    isItemExpandable: (itemValue: TreeItemValue) =>
      selectors.isItemExpandable(this.store.state, itemValue),
  };

  private applyExpandedItems(
    oldExpanded: readonly TreeItemValue[],
    newExpanded: readonly TreeItemValue[],
  ): void {
    this.store.update({
      expandedValue: newExpanded,
      groupTransitions:
        this.buildGroupTransitionsForChange(oldExpanded, newExpanded) ??
        this.store.state.groupTransitions,
    });
  }

  private buildGroupTransitionsForChange(
    oldExpanded: readonly TreeItemValue[],
    newExpanded: readonly TreeItemValue[],
  ): TreeState['groupTransitions'] | null {
    const { state } = this.store;
    if (this.groupTransitionCounts.size === 0 || selectors.isViewTransformed(state)) {
      return null;
    }
    const oldSet =
      oldExpanded === state.expandedValue
        ? selectors.expandedValueSet(state)
        : new Set(oldExpanded);
    const newSet = new Set(newExpanded);
    const expanding = newExpanded.filter((itemValue) => !oldSet.has(itemValue));
    const collapsing = oldExpanded.filter((itemValue) => !newSet.has(itemValue));
    const groups = new Map(state.groupTransitions);
    // Only the outermost group renders its rows, so a row that flips inside a
    // running group changes the rows of that group, rebuilt once at the end.
    const groupOfRow = new Map<TreeItemValue, TreeItemValue>();
    for (const group of groups.values()) {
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
        if (covered.has(itemValue) || !this.groupTransitionCounts.has(itemValue)) {
          continue;
        }
        const childValues = getVisibleDescendants(
          state.itemOrderedChildValuesLookup,
          itemValue,
          expandedSet,
        );
        if (childValues.length > 0) {
          for (const childValue of childValues) {
            covered.add(childValue);
            groups.delete(childValue);
          }
          groups.set(itemValue, {
            parentValue: itemValue,
            type: shouldBeExpanded ? 'expanding' : 'collapsing',
            childValues,
          });
          changed = true;
        }
      }
    };
    startTransitions(expanding, true, newSet);
    startTransitions(collapsing, false, oldSet);
    for (const parentValue of groupsToRebuild) {
      const group = groups.get(parentValue);
      if (group != null) {
        groups.set(parentValue, {
          ...group,
          childValues: getVisibleDescendants(
            state.itemOrderedChildValuesLookup,
            parentValue,
            newSet,
          ),
        });
        changed = true;
      }
    }
    return changed ? groups : null;
  }

  /**
   * A collapsing group never gains a row it didn't show. A group that a move put inside another
   * one is dropped, as only the outer group renders rows.
   */
  public reconcileGroupTransitions = (): void => {
    const { state } = this.store;
    const previousGroups = state.groupTransitions;
    if (previousGroups.size === 0) {
      return;
    }
    const expandedSet = selectors.expandedValueSet(state);
    const groups = new Map(state.groupTransitions);
    const rows = new Set<TreeItemValue>();
    for (const [parentValue, group] of previousGroups) {
      if (group.type === 'retained') {
        // The list renders the current descendants until this parent collapses or unmounts.
        continue;
      }
      let childValues: TreeItemValue[] = [];
      if (selectors.itemMeta(state, group.parentValue) != null) {
        childValues = getVisibleDescendants(
          state.itemOrderedChildValuesLookup,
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
      groups.set(parentValue, { ...group, childValues });
    }
    let changed = false;
    for (const [parentValue, group] of previousGroups) {
      const { childValues } = groups.get(parentValue)!;
      if ((group.type !== 'retained' && childValues.length === 0) || rows.has(group.parentValue)) {
        groups.delete(parentValue);
        changed = true;
      } else if (!areArraysEqual(childValues, group.childValues)) {
        changed = true;
      } else {
        groups.set(parentValue, group);
      }
    }
    if (changed) {
      this.store.set('groupTransitions', groups);
    }
  };

  /**
   * In tree order. A single toggle reads its ancestors, and a bulk change walks the visible rows
   * once.
   */
  private getVisibleItems(
    itemValues: readonly TreeItemValue[],
    expandedSet: ReadonlySet<TreeItemValue>,
  ): TreeItemValue[] {
    const { state } = this.store;
    if (itemValues.length < 2) {
      return itemValues.filter((itemValue) => {
        const meta = selectors.itemMeta(state, itemValue);
        return (
          meta != null && areAncestorsExpanded(state.itemMetaLookup, meta.parentValue, expandedSet)
        );
      });
    }
    const remaining = new Set(itemValues);
    const result: TreeItemValue[] = [];
    forEachDescendant(
      state.itemOrderedChildValuesLookup,
      null,
      (itemValue) => {
        if (remaining.delete(itemValue)) {
          result.push(itemValue);
        }
        return remaining.size > 0;
      },
      (itemValue) => expandedSet.has(itemValue),
    );
    return result;
  }
}
