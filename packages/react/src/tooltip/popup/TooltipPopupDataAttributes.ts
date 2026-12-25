import * as CommonPopupDataAttributes from '../../utils/popups/CommonPopupDataAttributes';

/**
 * Present when the tooltip is open.
 */
export const open = CommonPopupDataAttributes.open;
/**
 * Present when the tooltip is closed.
 */
export const closed = CommonPopupDataAttributes.closed;
/**
 * Present when the tooltip begins animating in.
 */
export const startingStyle = CommonPopupDataAttributes.startingStyle;
/**
 * Present when the tooltip is animating out.
 */
export const endingStyle = CommonPopupDataAttributes.endingStyle;
export { side, align } from '../../utils/popups/CommonPopupDataAttributes';
/**
 * Present if animations should be instant.
 * @type {'delay' | 'dismiss' | 'focus'}
 */
export const instant = 'data-instant';
