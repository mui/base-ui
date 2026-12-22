'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import type { HTMLProps } from '../../../internals/types';
import type { PopupInteractionStore } from '../types';
import { getHoverIntent, hoverIntents } from './hoverIntent';
import type { HoverTriggerOptions } from './hoverIntent';

export type UseHoverTriggerInteractionProps = HoverTriggerOptions;

/**
 * Provides hover interactions that should be attached to trigger elements.
 */
export function useHoverTriggerInteraction(
  store: PopupInteractionStore,
  triggerElementRef: Readonly<React.RefObject<Element | null>>,
  options: UseHoverTriggerInteractionProps,
): HTMLProps | undefined {
  const { enabled = true, blockPointerEvents } = options;
  const latestOptions = useValueAsRef(options);

  const handlers = React.useMemo(
    () => (enabled ? getHoverIntent(store).createTriggerHandlers(latestOptions) : undefined),
    [enabled, store, latestOptions],
  );

  const attachedRef = React.useRef<
    [handlers: unknown, trigger: unknown, detach?: () => void] | null
  >(null);

  // Runs on every render, as the trigger can render another element, such as one keyed by its state.
  React.useEffect(() => {
    const trigger = triggerElementRef.current;
    const [attachedHandlers, attachedTrigger, detach] = attachedRef.current ?? [];
    if (attachedHandlers !== handlers || attachedTrigger !== trigger) {
      detach?.();
      attachedRef.current = [handlers, trigger, trigger ? handlers?.[1](trigger) : undefined];
    }
  });

  React.useEffect(
    () => () => {
      attachedRef.current?.[2]?.();
      attachedRef.current = null;
    },
    [],
  );

  useIsoLayoutEffect(() => {
    if (blockPointerEvents) {
      hoverIntents.get(store.context)?.blockForPopup();
    }
  }, [store, blockPointerEvents]);

  // Runs when the trigger unmounts or moves to another store, such as a detached trigger moving
  // from its handle's fallback store to the Root's.
  React.useEffect(
    () => () => hoverIntents.get(store.context)?.release(latestOptions),
    [store, latestOptions],
  );

  return handlers?.[0];
}
