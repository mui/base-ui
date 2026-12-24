'use client';
import * as React from 'react';

export type InteractionType = 'mouse' | 'touch' | 'pen' | 'keyboard' | '';

/**
 * Provides a cross-browser way to determine the type of the pointer used to click.
 * Safari and Firefox do not provide the PointerEvent to the click handler (they use MouseEvent) yet.
 * Additionally, this implementation detects if the click was triggered by the keyboard.
 *
 * @param handler The function to be called when the button is clicked. The first parameter is the original event and the second parameter is the pointer type.
 */
export function useEnhancedClickHandler(
  handler: (event: React.MouseEvent | React.PointerEvent, interactionType: InteractionType) => void,
) {
  const lastClickInteractionTypeRef = React.useRef<InteractionType>('');

  return React.useMemo(
    () => ({
      onPointerDown(event: React.PointerEvent) {
        if (!event.defaultPrevented) {
          lastClickInteractionTypeRef.current = event.pointerType as InteractionType;
          handler(event, event.pointerType as InteractionType);
        }
      },

      onClick(event: React.MouseEvent | React.PointerEvent) {
        // event.detail has the number of clicks performed on the element. 0 means it was triggered by the keyboard.
        if (event.detail === 0) {
          handler(event, 'keyboard');
          return;
        }

        // Chrome and Edge correctly use PointerEvent
        handler(
          event,
          'pointerType' in event ? event.pointerType : lastClickInteractionTypeRef.current,
        );

        lastClickInteractionTypeRef.current = '';
      },
    }),
    [handler],
  );
}
