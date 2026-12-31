import type { REASONS } from '../../internals/reasons';

export type Direction = -1 | 1;

export type DirectionalChangeReason =
  | typeof REASONS.incrementPress
  | typeof REASONS.decrementPress
  | typeof REASONS.wheel
  | typeof REASONS.scrub
  | typeof REASONS.keyboard;

export interface ChangeEventCustomProperties {
  direction?: Direction | undefined;
}

export interface IncrementValueParameters {
  direction: Direction;
  event?: Event | React.SyntheticEvent | undefined;
  reason: DirectionalChangeReason;
  /**
   * Number of multiples of the directional step to apply. Defaults to one.
   */
  steps?: number | undefined;
  /**
   * Whether an applied change is final and reported through `onValueCommitted` right away.
   */
  commit?: boolean | undefined;
}

/**
 * What a value change request did. `value` is the value the field holds after the request: the
 * validated value when it was applied, or the unchanged value when `onValueChange` canceled it.
 * `changed` is `true` only when `onValueChange` fired and was not canceled.
 */
export interface ValueChangeResult {
  value: number | null;
  changed: boolean;
  canceled?: true | undefined;
}

export interface EventWithOptionalKeyState {
  altKey?: boolean | undefined;
  shiftKey?: boolean | undefined;
}
