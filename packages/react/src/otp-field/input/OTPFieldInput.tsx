'use client';
import * as React from 'react';
import { SafeReact } from '@base-ui/utils/safeReact';
import { warn } from '@base-ui/utils/warn';
import { platform } from '@base-ui/utils/platform';
import { stopEvent } from '../../utils/popups/event';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import type { BaseUIComponentProps } from '../../internals/types';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { useSetFieldFocused } from '../../internals/field-root-context/useSetFieldFocused';
import { useRenderElement } from '../../internals/useRenderElement';
import { REASONS } from '../../internals/reasons';
import { useOTPFieldRootContext } from '../root/OTPFieldRootContext';
import type { OTPFieldRootState } from '../root/OTPFieldRoot';
import { inputStateAttributesMapping } from '../utils/stateAttributesMapping';
import { getOTPCharacters, removeOTPCharacter, replaceOTPValue } from '../utils/otp';

/**
 * An individual OTP character input.
 * Renders an `<input>` element.
 *
 * Documentation: [Base UI OTP Field](https://base-ui.com/react/components/otp-field)
 */
export const OTPFieldInput = React.forwardRef(function OTPFieldInput(
  componentProps: OTPFieldInput.Props,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) {
  const {
    'aria-label': externalAriaLabel,
    'aria-labelledby': externalAriaLabelledBy,
    render,
    className,
    style,
    ...elementProps
  } = componentProps;

  const {
    activeIndex,
    autoComplete,
    form,
    focusInput,
    handleInputBlur,
    handleInputFocus,
    id,
    inputMode,
    inputAriaLabelledBy,
    invalid,
    mask,
    pattern,
    normalizeInput,
    normalizeValue,
    setFocused: setRootFocused,
    setValue,
    state,
    validationType,
  } = useOTPFieldRootContext();
  const { disabled, length, readOnly, required, value } = state;

  const { ref: listItemRef, index } = useCompositeListItem({ guess: true });
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const setFocused = useSetFieldFocused(disabled, inputRef, setRootFocused);
  const direction = useDirection();

  // While an IME composition is active, Safari exposes the in-progress text through `onChange`
  // as an accumulating string (`d`, then `dd`, then `ddd`). Committing those intermediate values
  // would treat them as bulk input and fill too many slots, so the text is only buffered here
  // and committed once on `compositionend`.
  const [composingValue, setComposingValue] = React.useState<string | null>(null);

  const valueCharacters = getOTPCharacters(value);
  const slotValue = valueCharacters[index] ?? '';
  const inputState: OTPFieldInputState = {
    ...state,
    value: slotValue,
    index,
    filled: slotValue !== '',
  };
  const ariaLabel = index === 0 ? undefined : externalAriaLabel;

  /* istanbul ignore else -- `process.env.NODE_ENV` is a build-time constant under test */
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useEffect(() => {
      if (index !== 0 || externalAriaLabel == null || inputRef.current?.labels?.length) {
        return;
      }

      const ownerStackMessage = SafeReact.captureOwnerStack?.() || '';
      warn(
        '<OTPField.Input> ignores `aria-label` on the first input. Use a `<label>` or `<Field.Label>` to label the OTP field.',
        ownerStackMessage,
      );
    }, [index, externalAriaLabel]);
  }

  function commitValue(
    rawValue: string,
    reason: typeof REASONS.inputChange | typeof REASONS.inputPaste,
    event: React.SyntheticEvent<HTMLInputElement>,
  ) {
    const nextDigits = normalizeInput(rawValue, reason, event.nativeEvent);

    if (nextDigits === '') {
      // Typed input edits the slot in place: clear it, or restore its character when every
      // typed character was rejected. An empty or fully rejected paste changes nothing.
      if (reason === REASONS.inputChange) {
        if (rawValue === '') {
          setValue(removeOTPCharacter(value, index), REASONS.inputClear, event.nativeEvent);
        } else if (slotValue !== '') {
          event.currentTarget.value = slotValue;
          event.currentTarget.select();
        }
      }
      return;
    }

    setValue(
      replaceOTPValue(value, index, nextDigits, length, validationType, normalizeValue),
      reason,
      event.nativeEvent,
      Math.min(index + getOTPCharacters(nextDigits).length, length - 1),
    );
  }

  const inputProps: React.ComponentProps<'input'> = {
    id: index === 0 || id == null ? id : `${id}-${index + 1}`,
    value: composingValue ?? slotValue,
    type: mask ? 'password' : 'text',
    inputMode,
    autoComplete: index === 0 ? autoComplete : 'off',
    autoCorrect: 'off',
    spellCheck: 'false',
    enterKeyHint: index === length - 1 ? 'done' : 'next',
    // Only the first slot has a max length to avoid password manager bubbles appearing after later inputs.
    maxLength: index === 0 ? length : undefined,
    tabIndex: activeIndex === index ? 0 : -1,
    disabled,
    form,
    pattern,
    readOnly,
    required,
    'aria-labelledby':
      ariaLabel == null ? (externalAriaLabelledBy ?? inputAriaLabelledBy) : undefined,
    'aria-invalid': !disabled && invalid ? true : undefined,
    'aria-label': ariaLabel,
    onMouseDown(event) {
      if (event.defaultPrevented || disabled) {
        return;
      }

      event.preventDefault();
      focusInput(index);
    },
    onFocus(event) {
      if (event.defaultPrevented || disabled) {
        return;
      }

      setFocused(true);
      handleInputFocus(index, event);
    },
    onBlur(event) {
      if (event.defaultPrevented) {
        return;
      }

      // Focus moving to a sibling slot stays inside the root; `handleInputBlur` clears the
      // focused state only when focus leaves the root, so slot-to-slot moves don't churn it.
      handleInputBlur(event);
    },
    onCompositionStart() {
      // Some Android keyboards report all text as always-composing, so Android keeps
      // committing through `onChange`.
      if (!platform.os.android) {
        setComposingValue(slotValue);
      }
    },
    onCompositionEnd(event) {
      if (composingValue == null) {
        return;
      }

      setComposingValue(null);

      if (!disabled && !readOnly) {
        commitValue(event.currentTarget.value, REASONS.inputChange, event);
      }
    },
    onChange(event) {
      if (event.defaultPrevented || disabled || readOnly) {
        return;
      }

      if (composingValue != null) {
        setComposingValue(event.currentTarget.value);
        return;
      }

      commitValue(event.currentTarget.value, REASONS.inputChange, event);
    },
    onKeyDown(event) {
      // Browsers deliver real key names (such as `Backspace`) for keydowns inside a composition.
      // The IME owns editing until `compositionend`, so OTP commands must not run on them.
      if (event.defaultPrevented || disabled || composingValue != null) {
        return;
      }

      const lastIndex = Math.max(length - 1, 0);
      const endTargetIndex = Math.min(valueCharacters.length, lastIndex);
      const hasBoundaryModifier = (event.ctrlKey || event.metaKey) && !event.altKey;
      const isRtl = direction === 'rtl';
      let navigationIndex: number | undefined;

      // `focusInput` clamps the index to the rendered slots.
      if (event.key === (isRtl ? 'ArrowRight' : 'ArrowLeft')) {
        navigationIndex = hasBoundaryModifier ? 0 : index - 1;
      } else if (event.key === (isRtl ? 'ArrowLeft' : 'ArrowRight')) {
        navigationIndex = hasBoundaryModifier ? endTargetIndex : Math.min(lastIndex, index + 1);
      } else if (event.key === 'Home' || event.key === 'ArrowUp') {
        navigationIndex = 0;
      } else if (event.key === 'End' || event.key === 'ArrowDown') {
        navigationIndex = endTargetIndex;
      }

      if (navigationIndex != null) {
        stopEvent(event);
        focusInput(navigationIndex);
        return;
      }

      if (readOnly) {
        return;
      }

      function setKeyboardValue(nextValue: string, targetIndex: number) {
        setValue(nextValue, REASONS.keyboard, event.nativeEvent, targetIndex);
      }

      if (event.key === 'Backspace' && hasBoundaryModifier) {
        stopEvent(event);
        setKeyboardValue('', 0);
        return;
      }

      if (event.key === 'Delete') {
        stopEvent(event);
        setKeyboardValue(removeOTPCharacter(value, index), index);
        return;
      }

      const fullSelection =
        event.currentTarget.selectionStart === 0 &&
        event.currentTarget.selectionEnd === event.currentTarget.value.length;

      if (event.key.length === 1 && fullSelection && slotValue === event.key) {
        stopEvent(event);
        if (index < length - 1) {
          focusInput(index + 1);
        }
        return;
      }

      if (event.key === 'Backspace') {
        stopEvent(event);
        const targetIndex = Math.max(0, index - 1);
        const deleteIndex = slotValue === '' ? targetIndex : index;
        setKeyboardValue(removeOTPCharacter(value, deleteIndex), targetIndex);
      }
    },
    onPaste(event) {
      if (event.defaultPrevented || disabled || readOnly) {
        return;
      }

      let rawValue = '';

      try {
        rawValue = event.clipboardData?.getData('text/plain') ?? '';
      } catch {
        /* istanbul ignore else -- `process.env.NODE_ENV` is a build-time constant under test */
        if (process.env.NODE_ENV !== 'production') {
          const ownerStackMessage = SafeReact.captureOwnerStack?.() || '';
          warn(
            '<OTPField.Input> could not read clipboard text during paste handling.',
            ownerStackMessage,
          );
        }

        return;
      }

      event.preventDefault();
      commitValue(rawValue, REASONS.inputPaste, event);
    },
  };

  return useRenderElement('input', componentProps, {
    ref: [forwardedRef, listItemRef, inputRef],
    state: inputState,
    props: [inputProps, elementProps],
    stateAttributesMapping: inputStateAttributesMapping,
  });
});

export interface OTPFieldInputState extends Omit<OTPFieldRootState, 'filled' | 'value'> {
  /**
   * Whether this input contains a character.
   */
  filled: boolean;
  /**
   * The input index.
   */
  index: number;
  /**
   * The character rendered in this slot.
   */
  value: string;
}

export interface OTPFieldInputProps extends BaseUIComponentProps<
  'input',
  OTPFieldInputState,
  React.ComponentPropsWithRef<'input'>
> {}

export namespace OTPFieldInput {
  export type State = OTPFieldInputState;
  export type Props = OTPFieldInputProps;
}
