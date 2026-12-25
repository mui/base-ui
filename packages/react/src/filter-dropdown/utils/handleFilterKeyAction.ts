import type * as React from 'react';
import type { HTMLProps, Orientation } from '../../internals/types';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import { stopEvent } from '../../utils/popups/event';
import { isMainOrientationKey } from '../../utils/popups/interactions/useListNavigation';
import type { FilterKeyAction } from './getFilterKeyAction';

/** Handles the filter input actions shared by Menu and Select. */
export function handleFilterKeyAction(
  event: React.KeyboardEvent<HTMLElement>,
  action: FilterKeyAction,
  orientation: Orientation,
  state: { inputProps: HTMLProps; highlightedItem: HTMLElement | undefined },
) {
  switch (action) {
    case 'edit':
      event.stopPropagation();
      // Typing ends pointer modality so a result change under a resting pointer keeps the highlight.
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        state.inputProps.onKeyDown?.(event);
      }
      break;
    case 'navigate':
      if (isMainOrientationKey(event.key, orientation)) {
        // Don't let the popup's list navigation move the virtual cursor a second time.
        event.stopPropagation();
      }
      state.inputProps.onKeyDown?.(event);
      break;
    case 'activate':
      event.preventDefault();
      dispatchClickWithModifiers(state.highlightedItem!, event);
      break;
    case 'block':
      stopEvent(event);
      break;
    default:
      break;
  }
}
