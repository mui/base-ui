import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

export { checked, unchecked } from '../checkbox-item/MenuCheckboxItemDataAttributes';
export { highlighted, disabled } from '../item/MenuItemDataAttributes';
/**
 * Present when the indicator begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the indicator is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
