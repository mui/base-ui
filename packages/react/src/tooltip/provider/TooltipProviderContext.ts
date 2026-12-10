'use client';
import * as React from 'react';
import { Timeout } from '@base-ui/utils/useTimeout';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { TooltipHandleStore } from '../store/TooltipStore';

/**
 * The shared state of a `Tooltip.Provider`. Once a tooltip in the group opens, the others open
 * instantly until `timeout` passes after it closes.
 */
export interface TooltipDelayGroup {
  delay: number | undefined;
  closeDelay: number | undefined;
  timeout: number;
  timer: Timeout;
  /**
   * The store of the tooltip keeping the group active.
   */
  current: TooltipHandleStore<unknown> | null;
}

/**
 * Tooltips outside a provider share this group, so only one of them is open at a time. They don't
 * open instantly.
 */
export const DEFAULT_DELAY_GROUP: TooltipDelayGroup = {
  delay: undefined,
  closeDelay: undefined,
  timeout: 0,
  timer: new Timeout(),
  current: null,
};

export const TooltipProviderContext = React.createContext(DEFAULT_DELAY_GROUP);

export function scheduleTooltipDelayGroupReset(
  group: TooltipDelayGroup,
  store: TooltipHandleStore<unknown>,
) {
  const reset = () => {
    // Another trigger of the same tooltip may have opened it meanwhile.
    if (group.current === store && !store.select('open')) {
      group.current = null;
    }
  };

  if (group.timeout) {
    group.timer.start(group.timeout, reset);
  } else {
    group.timer.clear();
    reset();
  }
}

/**
 * Joins a trigger to its provider's delay group, or to the default group outside a provider.
 * @param store The store of the trigger's tooltip.
 * @param open Whether the tooltip is open and was opened by this trigger.
 */
export function useTooltipDelayGroup(store: TooltipHandleStore<unknown>, open: boolean) {
  const group = React.useContext(TooltipProviderContext);
  const openRef = React.useRef(false);

  useIsoLayoutEffect(() => {
    openRef.current = open;
    const { current, timer } = group;
    if (open) {
      // Moving from another tooltip in the group skips the transitions of both.
      const instant = current != null && current !== store;
      timer.clear();
      group.current = store;
      store.set('isInstantPhase', instant);
      current?.set('isInstantPhase', instant);
      if (instant) {
        current.closeForSibling();
      }
    } else if (current === store) {
      store.set('isInstantPhase', false);
      scheduleTooltipDelayGroupReset(group, store);
    }
  }, [group, store, open]);

  // A closed tooltip that unmounts keeps the group active until the timeout.
  useIsoLayoutEffect(
    () => () => {
      if (openRef.current && group.current === store) {
        group.current = null;
        group.timer.clear();
      }
    },
    [group, store],
  );

  return group;
}
