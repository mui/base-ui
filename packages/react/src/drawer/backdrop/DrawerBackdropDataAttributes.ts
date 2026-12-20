import { CommonPopupDataAttributes } from '../../utils/popups/popupStateMapping';

/**
 * Present when the drawer is open.
 */
export const open = CommonPopupDataAttributes.open;
/**
 * Present when the drawer is closed.
 */
export const closed = CommonPopupDataAttributes.closed;
/**
 * Present when the drawer begins animating in.
 */
export const startingStyle = CommonPopupDataAttributes.startingStyle;
/**
 * Present when the drawer is animating out.
 */
export const endingStyle = CommonPopupDataAttributes.endingStyle;
/**
 * Present when the drawer is dismissed by swiping.
 */
export const swipeDismiss = 'data-swipe-dismiss';
/**
 * Present when the drawer is being swiped.
 */
export const swiping = 'data-swiping';
