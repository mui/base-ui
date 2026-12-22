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

  React.useEffect(() => {
    const trigger = triggerElementRef.current;
    return handlers && trigger ? handlers[1](trigger) : undefined;
  }, [handlers, triggerElementRef]);

  useIsoLayoutEffect(() => {
    if (blockPointerEvents) {
      hoverIntents.get(store.context)?.blockForPopup();
    }
  }, [store, blockPointerEvents]);

  // Runs when the trigger unmounts or moves to another store, such as a detached trigger moving
  // from its handle's fallback store to the Root's.
  React.useEffect(() => () => hoverIntents.get(store.context)?.stop(), [store]);

  return handlers?.[0];
}
