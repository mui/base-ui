'use client';
import * as React from 'react';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { useStore } from '@base-ui/utils/store';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { resolveRenderedId } from '../../internals/resolveRenderedId';
import { TYPEAHEAD_RESET_MS } from '../../internals/constants';
import { useTypeahead } from '../../utils/popups/interactions/useTypeahead';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useWarnMisplacedTreeRootFeatures } from '../root/TreeRootFeatures';
import { selectors } from '../store/selectors';
import type { TreeItemId } from '../store/types';
import { useIsTreeEmpty } from './useIsTreeEmpty';

/**
 * Returns the DOM props and ref that should be applied to the element
 * with `role="tree"`, or `role="treegrid"` with `Tree.ActionProvider`.
 *
 * @param props The list's `id`, `render` and `aria-describedby` props.
 */
export function useTreeRootProps(props: {
  id?: string | undefined;
  render?: unknown;
  'aria-describedby'?: string | undefined;
}) {
  const store = useTreeRootContext();
  useWarnMisplacedTreeRootFeatures();

  // A filterable tree needs an id for `Tree.Input` to reference.
  const generatedId = useBaseUiId(props.id);
  const id = store.filtering == null ? props.id : generatedId;
  // An empty id on the `render` element leaves the list without one to reference.
  store.useSyncedValueWithCleanup('listId', resolveRenderedId(props, id) || undefined);

  // Firefox exposes each item of a multiselectable tree as selectable, so NVDA would say
  // "not selected" on every item of a checkbox tree, which announces the checked state instead.
  // It stays off once a checkbox has mounted, so it doesn't flip as the rows of a virtualized
  // list mount. The rows of a treegrid can't be checked, so they keep announcing the selection.
  const multiselectable = useStore(
    store,
    (s) => s.multiple !== false && !(s.rendersCheckboxes && store.grid == null),
  );
  const disabled = useStore(store, (s) => s.disabled);
  const empty = useIsTreeEmpty();
  const labelId = useStore(store, (s) => s.labelId);
  const emptyId = useStore(store, (s) => s.emptyId);
  // Focus can land on an empty list, which then reads the message of `Tree.Empty`, after the
  // description it's given.
  const describedBy = joinIds(props['aria-describedby'], empty ? emptyId : undefined);
  // Not the tabbable id itself, so moving focus between rows does not
  // re-render the whole list.
  const containerFocus = useStore(store, (s): 'tab-stop' | 'focusable' | 'none' => {
    if (selectors.tabbableItemId(s) != null) {
      if (!selectors.rendersVisibleItems(s)) {
        return 'none';
      }
      // A virtualized list takes the tab stop while the row that has it isn't rendered,
      // and stays focusable otherwise, to hold the focus of a row that goes away.
      return s.renderedTabStopCount > 0 ? 'focusable' : 'tab-stop';
    }
    // A disabled tree leaves the tab order. It stays focusable to hold the
    // focus of a row that just became disabled.
    return s.disabled ? 'focusable' : 'tab-stop';
  });
  let tabIndex: number | undefined;
  if (containerFocus === 'tab-stop') {
    tabIndex = 0;
  } else if (containerFocus === 'focusable') {
    tabIndex = -1;
  }

  // The rows a typeahead scan reads. Each scan calls `getCount` first, which refreshes them.
  const typeaheadRows = React.useRef<readonly TreeItemId[]>(EMPTY_ARRAY);
  // Like Select, Menu and Listbox: keys typed in quick succession build one search through
  // the rows in view, which resets after a pause. The tree's key handler sends it typed keys.
  const typeahead = useTypeahead({
    getLabel: (index) => selectors.itemLabel(store.state, typeaheadRows.current[index]),
    getCount: () => {
      typeaheadRows.current = selectors.flatList(store.state);
      return typeaheadRows.current.length;
    },
    getActiveIndex: () => {
      const focusedItemId = store.state.focusedItemId;
      return focusedItemId == null ? null : selectors.flatListIndex(store.state, focusedItemId);
    },
    // A disabled row matches while it stays focusable.
    disabledIndices: (index) =>
      !selectors.canItemBeFocused(store.state, typeaheadRows.current[index]),
    resetMs: TYPEAHEAD_RESET_MS,
    onTyping: store.interaction.setTyping,
    onMatch: store.interaction.handleTypeaheadMatch,
  });
  useIsoLayoutEffect(
    () =>
      store.interaction.registerTypeahead({
        onKeyDown: typeahead.onKeyDown,
        endSession: typeahead.endSession,
      }),
    [store, typeahead.onKeyDown, typeahead.endSession],
  );

  const rootProps = {
    id,
    role: store.grid == null ? 'tree' : 'treegrid',
    'aria-labelledby': labelId,
    'aria-describedby': describedBy,
    'aria-multiselectable': multiselectable || undefined,
    'aria-disabled': disabled || undefined,
    // The roving tab stop normally lives on a row. The container takes it when
    // there is no focusable row, or the row that has it isn't rendered.
    tabIndex,
    ...store.interaction.rootEventHandlers,
  };

  const rootRef = useRefWithInit(() => (node: HTMLElement | null) => {
    store.context.rootRef.current = node;
  }).current;

  return { rootProps, rootRef, state: { disabled, empty } };
}

/** Joins lists of ids into one, without duplicates. */
function joinIds(...lists: (string | undefined)[]): string | undefined {
  const ids = lists.flatMap((list) => list?.split(/\s+/).filter(Boolean) ?? []);
  return Array.from(new Set(ids)).join(' ') || undefined;
}
