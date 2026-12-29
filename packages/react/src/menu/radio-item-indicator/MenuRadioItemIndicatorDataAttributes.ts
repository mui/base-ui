import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

export { checked, unchecked } from '../radio-item/MenuRadioItemDataAttributes';
export { highlighted, disabled } from '../item/MenuItemDataAttributes';
/**
 * Present when the radio indicator begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the radio indicator is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
