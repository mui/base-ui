/**
 * The number of nested drawers that are currently open.
 * @type {number}
 */
export const nestedDrawers = '--nested-drawers';
/**
 * The height of the drawer popup.
 * @type {CSS length}
 */
export const height = '--drawer-height';
/**
 * The height of the frontmost open drawer in the current nested drawer stack.
 * @type {CSS length}
 */
export const frontmostHeight = '--drawer-frontmost-height';
/**
 * The swipe movement on the X axis.
 * @type {CSS length}
 */
export const swipeMovementX = '--drawer-swipe-movement-x';
/**
 * The swipe movement on the Y axis.
 * @type {CSS length}
 */
export const swipeMovementY = '--drawer-swipe-movement-y';
/**
 * The snap point offset used for translating the drawer.
 * @type {CSS length}
 */
export const snapPointOffset = '--drawer-snap-point-offset';
/**
 * A multiplier from `0.1` to `1`, lower when a faster swipe dismisses the drawer.
 * Multiply the closing transition duration by it so the drawer keeps the speed of the swipe.
 * @type {number}
 */
export const swipeStrength = '--drawer-swipe-strength';
