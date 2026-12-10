'use client';
import type * as React from 'react';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { scheduleTooltipDelayGroupReset, TooltipProviderContext } from './TooltipProviderContext';
import type { TooltipDelayGroup } from './TooltipProviderContext';

/**
 * Provides a shared delay for multiple tooltips. The grouping logic ensures that
 * once a tooltip becomes visible, the adjacent tooltips will be shown instantly.
 *
 * Documentation: [Base UI Tooltip](https://base-ui.com/react/components/tooltip)
 */
export const TooltipProvider: React.FC<TooltipProvider.Props> = function TooltipProvider(props) {
  const { delay, closeDelay, timeout = 400 } = props;

  const timer = useTimeout();
  const group = useRefWithInit((): TooltipDelayGroup => ({
    delay,
    closeDelay,
    timeout,
    timer,
    current: null,
  })).current;

  // Triggers read these when the pointer enters or leaves, so updating them doesn't re-render.
  useIsoLayoutEffect(() => {
    group.delay = delay;
    group.closeDelay = closeDelay;

    if (group.timeout !== timeout) {
      group.timeout = timeout;
      if (group.current && !group.current.select('open')) {
        scheduleTooltipDelayGroupReset(group, group.current);
      }
    }
  }, [group, delay, closeDelay, timeout]);

  return (
    <TooltipProviderContext.Provider value={group}>
      {props.children}
    </TooltipProviderContext.Provider>
  );
};

export interface TooltipProviderState {}

export interface TooltipProviderProps {
  children?: React.ReactNode;
  /**
   * How long to wait before opening the tooltip on hover. Specified in milliseconds.
   */
  delay?: number | undefined;
  /**
   * How long to wait before closing a tooltip. Specified in milliseconds.
   */
  closeDelay?: number | undefined;
  /**
   * Another tooltip will open instantly if the previous tooltip
   * is closed within this timeout. Specified in milliseconds.
   * @default 400
   */
  timeout?: number | undefined;
}

export namespace TooltipProvider {
  export type State = TooltipProviderState;
  export type Props = TooltipProviderProps;
}
