import { TransitionStatusDataAttributes } from '../../internals/stateAttributesMapping';

/**
 * Present when the collapsible panel is open.
 */
export const open = 'data-open';
/**
 * Present when the collapsible panel is closed.
 */
export const closed = 'data-closed';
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
 * Present when the collapsible is disabled.
 */
export const disabled = 'data-disabled';
