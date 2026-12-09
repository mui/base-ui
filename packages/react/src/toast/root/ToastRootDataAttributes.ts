import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Present when the toasts are expanded, while the viewport is hovered or focused.
 */
export const expanded = 'data-expanded';
/**
 * Present when the toast is beyond the `limit` of `<Toast.Provider>`.
 */
export const limited = 'data-limited';
/**
 * Indicates the type of the toast, from its `type` option.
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
