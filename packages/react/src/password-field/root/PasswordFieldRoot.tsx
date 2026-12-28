'use client';
import * as React from 'react';
import { useControlled } from '@base-ui/utils/useControlled';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { NOOP } from '../../internals/noop';
import { useFieldRootContext } from '../../internals/field-root-context/FieldRootContext';
import { useFieldsetRootContext } from '../../fieldset/root/FieldsetRootContext';
import { useLabelableContext } from '../../internals/labelable-provider/LabelableContext';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { FieldRootState } from '../../field/root/FieldRoot';
import { PasswordFieldRootContext } from './PasswordFieldRootContext';

/**
 * Provides the password visibility and the input's id to the other parts.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Password Field](https://base-ui.com/react/components/password-field)
 */
export function PasswordFieldRoot(props: PasswordFieldRoot.Props) {
  const {
    id: idProp,
    revealed: revealedProp,
    defaultRevealed = false,
    onRevealedChange,
    disabled: disabledProp = false,
    readOnly = false,
    children,
  } = props;

  // A native `<fieldset disabled>` doesn't disable a non-native toggle, so the Fieldset's state is
  // read directly, as `Field.Root` does, for a field that isn't wrapped in one.
  const disabledFieldset = useFieldsetRootContext(true)?.disabled;
  const { disabled: fieldDisabled, state: fieldState } = useFieldRootContext();
  const disabled = disabledFieldset || fieldDisabled || disabledProp;

  // A Field control resolves its id as `controlId ?? id`. Inside a Field, an input without an
  // explicit id takes the Field's id, so only a standalone input needs a generated one.
  const { controlId, registerControlId } = useLabelableContext();
  const defaultId = useBaseUiId();
  const fallbackInputId = idProp ?? (registerControlId === NOOP ? defaultId : undefined);

  // An id on the input's render element wins, so the Input publishes it once mounted.
  const [renderedInputId, setRenderedInputId] = React.useState<string | undefined>(undefined);
  const inputId = (renderedInputId ?? controlId ?? fallbackInputId) || undefined;

  const [revealed, setRevealedState] = useControlled({
    controlled: revealedProp,
    default: defaultRevealed,
    name: 'PasswordField',
    state: 'revealed',
  });

  const isControlled = revealedProp !== undefined;
  const [initialRevealed] = React.useState(revealed);

  const inputRef = React.useRef<HTMLInputElement>(null);
  // Uncontrolled, the visibility that the latest accepted change leads to. A handler can toggle,
  // reset and submit in one go, before any of them renders, so each change applies to the one
  // before it.
  const pendingRevealedRef = React.useRef(revealed);

  // Submitting the owning form hides the password, and resetting it restores the initial
  // visibility. Neither has to happen before the browser reads the form, because `autocomplete`
  // and mounting as a password protect the value whatever its type is then.
  const requestRevealed = useStableCallback(
    (reason: PasswordFieldRoot.ChangeEventReason, event: Event, trigger?: Element) => {
      const currentRevealed = isControlled ? revealed : pendingRevealedRef.current;

      let nextRevealed = !currentRevealed;
      if (reason === REASONS.formSubmit) {
        nextRevealed = false;
      } else if (reason === REASONS.formReset) {
        nextRevealed = initialRevealed;
      }

      // A controlled parent may not have applied an earlier change yet, such as a reveal in a
      // transition, so a submit or reset is always reported.
      const alwaysReported = isControlled && reason !== REASONS.none;
      if (nextRevealed === currentRevealed && !alwaysReported) {
        return;
      }

      const eventDetails = createChangeEventDetails(reason, event, trigger);
      onRevealedChange?.(nextRevealed, eventDetails);

      if (eventDetails.isCanceled) {
        return;
      }

      if (!isControlled) {
        pendingRevealedRef.current = nextRevealed;
      }

      setRevealedState(nextRevealed);
    },
  );

  const state: PasswordFieldRoot.State = React.useMemo(
    () => ({ ...fieldState, disabled, readOnly, revealed }),
    [fieldState, disabled, readOnly, revealed],
  );

  const contextValue: PasswordFieldRootContext = React.useMemo(
    () => ({
      state,
      requestRevealed,
      inputId,
      fallbackInputId,
      setRenderedInputId,
      inputRef,
    }),
    [state, requestRevealed, inputId, fallbackInputId],
  );

  return (
    <PasswordFieldRootContext.Provider value={contextValue}>
      {children}
    </PasswordFieldRootContext.Provider>
  );
}

export interface PasswordFieldRootState extends FieldRootState {
  /**
   * Whether the password is currently revealed as plain text.
   */
  revealed: boolean;
  /**
   * Whether the user should be unable to change the field value.
   */
  readOnly: boolean;
}

export interface PasswordFieldRootProps {
  /**
   * The id of the input element.
   */
  id?: string | undefined;
  /**
   * Whether the password is currently revealed as plain text.
   *
   * To render an uncontrolled password field, use the `defaultRevealed` prop instead.
   */
  revealed?: boolean | undefined;
  /**
   * Whether the password is initially revealed as plain text.
   *
   * To render a controlled password field, use the `revealed` prop instead.
   * @default false
   */
  defaultRevealed?: boolean | undefined;
  /**
   * Callback fired when the password visibility is requested to change.
   * Besides the toggle, submitting the owning form hides the password (`'form-submit'`), and
   * resetting it restores the initial visibility (`'form-reset'`). When `revealed` is controlled,
   * a submit or reset is reported even if the visibility already matches.
   * To submit from code, call `form.requestSubmit()`: `form.submit()` fires no `submit` event, so
   * the password stays revealed. To prevent either change, call `eventDetails.cancel()`. Calling
   * `preventDefault()` on the form's event only cancels what the browser does, such as resetting
   * the values.
   */
  onRevealedChange?:
    ((revealed: boolean, eventDetails: PasswordFieldRoot.ChangeEventDetails) => void) | undefined;
  /**
   * Whether the component should ignore user interaction.
   * Applies to both the input and the toggle.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Whether the user should be unable to change the field value.
   * The toggle can still reveal the password.
   * @default false
   */
  readOnly?: boolean | undefined;
  /**
   * The parts of the password field.
   */
  children?: React.ReactNode;
}

export type PasswordFieldRootChangeEventReason =
  typeof REASONS.none | typeof REASONS.formSubmit | typeof REASONS.formReset;
export type PasswordFieldRootChangeEventDetails =
  BaseUIChangeEventDetails<PasswordFieldRoot.ChangeEventReason>;

export namespace PasswordFieldRoot {
  export type State = PasswordFieldRootState;
  export type Props = PasswordFieldRootProps;
  export type ChangeEventReason = PasswordFieldRootChangeEventReason;
  export type ChangeEventDetails = PasswordFieldRootChangeEventDetails;
}
