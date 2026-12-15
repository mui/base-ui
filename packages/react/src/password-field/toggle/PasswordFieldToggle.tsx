'use client';
import * as React from 'react';
import { ownerDocument } from '@base-ui/utils/owner';
import { isShadowRoot } from '@floating-ui/utils/dom';
import { useButton } from '../../internals/use-button/useButton';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps, NativeButtonProps } from '../../internals/types';
import { REASONS } from '../../internals/reasons';
import { usePasswordFieldRootContext } from '../root/PasswordFieldRootContext';
import { PasswordFieldToggleContext } from './PasswordFieldToggleContext';

/**
 * A button that toggles the password's visibility.
 * Renders a `<button>` element.
 * Label it with `aria-label` or text outside the indicator, which is hidden from assistive
 * technology.
 * Its pressed state is announced to screen readers, so don't change the label when it's pressed.
 *
 * Documentation: [Base UI Password Field](https://base-ui.com/react/components/password-field)
 */
export const PasswordFieldToggle = React.forwardRef(function PasswordFieldToggle(
  componentProps: PasswordFieldToggle.Props,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
) {
  const {
    disabled: disabledProp = false,
    nativeButton = true,
    render,
    className,
    style,
    ...elementProps
  } = componentProps;

  const {
    state: { revealed, disabled: rootDisabled },
    requestRevealed,
    inputId,
    inputRef,
  } = usePasswordFieldRootContext();

  const disabled = rootDisabled || disabledProp;

  const { getButtonProps, buttonRef } = useButton({ disabled, native: nativeButton });

  const state: PasswordFieldToggle.State = { revealed, disabled };

  const element = useRenderElement('button', componentProps, {
    ref: [forwardedRef, buttonRef],
    state,
    props: [
      {
        // A toggle button: `aria-pressed` is announced reliably on change, unlike a swapped
        // `aria-label` (which VoiceOver in particular often fails to re-announce).
        'aria-pressed': revealed,
        'aria-controls': inputId,
        // A pointer press on the toggle keeps focus (and the caret) on a focused input, so the
        // user can keep typing. Keyboard activation has no `mousedown` and focuses the toggle.
        onMouseDown(event) {
          const input = inputRef.current;
          if (event.button !== 0 || !input) {
            return;
          }

          // The input's own root reports its focus even inside a closed shadow root, which a
          // traversal from the document can't enter.
          const root = input.getRootNode();
          /* eslint-disable @typescript-eslint/no-deprecated -- Read `.activeElement` directly to check the input's own root. */
          const activeElement = isShadowRoot(root)
            ? root.activeElement
            : ownerDocument(input).activeElement;
          /* eslint-enable @typescript-eslint/no-deprecated */

          if (activeElement === input) {
            event.preventDefault();
          }
        },
        onClick(event) {
          requestRevealed(REASONS.none, event.nativeEvent, event.currentTarget);
        },
      },
      elementProps,
      getButtonProps,
      // `type` isn't part of the props, and a spread or untyped one is overridden too, so the
      // toggle doesn't submit a form.
      nativeButton ? { type: 'button' } : undefined,
    ],
  });

  return (
    <PasswordFieldToggleContext.Provider value={disabled}>
      {element}
    </PasswordFieldToggleContext.Provider>
  );
});

export interface PasswordFieldToggleState {
  /**
   * Whether the password is currently revealed as plain text.
   */
  revealed: boolean;
  /**
   * Whether the toggle should ignore user interaction.
   */
  disabled: boolean;
}

export interface PasswordFieldToggleProps
  extends
    NativeButtonProps,
    Omit<BaseUIComponentProps<'button', PasswordFieldToggleState>, 'type'> {
  /**
   * Whether the toggle should ignore user interaction.
   * Use the `disabled` prop on `PasswordField.Root` to disable the input as well.
   * @default false
   */
  disabled?: boolean | undefined;
}

export namespace PasswordFieldToggle {
  export type State = PasswordFieldToggleState;
  export type Props = PasswordFieldToggleProps;
}
