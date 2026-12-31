import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Indicates the index of the accordion item.
 * @type {number}
 */
export const index = 'data-index';
/**
 * Present when the accordion panel is open.
 */
export const open = 'data-open';
/**
 * Present when the accordion panel is closed.
 */
export const closed = 'data-closed';
/**
 * Indicates the orientation of the accordion.
 */
export const orientation = 'data-orientation';
/**
 * Present when the accordion item is disabled.
 */
export const disabled = 'data-disabled';
/**
 * Present when the panel begins animating in. May also be present while a
 * `hiddenUntilFound` panel is closed to prepare its opening transition.
 */
export const startingStyle = TransitionStatusDataAttributes.startingStyle;
/**
 * Present when the panel is animating out.
 */
export const endingStyle = TransitionStatusDataAttributes.endingStyle;
/**
 * Present when the accordion item's panel is hidden.
 */
export const hidden = 'data-hidden';
