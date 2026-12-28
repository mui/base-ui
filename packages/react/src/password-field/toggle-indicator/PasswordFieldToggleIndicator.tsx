'use client';
import * as React from 'react';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useTransitionStatus } from '../../internals/useTransitionStatus';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { transitionStatusMapping } from '../../internals/stateAttributesMapping';
import { usePasswordFieldRootContext } from '../root/PasswordFieldRootContext';
import { PasswordFieldToggleContext } from '../toggle/PasswordFieldToggleContext';

/**
 * Indicates whether the password is revealed or hidden.
 * Renders a `<span>` element that is hidden from assistive technology.
 *
 * Documentation: [Base UI Password Field](https://base-ui.com/react/components/password-field)
 */
export const PasswordFieldToggleIndicator = React.forwardRef(function PasswordFieldToggleIndicator(
  componentProps: PasswordFieldToggleIndicator.Props,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const { match, render, className, style, ...elementProps } = componentProps;

  const {
    state: { revealed, disabled: rootDisabled, readOnly },
  } = usePasswordFieldRootContext();

  // Inside a toggle, the indicator follows the toggle's own `disabled` prop too.
  const disabled = React.useContext(PasswordFieldToggleContext) ?? rootDisabled;

  // Without `match`, the indicator always renders and reflects the state through `data-revealed`.
  const rendered = match === undefined || (match === 'on') === revealed;

  const { mounted, transitionStatus, setMounted } = useTransitionStatus(rendered);

  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);

  useOpenChangeComplete({
    batch: true,
    enabled: !rendered,
    open: rendered,
    ref: indicatorRef,
    onComplete() {
      if (!rendered) {
        setMounted(false);
      }
    },
  });

  const state: PasswordFieldToggleIndicator.State = {
    revealed,
    disabled,
    readOnly,
    transitionStatus,
  };

  // Disabled while unmounted so a render element is never resolved, or suspended on, for an
  // indicator that isn't shown.
  return useRenderElement('span', componentProps, {
    enabled: mounted,
    ref: [forwardedRef, indicatorRef],
    state,
    props: [{ 'aria-hidden': true }, elementProps],
    stateAttributesMapping: transitionStatusMapping,
  });
});

export interface PasswordFieldToggleIndicatorState {
  /**
   * Whether the password is currently revealed as plain text.
   */
  revealed: boolean;
  /**
   * Whether the toggle should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the user should be unable to change the field value.
   */
  readOnly: boolean;
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
}

export interface PasswordFieldToggleIndicatorProps extends BaseUIComponentProps<
  'span',
  PasswordFieldToggleIndicatorState
> {
  /**
   * The password state the indicator renders in.
   * Use `'on'` for the icon shown while the password is revealed (the toggle is pressed), and
   * `'off'` for the icon shown while it is hidden.
   * When omitted, the indicator always renders.
   */
  match?: 'on' | 'off' | undefined;
}

export namespace PasswordFieldToggleIndicator {
  export type State = PasswordFieldToggleIndicatorState;
  export type Props = PasswordFieldToggleIndicatorProps;
}
