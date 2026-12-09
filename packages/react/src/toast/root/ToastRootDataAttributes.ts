import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Present when the toasts are expanded, while the viewport is hovered or has keyboard focus.
 */
export const expanded = 'data-expanded';
/**
 * Present when the toast was limited because the toast limit was exceeded.
 */
export const limited = 'data-limited';
/**
 * Indicates the type of the toast.
 * @type {string}
 */
export const type = 'data-type';
/**
 * Present when the toast is being swiped.
 */
export const swiping = 'data-swiping';
/**
 * Indicates the direction the toast was swiped.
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
