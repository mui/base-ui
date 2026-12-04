import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Present when the toasts are expanded,
 * which happens while the viewport is hovered or has keyboard focus.
 * @type {boolean}
 */
export const expanded = 'data-expanded';
/**
 * Present when the toast exceeds the `limit` prop of `<Toast.Provider>`.
 * @type {boolean}
 */
export const limited = 'data-limited';
/**
 * Indicates the type of the toast.
 * @type {string}
 */
export const type = 'data-type';
/**
 * Present when the toast is being swiped.
 * @type {boolean}
 */
export const swiping = 'data-swiping';
/**
 * Indicates the direction of the swipe while the toast is swiped, and after a swipe dismisses it.
 * @type {'up' | 'down' | 'left' | 'right'}
 */
export const swipeDirection = 'data-swipe-direction';
/**
 * Present when the toast begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the toast is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
