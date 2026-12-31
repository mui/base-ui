import { CommonPopupDataAttributes } from '../../utils/popups/popupStateMapping';

/**
 * Present when the preview card is open.
 */
export const open = CommonPopupDataAttributes.open;
/**
 * Present when the preview card is closed.
 */
export const closed = CommonPopupDataAttributes.closed;
/**
 * Present when the preview card begins animating in.
 */
export const startingStyle = CommonPopupDataAttributes.startingStyle;
/**
 * Present when the preview card is animating out.
 */
export const endingStyle = CommonPopupDataAttributes.endingStyle;
/**
 * Indicates which side the popup is positioned relative to the trigger.
 * @type {'top' | 'bottom' | 'left' | 'right' | 'inline-end' | 'inline-start'}
 */
export const side = CommonPopupDataAttributes.side;
/**
 * Indicates how the popup is aligned relative to specified side.
 * @type {'start' | 'center' | 'end'}
 */
export const align = CommonPopupDataAttributes.align;
/**
 * Present if animations should be instant.
 * @type {'dismiss' | 'focus'}
 */
export const instant = 'data-instant';
