import { CommonTriggerDataAttributes } from '../../utils/popups/popupStateMapping';

/**
 * Present when the corresponding popup is open.
 */
export const popupOpen = CommonTriggerDataAttributes.popupOpen;
/**
 * Present when the trigger is pressed.
 */
export const pressed = CommonTriggerDataAttributes.pressed;
/**
 * Present when the component is disabled.
 */
export const disabled = 'data-disabled';
/**
 * Present when the component is readonly.
 */
export const readonly = 'data-readonly';
/**
 * Indicates which side the corresponding popup is positioned relative to its anchor.
 * @type {'top' | 'bottom' | 'left' | 'right' | 'inline-end' | 'inline-start' | null}
 */
export const popupSide = 'data-popup-side';
/**
 * Present when the component is required.
 */
export const required = 'data-required';
/**
 * Present when the enclosing field is valid.
 */
export const valid = 'data-valid';
/**
 * Present when the enclosing field is invalid.
 */
export const invalid = 'data-invalid';
/**
 * Present when the enclosing field has been touched.
 */
export const touched = 'data-touched';
/**
 * Present when the enclosing field's value has changed.
 */
export const dirty = 'data-dirty';
/**
 * Present when the enclosing field has a value.
 */
export const filled = 'data-filled';
/**
 * Present when the enclosing field has focus.
 */
export const focused = 'data-focused';
/**
 * Present when the corresponding items list is empty.
 */
export const listEmpty = 'data-list-empty';
/**
 * Present when the combobox doesn't have a value.
 */
export const placeholder = 'data-placeholder';
