import { CommonPopupDataAttributes } from '../../utils/popups/popupStateMapping';

export { visible } from '../scroll-up-arrow/SelectScrollUpArrowDataAttributes';

/**
 * Present when the scroll arrow begins animating in.
 */
export const startingStyle = CommonPopupDataAttributes.startingStyle;
/**
 * Present when the scroll arrow is animating out.
 */
export const endingStyle = CommonPopupDataAttributes.endingStyle;
/**
 * Indicates the direction of the scroll arrow.
 * @type {'down'}
 */
export const direction = 'data-direction';
/**
 * Indicates which side the popup is positioned relative to the trigger.
 * @type {'none' | 'top' | 'bottom' | 'left' | 'right' | 'inline-end' | 'inline-start'}
 */
export const side = CommonPopupDataAttributes.side;
