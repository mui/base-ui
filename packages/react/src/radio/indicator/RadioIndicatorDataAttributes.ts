import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Present when the radio is checked.
 */
export const checked = 'data-checked';
/**
 * Present when the radio is not checked.
 */
export const unchecked = 'data-unchecked';
/**
 * Present when the radio is disabled.
 */
export const disabled = 'data-disabled';
/**
 * Present when the radio is readonly.
 */
export const readonly = 'data-readonly';
/**
 * Present when the radio is required.
 */
export const required = 'data-required';
/**
 * Present when the radio indicator begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the radio indicator is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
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
 * Present when the enclosing field has a value. Use `data-checked` for this radio.
 */
export const filled = 'data-filled';
/**
 * Present when the enclosing field has focus. Use `:focus` on the radio root for this radio.
 */
export const focused = 'data-focused';
