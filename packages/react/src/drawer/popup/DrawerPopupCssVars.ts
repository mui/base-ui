/**
 * The number of nested drawers that are currently open.
 * @type {number}
 */
export const nestedDrawers = '--nested-drawers';
/**
 * The height of the drawer popup.
 * Set while a nested drawer is open and while the drawer is animating out, so read it with a fallback such as `var(--drawer-height, auto)`.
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
 * A scalar (0.1-1) used to scale the swipe release transition duration in CSS.
 * @type {number}
 */
export const swipeStrength = '--drawer-swipe-strength';
