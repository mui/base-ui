'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ownerDocument } from '@base-ui/utils/owner';
import { isShadowRoot } from '@floating-ui/utils/dom';
import { useFieldControl } from '../../field/control/useFieldControl';
import { FieldControlOwnerContext } from '../../field/control/FieldControlOwnerContext';
import { fieldValidityMapping } from '../../internals/field-constants/constants';
import { unwrapLazyRenderProp, useRenderElement } from '../../internals/useRenderElement';
import { REASONS } from '../../internals/reasons';
import { useRenderedId } from '../../internals/resolveRenderedId';
import { styleHideNativeReveal } from '../../utils/styles';
import { useCSPContext } from '../../internals/csp-context/CSPContext';
import type { BaseUIComponentProps } from '../../internals/types';
import type {
  InputChangeEventDetails,
  InputChangeEventReason,
  InputProps,
  InputState,
} from '../../input/Input';
import { usePasswordFieldRootContext } from '../root/PasswordFieldRootContext';

/**
 * The password input.
 * Renders an `<input>` element.
 * It turns `autocomplete` off while revealed, so browsers don't save the password to autofill
 * history.
 *
 * Documentation: [Base UI Password Field](https://base-ui.com/react/components/password-field)
 */
export const PasswordFieldInput = React.forwardRef(function PasswordFieldInput(
  componentProps: PasswordFieldInput.Props,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) {
  const { id: idProp, render, className, style, ...elementProps } = componentProps;

  const {
    state: { revealed, disabled },
    requestRevealed,
    fallbackInputId,
    setRenderedInputId,
    inputRef,
  } = usePasswordFieldRootContext();

  const { nonce, disableStyleElements } = useCSPContext();

  // An id on the input or its render element is published to the Root, so the toggle's
  // `aria-controls` follows it once mounted.
  const [id, registerIdRef] = useRenderedId(
    { id: idProp, render },
    fallbackInputId,
    setRenderedInputId,
  );

  // A `name` on the render element wins when the props are merged, so the Field registers that one
  // and a Form submits the value under the same name as the native form data.
  const renderElement = unwrapLazyRenderProp(render);
  const renderName = React.isValidElement(renderElement)
    ? (renderElement.props as { name?: string | undefined }).name
    : undefined;

  // The Root owns `disabled`, so the input and the toggle share it.
  const control = useFieldControl({
    ...elementProps,
    name: renderName ?? elementProps.name,
    id,
    disabled,
  });

  // A field that starts revealed mounts as `type="password"` and switches to text once mounted.
  // WebKit, Blink and Gecko all remember that a field has been a password field and keep
  // treating it as one once it's revealed, so they still offer to save a password typed while it
  // shows as text. A field that starts hidden already mounts as one, so it doesn't re-render.
  // This keeps the server-rendered markup masked too.
  const [maskedForMount, setMaskedForMount] = React.useState(revealed);
  const showsText = revealed && !maskedForMount;

  // The last native input attached. A ref callback that changes on every render reattaches to
  // the same input, which must not switch its type again: that clears the browser's undo history.
  const lastInputRef = React.useRef<HTMLInputElement | null>(null);

  // The input's form is read when the events fire, so a late or changed form owner is followed.
  const handleFormEvent = useStableCallback((event: Event) => {
    const input = inputRef.current;
    if (input && event.target === input.form) {
      requestRevealed(event.type === 'submit' ? REASONS.formSubmit : REASONS.formReset, event);
    }
  });

  // Runs whenever a native input is attached, so one rendered after the Root, or later by a
  // render element, is covered too. The merged ref calls the cleanup when the input detaches.
  const handleInputRef = React.useCallback(
    (input: HTMLInputElement | null) => {
      if (!input) {
        return undefined;
      }

      // A native input that replaces another one while revealed is created as text. Making it a
      // password field once gives it the same classification as the first one.
      if (input !== lastInputRef.current && input.type !== 'password') {
        const type = input.type;
        input.type = 'password';
        input.type = type;
      }

      lastInputRef.current = input;
      setMaskedForMount(false);

      // Capture listeners run before a form handler can stop propagation. `submit` and `reset`
      // don't leave a shadow root, so the input's shadow root is listened to as well as its
      // document, which also covers an input moved into its form after it attaches.
      const doc = ownerDocument(input);
      const rootNode = input.getRootNode();
      const targets: Array<Document | ShadowRoot> = isShadowRoot(rootNode)
        ? [doc, rootNode]
        : [doc];

      return mergeCleanups(
        ...targets.flatMap((target) => [
          addEventListener(target, 'reset', handleFormEvent, true),
          addEventListener(target, 'submit', handleFormEvent, true),
        ]),
      );
    },
    [handleFormEvent],
  );

  const state: PasswordFieldInput.State = { ...control.state, revealed };

  const element = useRenderElement('input', componentProps, {
    ref: [forwardedRef, inputRef, registerIdRef, handleInputRef, control.ref],
    state,
    props: [
      // Password-friendly defaults; consumer props override them.
      {
        autoComplete: 'current-password',
        autoCapitalize: 'off',
        autoCorrect: 'off',
        spellCheck: false,
      },
      ...control.props,
      // Hides the browser's own reveal button, through the style rendered below.
      { className: styleHideNativeReveal.className },
      // The input owns `type`, so a spread `type` can't break switching. While revealed,
      // `autocomplete` is off, which keeps the value out of autofill history whatever the
      // submission path.
      showsText ? { type: 'text', autoComplete: 'off' } : { type: 'password' },
    ],
    stateAttributesMapping: fieldValidityMapping,
  });

  return (
    <React.Fragment>
      {!disableStyleElements && styleHideNativeReveal.getElement(nonce)}
      {/* A Base UI Input used as the render element keeps this input as the Field's control. */}
      <FieldControlOwnerContext.Provider value={control.state}>
        {element}
      </FieldControlOwnerContext.Provider>
    </React.Fragment>
  );
});

export interface PasswordFieldInputState extends InputState {
  /**
   * Whether the password is currently revealed as plain text.
   */
  revealed: boolean;
}

export interface PasswordFieldInputProps
  extends
    Omit<InputProps, 'type' | 'disabled' | 'className' | 'style' | 'render'>,
    Pick<BaseUIComponentProps<'input', PasswordFieldInputState>, 'className' | 'style' | 'render'> {
  /**
   * The id of the input element.
   * The toggle's `aria-controls` follows it once the input mounts. To point it at the input in
   * server-rendered markup, set `id` on `PasswordField.Root` instead. Inside a Field, the Field's
   * id is used until hydration.
   */
  id?: string | undefined;
  /**
   * The browser autofill hint for the input.
   * Use `'new-password'` on sign-up or change-password forms so browsers and password managers
   * offer to generate one.
   * While the password is revealed, the input renders `autocomplete="off"` instead.
   * Set it here rather than on a `render` element, whose props take precedence.
   * @default 'current-password'
   */
  autoComplete?: InputProps['autoComplete'] | undefined;
}

export type PasswordFieldInputChangeEventReason = InputChangeEventReason;
export type PasswordFieldInputChangeEventDetails = InputChangeEventDetails;

export namespace PasswordFieldInput {
  export type State = PasswordFieldInputState;
  export type Props = PasswordFieldInputProps;
  export type ChangeEventReason = PasswordFieldInputChangeEventReason;
  export type ChangeEventDetails = PasswordFieldInputChangeEventDetails;
}
