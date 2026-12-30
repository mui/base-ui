import * as TransitionStatusDataAttributes from '../../internals/TransitionStatusDataAttributes';

export { checked, unchecked, disabled, readonly, required } from '../root/RadioRootDataAttributes';

/**
 * Present when the radio indicator begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the radio indicator is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;

export { valid, invalid, touched, dirty, filled, focused } from '../root/RadioRootDataAttributes';
