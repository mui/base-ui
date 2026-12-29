import { CommonTriggerDataAttributes } from '../../utils/popups/popupStateMapping';

/**
 * Present when the corresponding popup is open.
 */
export const popupOpen = CommonTriggerDataAttributes.popupOpen;
/**
 * Present when the trigger is pressed.
 */
export const pressed = CommonTriggerDataAttributes.pressed;
export { disabled, readonly, popupSide } from '../input-group/ComboboxInputGroupDataAttributes';
export { required } from '../input/ComboboxInputDataAttributes';
export {
  valid,
  invalid,
  touched,
  dirty,
  filled,
  focused,
  listEmpty,
  placeholder,
} from '../input-group/ComboboxInputGroupDataAttributes';
