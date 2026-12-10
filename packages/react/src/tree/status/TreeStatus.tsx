'use client';
import * as React from 'react';
import { useStore } from '@base-ui/utils/store';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { useInitialLiveRegionTextMutation } from '../../internals/useInitialLiveRegionTextMutation';
import { useRepeatedLiveRegionTextMutation } from '../../internals/useRepeatedLiveRegionTextMutation';
import { TreeStatusPlugin } from '../plugins/TreeStatusPlugin';
import { useTreeRootContext } from '../root/TreeRootContext';
import type { TreeItemValue, TreeState } from '../store/types';

const stateAttributesMapping: StateAttributesMapping<TreeStatus.State> = {
  change: () => null,
  message: () => null,
};

function selectStatusChange(state: TreeState) {
  return state.statusChange;
}

function selectHasEmpty(state: TreeState) {
  return (state.emptyCount ?? 0) > 0;
}

function getSelectedCountMessage(count: number) {
  if (count === 0) {
    return 'No items selected.';
  }
  return count === 1 ? '1 item selected.' : `${count} items selected.`;
}

/**
 * The default message of a change. Empty for what a mounted `Tree.Empty` announces:
 * a filter without matches.
 */
function getStatusMessage(change: TreeStatusChange | null, hasEmpty: boolean) {
  switch (change?.type) {
    case 'filter':
      if (change.matchCount === 0) {
        return hasEmpty ? '' : 'No results.';
      }
      return change.matchCount === 1 ? '1 result.' : `${change.matchCount} results.`;
    case 'selection':
      // Screen readers announce the new state of the item the user acted on, so naming
      // it would repeat that: "Resume selected. Selected".
      return change.count == null ? '' : getSelectedCountMessage(change.count);
    default:
      return '';
  }
}

/**
 * Displays a status message whose content changes are announced politely to screen readers.
 * By default, it announces in English how many items match the filter.
 * It also announces how many items are selected after a press or a key changes a multiple
 * selection.
 * It doesn't repeat the state of the item the user acted on, which screen readers announce.
 *
 * The number of matches is announced once typing pauses, when the query or `mode` changes, or,
 * with `filteredItems`, when the matches do.
 * It isn't announced when only `filter` or the items change, or with `filter={null}`.
 * When nothing matches, a rendered `<Tree.Empty>` announces it instead.
 * To translate the messages, pass a function as `children` that builds them from `change`.
 *
 * This component's root element must remain mounted in the DOM to announce
 * changes consistently across screen readers. Avoid hiding or removing the
 * component itself with `display: none`, `hidden`, `aria-hidden`, or conditional
 * rendering. Prefer updating or conditionally rendering its children instead.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeStatus = React.forwardRef(function TreeStatus(
  componentProps: TreeStatus.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, children: childrenProp, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  const status = useRefWithInit(() => TreeStatusPlugin.install(store)).current;
  useIsoLayoutEffect(() => status.enable(), [status]);

  const change = useStore(store, selectStatusChange);
  const hasEmpty = useStore(store, selectHasEmpty);
  const message = getStatusMessage(change, hasEmpty);

  const statusRef = useInitialLiveRegionTextMutation<HTMLDivElement>();
  // Each change is announced, even when its message repeats the previous one, such as
  // "1 result." for another query.
  useRepeatedLiveRegionTextMutation(statusRef, change);

  const state: TreeStatus.State = { change, message };

  let children: React.ReactNode;
  if (typeof childrenProp === 'function') {
    children = childrenProp(state);
  } else {
    children = childrenProp === undefined ? message : childrenProp;
  }

  return useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, statusRef],
    props: [
      {
        children,
        role: 'status',
        'aria-live': 'polite',
        'aria-atomic': true,
      },
      elementProps,
    ],
    stateAttributesMapping,
  });
});

/** A change in the number of items that match the filter, after the query, `mode`, or `filteredItems` changed. */
export interface TreeStatusFilterChange {
  type: 'filter';
  /** The number of items matching the filter. */
  matchCount: number;
}

/**
 * A change of the selection after a press on an item or a key.
 */
export interface TreeStatusSelectionChange {
  type: 'selection';
  /**
   * The item the change selected or deselected, or the only item left selected
   * when the change replaced the selection. `null` when several items changed.
   */
  item: { itemValue: TreeItemValue; label: string; selected: boolean } | null;
  /**
   * The number of selected items.
   * It's `null` when the state of the item is enough: with single selection, or when the change
   * selects the first item, deselects the last one, or replaces the only selected item.
   */
  count: number | null;
}

export type TreeStatusChange = TreeStatusFilterChange | TreeStatusSelectionChange;

export interface TreeStatusState {
  /**
   * The latest change to announce.
   * It's `null` when there is none, such as once the filter query is cleared.
   */
  change: TreeStatusChange | null;
  /** The English message of the change, or an empty string when there is nothing to announce. */
  message: string;
}

export interface TreeStatusProps extends Omit<
  BaseUIComponentProps<'div', TreeStatusState>,
  'children'
> {
  /**
   * The status content, or a function that receives the state and returns it.
   * Defaults to the English message of the latest change.
   */
  children?: React.ReactNode | ((state: TreeStatusState) => React.ReactNode) | undefined;
}

export namespace TreeStatus {
  export type State = TreeStatusState;
  export type Props = TreeStatusProps;
  export type Change = TreeStatusChange;
  export type FilterChange = TreeStatusFilterChange;
  export type SelectionChange = TreeStatusSelectionChange;
}
