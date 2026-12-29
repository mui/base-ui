import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

export { index, disabled, open } from '../item/AccordionItemDataAttributes';
export { orientation } from '../root/AccordionRootDataAttributes';
/**
 * Present when the panel begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the panel is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
