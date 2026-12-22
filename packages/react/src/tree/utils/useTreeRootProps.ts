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
import type { TreeItemValue } from '../store/types';
import { useIsTreeEmpty } from './useIsTreeEmpty';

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

  const multiselectable = useStore(store, (s) => s.multiple !== false);
  const disabled = useStore(store, (s) => s.disabled);
  const empty = useIsTreeEmpty();
  const labelId = useStore(store, (s) => s.labelId);
  const emptyId = useStore(store, (s) => s.emptyId);
  const describedBy = joinIds(props['aria-describedby'], empty ? emptyId : undefined);
  // Not the tabbable id itself, so moving focus between rows does not
  // re-render the whole list.
  const containerFocus = useStore(store, (s): 'tab-stop' | 'focusable' | 'none' => {
    if (selectors.tabbableItemValue(s) != null) {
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

  // Each typeahead scan calls `getCount` first, which refreshes them.
  const typeaheadRows = React.useRef<readonly TreeItemValue[]>(EMPTY_ARRAY);
  const typeahead = useTypeahead({
    getLabel: (index) => selectors.itemLabel(store.state, typeaheadRows.current[index]),
    getCount: () => {
      typeaheadRows.current = selectors.flatList(store.state);
      return typeaheadRows.current.length;
    },
    getActiveIndex: () => {
      const focusedItemValue = store.state.focusedItemValue;
      return focusedItemValue == null
        ? null
        : selectors.flatListIndex(store.state, focusedItemValue);
    },
    disabledIndices: (index) =>
      !selectors.canItemBeFocused(store.state, typeaheadRows.current[index]),
    resetMs: TYPEAHEAD_RESET_MS,
    onMatch: store.interaction.handleTypeaheadMatch,
  });
  useIsoLayoutEffect(
    () =>
      store.interaction.registerTypeahead({
        onKeyDown: typeahead.onKeyDown,
        isTyping: typeahead.isTyping,
        endSession: typeahead.endSession,
      }),
    [store, typeahead.onKeyDown, typeahead.isTyping, typeahead.endSession],
  );

  const rootProps = {
    id,
    role: store.grid == null ? 'tree' : 'treegrid',
    'aria-labelledby': labelId,
    'aria-describedby': describedBy,
    'aria-multiselectable': multiselectable || undefined,
    'aria-disabled': disabled || undefined,
    tabIndex,
    ...store.interaction.rootEventHandlers,
    ...store.focus.rootEventHandlers,
  };

  const rootRef = useRefWithInit(() => (node: HTMLElement | null) => {
    store.context.rootRef.current = node;
  }).current;

  return { rootProps, rootRef, state: { disabled, empty } };
}

function joinIds(...lists: (string | undefined)[]): string | undefined {
  const ids = lists.flatMap((list) => list?.split(/\s+/).filter(Boolean) ?? []);
  return Array.from(new Set(ids)).join(' ') || undefined;
}
