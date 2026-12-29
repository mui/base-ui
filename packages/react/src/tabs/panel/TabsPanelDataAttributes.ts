import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

export { activationDirection, orientation } from '../root/TabsRootDataAttributes';
/**
 * Indicates the index of the tab panel.
 */
export const index = 'data-index';
/**
 * Present when the panel is hidden.
 */
export const hidden = 'data-hidden';
/**
 * Present when the panel begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the panel is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
