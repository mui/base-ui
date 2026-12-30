'use client';
import * as React from 'react';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import type { HTMLProps } from '../../../internals/types';
import type { PopupInteractionStore } from '../types';
import { getHoverIntent } from './hoverIntent';
import type { HoverTriggerOptions } from './hoverIntent';

export interface UseHoverTriggerInteractionProps extends HoverTriggerOptions {
  triggerElementRef: Readonly<React.RefObject<Element | null>>;
  /**
   * Whether the popup belongs to this trigger.
   * @default true
   */
  isActiveTrigger?: boolean | undefined;
}

/**
 * Provides hover interactions that should be attached to trigger elements.
 */
export function useHoverTriggerInteraction(
  store: PopupInteractionStore,
  props: UseHoverTriggerInteractionProps,
): HTMLProps | undefined {
  const { enabled = true, isActiveTrigger = true, triggerElementRef } = props;

  const intent = getHoverIntent(store);
  const latestOptions = useValueAsRef<HoverTriggerOptions>(props);

  if (isActiveTrigger) {
    intent.setActiveOptions(props);
  }

  const [hoverProps, attach] = React.useMemo(
    () => intent.createTrigger(latestOptions, triggerElementRef),
    [intent, latestOptions, triggerElementRef],
  );

  // Runs when the trigger unmounts or moves to another store, such as a detached trigger moving
  // from its handle's fallback store to the Root's.
  React.useEffect(() => () => intent.release(triggerElementRef), [intent, triggerElementRef]);

  React.useEffect(
    () => (enabled ? attach() : undefined),
    // Becoming active attaches again, as the trigger can render another element once it opens.
    [enabled, attach, isActiveTrigger],
  );

  return enabled ? hoverProps : undefined;
}
