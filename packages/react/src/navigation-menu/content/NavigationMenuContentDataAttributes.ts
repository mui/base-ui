import * as TransitionStatusDataAttributes from '../../internals/TransitionStatusDataAttributes';

export { open, closed } from '../../utils/popups/CommonPopupDataAttributes';
/**
 * Present when the content begins animating in.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the content is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
/**
 * Which direction another trigger was activated from.
 * @type {'left' | 'right' | 'up' | 'down'}
 */
export const activationDirection = 'data-activation-direction';
