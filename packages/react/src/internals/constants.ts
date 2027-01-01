import type * as React from 'react';
import * as CommonPositionerCssVars from '../utils/popups/positioning/CommonPositionerCssVars';

// Matches the typeahead timeout of native `<select>` elements.
export const TYPEAHEAD_RESET_MS = 1000;
export const PATIENT_CLICK_THRESHOLD = 500;
export const DISABLED_TRANSITIONS_STYLE = { style: { transition: 'none' } };

export const CLICK_TRIGGER_IDENTIFIER = 'data-base-ui-click-trigger';
export const BASE_UI_SWIPE_IGNORE_ATTRIBUTE = 'data-base-ui-swipe-ignore';
export const LEGACY_SWIPE_IGNORE_ATTRIBUTE = 'data-swipe-ignore';

export const BASE_UI_SWIPE_IGNORE_SELECTOR = `[${BASE_UI_SWIPE_IGNORE_ATTRIBUTE}]`;
export const LEGACY_SWIPE_IGNORE_SELECTOR = `[${LEGACY_SWIPE_IGNORE_ATTRIBUTE}]`;

/**
 * Used for dropdowns that usually strictly prefer top/bottom placements and
 * use `var(--available-height)` to limit their height.
 */
export const DROPDOWN_COLLISION_AVOIDANCE = {
  fallbackAxisSide: 'none',
} as const;

/**
 * Used by regular popups that usually aren't scrollable and are allowed to
 * freely flip to any axis of placement.
 */
export const POPUP_COLLISION_AVOIDANCE = {
  fallbackAxisSide: 'end',
} as const;

/**
 * Special visually hidden styles for the aria-owns owner element to ensure owned element
 * accessibility in iOS/Safari/VoiceControl.
 * The owner element is an empty span, so most of the common visually hidden styles are not needed.
 * @see https://github.com/floating-ui/floating-ui/issues/3403
 */
export const ownerVisuallyHidden: React.CSSProperties = {
  clipPath: 'inset(50%)',
  position: 'fixed',
  top: 0,
  left: 0,
};

/**
 * Seeds the available size vars so consumer `max-height: min(x, var(--available-height))`
 * rules resolve to a valid length on the first positioning pass. Without a fallback the
 * unresolved `var()` invalidates the whole declaration, so the popup is measured
 * unconstrained while picking its side. The values never change: React would otherwise
 * rewrite or remove the px values that positioning sets imperatively.
 */
export const AVAILABLE_SIZE_SEEDS = {
  [CommonPositionerCssVars.availableWidth]: '100vw',
  [CommonPositionerCssVars.availableHeight]: '100vh',
} as React.CSSProperties;
