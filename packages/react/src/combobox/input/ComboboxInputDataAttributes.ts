import { CommonTriggerDataAttributes } from '../../utils/popups/popupStateMapping';

/**
 * Present when the corresponding popup is open.
 */
export const popupOpen = CommonTriggerDataAttributes.popupOpen;
/**
 * Present when the input is pressed.
 */
export const pressed = CommonTriggerDataAttributes.pressed;
export { disabled, readonly, popupSide } from '../input-group/ComboboxInputGroupDataAttributes';
/**
 * Present when the component is required.
 */
export const required = 'data-required';
export {
  valid,
  invalid,
  touched,
  dirty,
  filled,
  focused,
  listEmpty,
} from '../input-group/ComboboxInputGroupDataAttributes';
