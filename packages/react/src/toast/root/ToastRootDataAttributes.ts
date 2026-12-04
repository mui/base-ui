import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Present when the toasts are expanded, such as while the viewport is hovered or has keyboard focus.
 */
export const expanded = 'data-expanded';
/**
 * Present when the toast exceeds the `limit` of `<Toast.Provider>`.
 * The toast stays mounted, but users and assistive technology can't interact with it.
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
 * Indicates the swipe direction.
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
