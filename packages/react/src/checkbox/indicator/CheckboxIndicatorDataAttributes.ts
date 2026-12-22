import * as TransitionStatusDataAttributes from '../../internals/TransitionStatusDataAttributes';

export {
  checked,
  unchecked,
  indeterminate,
  disabled,
  readonly,
  required,
} from '../root/CheckboxRootDataAttributes';

/**
 * Present when the checkbox indicator begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the checkbox indicator is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;

export {
  valid,
  invalid,
  touched,
  dirty,
  filled,
  focused,
} from '../root/CheckboxRootDataAttributes';
