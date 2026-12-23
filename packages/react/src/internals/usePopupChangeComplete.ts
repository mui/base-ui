'use client';
import * as React from 'react';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { whenAnimationsFinished } from './whenAnimationsFinished';
import type { AnimationsFlush, AnimationsLookup } from './whenAnimationsFinished';

/**
 * Calls the provided function when the CSS open/close animation or transition completes.
 * `useOpenChangeComplete` is the version for components that can have many instances completing
 * at once.
 */
export function usePopupChangeComplete(
  parameters: UsePopupChangeCompleteParameters,
  lookup?: AnimationsLookup,
  flush?: AnimationsFlush,
) {
  const { enabled = true, open, restartKey } = parameters;
  const latestRef = useValueAsRef(parameters);

  React.useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const abortController = new AbortController();

    whenAnimationsFinished(
      latestRef.current.ref.current,
      () => latestRef.current.onComplete(),
      abortController.signal,
      open,
      lookup,
      flush,
    );

    return () => {
      abortController.abort();
    };
  }, [enabled, open, restartKey, latestRef, lookup, flush]);
}

/**
 * Calls `onOpenChangeComplete(true)` when the open animation or transition of a popup completes.
 */
export function usePopupOpenComplete(
  open: boolean,
  context: {
    readonly popupRef: React.RefObject<Element | null>;
    readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined;
  },
) {
  usePopupChangeComplete({
    enabled: open,
    open,
    ref: context.popupRef,
    onComplete() {
      if (open) {
        context.onOpenChangeComplete?.(true);
      }
    },
  });
}

export interface UsePopupChangeCompleteParameters {
  /**
   * Whether the hook is enabled.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * Whether the element is open.
   */
  open?: boolean | undefined;
  /**
   * Ref to the element being closed.
   */
  ref: React.RefObject<Element | null>;
  /**
   * Restarts the wait when it changes, such as when the element attaches after the wait started.
   */
  restartKey?: unknown;
  /**
   * Function to call when the animation completes (or there is no animation).
   */
  onComplete: () => void;
}
