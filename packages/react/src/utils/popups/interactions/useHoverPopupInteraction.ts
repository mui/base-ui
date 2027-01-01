'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { PopupInteractionStore } from '../types';
import { getHoverIntent } from './hoverIntent';

export type UseHoverPopupInteractionProps = {
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * How long after the pointer leaves the popup closes.
   * @default 0
   */
  closeDelay?: number | undefined;
};

/**
 * Provides hover interactions that should be attached to the popup's positioner element.
 */
export function useHoverPopupInteraction(
  store: PopupInteractionStore,
  parameters: UseHoverPopupInteractionProps = {},
): void {
  const { enabled = true, closeDelay = 0 } = parameters;

  const open = store.useState('open');
  const positionerElement = store.useState('positionerElement');
  const anchorElement = store.useState('anchorElement') as HTMLElement | null;
  // Changes when a detached menu moves to a trigger inside another popup.
  const tree = store.useState('popupTree');

  const intent = getHoverIntent(store);

  useIsoLayoutEffect(() => {
    if (!open) {
      intent.reset();
      return undefined;
    }

    return intent.releaseOpen;
  }, [open, intent]);

  React.useEffect(() => intent.releasePopup, [intent]);

  useIsoLayoutEffect(
    () =>
      enabled && open && anchorElement && positionerElement
        ? intent.blockForPopup(anchorElement, positionerElement)
        : undefined,
    [enabled, open, anchorElement, positionerElement, tree, intent],
  );

  React.useEffect(
    () =>
      enabled && positionerElement
        ? intent.attachPopup(positionerElement, closeDelay, tree)
        : undefined,
    [enabled, positionerElement, closeDelay, tree, intent],
  );
}
