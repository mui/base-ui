'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { createGenericEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { ListboxStore } from '../store';
import type { ListboxRoot } from '../root/ListboxRoot';

/**
 * Calls `onItemHighlighted` when the highlighted item changes.
 *
 * Resolves the highlighted item's value and derives the reason from the event recorded by the store.
 */
export function useHighlightChangeNotifier<Value>(params: {
  store: ListboxStore;
  onItemHighlighted:
    | ((
        highlightedValue: Value | undefined,
        eventDetails: ListboxRoot.HighlightEventDetails,
      ) => void)
    | undefined;
}): void {
  const { store, onItemHighlighted } = params;

  const notify = useStableCallback((index: number, value: Value | undefined) => {
    if (!onItemHighlighted) {
      return;
    }
    const event = store.context.highlightEvent;
    const reason = event?.type === 'keydown' ? REASONS.keyboard : REASONS.none;
    onItemHighlighted(value, createGenericEventDetails(reason, event, { index }));
  });

  // Nothing is highlighted at position `-1`, which has no value.
  const lastReportedRef = React.useRef<{ index: number; value: Value | undefined }>({
    index: -1,
    value: undefined,
  });

  // A layout effect, so a highlight made by a layout effect outside the listbox is reported. The
  // highlighted item is tracked without a listener too, so one added later starts from it.
  useIsoLayoutEffect(() => {
    // `again` reports an item that was already reported.
    function report(again = false) {
      const highlightedIndex = store.getHighlightedIndex();
      // The highlighted item isn't in the list yet, such as while it registers. It's reported
      // once it is.
      if (highlightedIndex === null && store.hasHighlightedValue()) {
        return;
      }
      const index = highlightedIndex ?? -1;
      const value = store.getValueAt(index);
      const last = lastReportedRef.current;
      // An item keeps its value when items are added or removed before it, so the position is
      // compared too.
      if (!again && index === last.index && Object.is(value, last.value)) {
        return;
      }
      lastReportedRef.current = { index, value };
      notify(index, value);
    }

    // An item highlighted earlier in this commit, such as by a layout effect inside the listbox.
    report();
    store.context.reportHighlightedItem = report;
    // Several items that swap values in one commit change the highlighted item's position one by
    // one, so only a change of the highlighted item is reported here. The store reports a new
    // position itself once the items have settled.
    const unsubscribe = store.subscribeToHighlightedValue(() => report());
    return () => {
      unsubscribe();
      store.context.reportHighlightedItem = undefined;
    };
  }, [store, notify]);
}
