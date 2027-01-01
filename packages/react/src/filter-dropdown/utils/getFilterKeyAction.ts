import type * as React from 'react';
import { isElementVisible } from '../../internals/composite/listIndex';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import type { Orientation } from '../../internals/types';
import { getNavigationKey } from '../../utils/popups/event';
import {
  isCrossOrientationOpenKey,
  isMainOrientationKey,
} from '../../utils/popups/interactions/useListNavigation';

export type FilterKeyAction =
  /** Native text editing in the input; list navigation and parent handlers stay out of it. */
  | 'edit'
  /** The host's list navigation handles the key. */
  | 'navigate'
  /** A horizontal list is entered from the input with a vertical arrow. */
  | 'enter-list'
  /** The highlighted item handles the key, which opens or closes its submenu. */
  | 'submenu'
  /** The highlighted item is activated. */
  | 'activate'
  /** The key does nothing, not even its default action. */
  | 'block'
  /** The popup closes and focus returns to where it came from. */
  | 'close'
  /** The key belongs to an IME composition or leaves the popup (Tab). */
  | 'ignore';

export interface FilterKeyContext {
  orientation: Orientation;
  rtl: boolean;
  /** Whether an item is highlighted. */
  hasActiveItem: boolean;
  /** Whether the highlighted item opens a submenu. */
  activeItemOpensSubmenu: boolean;
  /** Whether the input has text. */
  hasValue: boolean;
  /** Set by menus so cross-axis keys can navigate past the text boundary. */
  caretAtStart?: boolean | undefined;
  caretAtEnd?: boolean | undefined;
}

/**
 * Decides what a key does while the filter input owns the keyboard.
 */
export function getFilterKeyAction(
  event: React.KeyboardEvent,
  context: FilterKeyContext,
): FilterKeyAction {
  const { orientation, rtl, hasActiveItem, activeItemOpensSubmenu, hasValue } = context;
  const key = getNavigationKey(event);
  // Enter that commits an IME composition belongs to the input, not the list.
  if (event.which === 229) {
    return 'ignore';
  }
  if (key === 'Tab') {
    return event.shiftKey ? 'close' : 'ignore';
  }
  // Without a highlighted item, Enter must not submit a surrounding form.
  if (key === 'Enter') {
    return hasActiveItem ? 'activate' : 'block';
  }

  const isArrow = key.startsWith('Arrow');
  const isBoundary = key === 'Home' || key === 'End';

  // Modified arrows and boundary keys are text-editing commands (extend the selection, move by
  // word or to a text boundary), like a modified character. Shortcuts that `getNavigationKey`
  // maps to an arrow navigate like that arrow.
  if (key === event.key && (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey)) {
    return isArrow || isBoundary || key.length === 1 ? 'edit' : 'navigate';
  }
  // Space types into a non-empty input, and otherwise acts on the highlighted item.
  if (key === ' ' && !hasValue) {
    return hasActiveItem ? 'activate' : 'block';
  }
  // Characters stay out of parent handlers such as typeahead.
  if (key.length === 1) {
    return 'edit';
  }
  // Home and End move the caret while the input has text, and jump to the ends of the list
  // otherwise once an item is highlighted.
  if (isBoundary) {
    return hasActiveItem && !hasValue ? 'navigate' : 'edit';
  }
  if (!isArrow) {
    return 'navigate';
  }

  if (isMainOrientationKey(key, orientation)) {
    // Left and Right move the caret of a non-empty input while nothing is highlighted.
    return orientation === 'horizontal' && !hasActiveItem && hasValue ? 'edit' : 'navigate';
  }

  // Only the cross-axis arrows are left, and each one either opens or closes a submenu.
  if (orientation === 'vertical' && context.caretAtStart !== undefined) {
    const atBoundary = isCrossOrientationOpenKey(key, orientation, rtl)
      ? context.caretAtEnd
      : context.caretAtStart;
    if (hasValue && !atBoundary) {
      return 'edit';
    }
    return activeItemOpensSubmenu ? 'submenu' : 'navigate';
  }

  // A highlighted submenu trigger takes the cross-axis keys to open or close its submenu.
  if (activeItemOpensSubmenu) {
    return 'submenu';
  }
  if (orientation === 'horizontal' && !hasActiveItem) {
    return 'enter-list';
  }
  // Otherwise the cross-axis keys move the caret. On an empty input they fall through so they
  // can still close a submenu.
  return hasValue ? 'edit' : 'navigate';
}

// A filter can hide the highlighted element with CSS without changing the registered items.
export function activateFilterItem(item: HTMLElement, event: React.KeyboardEvent) {
  event.preventDefault();
  if (isElementVisible(item)) {
    dispatchClickWithModifiers(item, event);
  }
}
