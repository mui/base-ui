import type * as React from 'react';
import { isEventFromCurrentTarget } from './popups/element';

/**
 * Returns the props that disable an element while optionally keeping it focusable.
 */
export function getFocusableWhenDisabledProps(
  parameters: FocusableWhenDisabledParameters,
): FocusableWhenDisabledProps {
  const {
    focusableWhenDisabled,
    disabled,
    composite = false,
    disabledKeys = 'all',
    tabIndex = 0,
    isNativeButton,
  } = parameters;

  const props: FocusableWhenDisabledProps = {
    // Tab always moves focus away. Some composites also handle navigation themselves.
    onKeyDown(event) {
      if (
        disabled &&
        focusableWhenDisabled &&
        event.key !== 'Tab' &&
        (disabledKeys === 'all' || event.key === ' ' || event.key === 'Enter') &&
        isEventFromCurrentTarget(event)
      ) {
        event.preventDefault();
      }
    },
  };

  // we can't explicitly assign `undefined` to any of these props because it
  // would otherwise prevent subsequently merged props from setting them
  if (!composite) {
    props.tabIndex = disabled && !isNativeButton && !focusableWhenDisabled ? -1 : tabIndex;
  }

  if (isNativeButton ? (focusableWhenDisabled ?? composite) : disabled) {
    props['aria-disabled'] = disabled;
  }

  if (isNativeButton && !focusableWhenDisabled) {
    props.disabled = disabled;
  }

  return props;
}

interface FocusableWhenDisabledProps {
  'aria-disabled'?: boolean | undefined;
  disabled?: boolean | undefined;
  onKeyDown: (event: React.KeyboardEvent) => void;
  tabIndex?: number | undefined;
}

export interface FocusableWhenDisabledParameters {
  /**
   * Whether the component should be focusable when disabled.
   * When `undefined`, composite items are focusable when disabled by default.
   */
  focusableWhenDisabled?: boolean | undefined;
  /** Which keys to prevent by default when the disabled item has focus. */
  disabledKeys?: 'all' | 'activation' | undefined;
  /**
   * The disabled state of the component.
   */
  disabled: boolean;
  /**
   * Whether this is a composite item or not.
   * @default false
   */
  composite?: boolean | undefined;
  /**
   * @default 0
   */
  tabIndex?: number | undefined;
  /**
   * @default true
   */
  isNativeButton: boolean;
}
