'use client';
import * as React from 'react';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { platform } from '@base-ui/utils/platform';
import type { HTMLProps } from '../../../internals/types';

interface OpenMethodStore {
  select(key: 'open'): boolean;
  set(key: 'openMethod', value: InteractionType): void;
}

/**
 * Trigger props that record in the store which interaction (keyboard, mouse, touch) opens the popup.
 */
export function useOpenMethodTriggerProps(store: OpenMethodStore): HTMLProps {
  return React.useMemo(() => {
    let lastPointerType = '';

    function setOpenMethod(interactionType: string) {
      if (!store.select('open')) {
        store.set(
          'openMethod',
          (interactionType ||
            // On iOS Safari, the hitslop around touch targets means tapping outside an element's
            // bounds does not fire `pointerdown` but does fire `mousedown`. The `interactionType`
            // will be "" in that case.
            (platform.os.ios ? 'touch' : '')) as InteractionType,
        );
      }
    }

    return {
      onPointerDown(event: React.PointerEvent) {
        if (!event.defaultPrevented) {
          lastPointerType = event.pointerType;
          setOpenMethod(lastPointerType);
        }
      },
      onClick(event: React.MouseEvent) {
        setOpenMethod(
          // `detail` is 0 when the keyboard triggers the click. Safari and Firefox don't provide a
          // PointerEvent to the click handler.
          event.detail === 0
            ? 'keyboard'
            : ((event as React.PointerEvent).pointerType ?? lastPointerType),
        );
        lastPointerType = '';
      },
    };
  }, [store]);
}
