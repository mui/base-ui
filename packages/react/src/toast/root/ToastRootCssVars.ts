/**
 * The position of the toast in the stack, starting at `0` for the frontmost toast.
 * Use it to stack the toasts and to scale or offset the ones behind.
 * @type {number}
 */
export const index = '--toast-index';
/**
 * The total height of the toasts in front of this one, in pixels.
 * Use it to spread the toasts out while the stack is expanded.
 * @type {number}
 */
export const offsetY = '--toast-offset-y';
/**
 * The natural height of the toast, in pixels.
 * @type {number}
 */
export const height = '--toast-height';
/**
 * The swipe movement on the X axis.
 * @type {number}
 */
export const swipeMovementX = '--toast-swipe-movement-x';
/**
 * The swipe movement on the Y axis.
 * @type {number}
 */
export const swipeMovementY = '--toast-swipe-movement-y';
