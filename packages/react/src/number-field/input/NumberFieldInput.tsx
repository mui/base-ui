'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { SafeReact } from '@base-ui/utils/safeReact';
import { warn } from '@base-ui/utils/warn';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { formatNumber } from '@base-ui/utils/formatNumber';
import { useNumberFieldRootContext } from '../root/NumberFieldRootContext';
import type { BaseUIComponentProps } from '../../internals/types';
import { NOOP } from '../../internals/noop';
import { useFieldRootContext } from '../../internals/field-root-context/FieldRootContext';
import { useSetFieldFocused } from '../../internals/field-root-context/useSetFieldFocused';
import { useRegisterFieldControl } from '../../internals/field-register-control/useRegisterFieldControl';
import { useFormContext } from '../../internals/form-context/FormContext';
import { useLabelableContext } from '../../internals/labelable-provider/LabelableContext';
import {
  getNumberLocaleDetails,
  isNumeralChar,
  parseNumber,
  ANY_MINUS_DETECT_RE,
  SIGN_RE,
  FORMAT_CONTROL_DETECT_RE,
} from '../utils/parse';
import type { NumberFieldRootState } from '../root/NumberFieldRoot';
import { stateAttributesMapping } from '../utils/stateAttributesMapping';
import { useRenderElement } from '../../internals/useRenderElement';
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import { useValueChanged } from '../../internals/useValueChanged';
import { REASONS } from '../../internals/reasons';
import { hasNumberFormatRoundingOptions, removeFloatingPointErrors } from '../utils/validate';

const NAVIGATE_KEYS = new Set([
  'Backspace',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'Tab',
  'Enter',
  'Escape',
]);

/**
 * The native input control in the number field.
 * Renders an `<input>` element.
 *
 * Documentation: [Base UI Number Field](https://base-ui.com/react/components/number-field)
 */
export const NumberFieldInput = React.forwardRef(function NumberFieldInput(
  componentProps: NumberFieldInput.Props,
  forwardedRef: React.ForwardedRef<HTMLInputElement>,
) {
  const {
    allowInputSyncRef,
    draftValueRef,
    lastFieldValueRef,
    formatOptionsRef,
    allowNegative,
    id,
    form,
    incrementValue,
    inputMode,
    max,
    min,
    name,
    nameProp,
    setValue,
    state,
    setInputValue,
    setUnparseable,
    formValue,
    locale,
    inputRef,
    onValueCommitted,
    hasPendingCommitRef,
  } = useNumberFieldRootContext();
  const { disabled, readOnly, required, value, inputValue } = state;
  const keySet = allowNegative ? 'signedKeys' : 'keys';

  const { clearErrors } = useFormContext();
  const {
    validationMode,
    setTouched,
    setDirty,
    validityData,
    invalid,
    shouldValidateOnChange,
    validation,
  } = useFieldRootContext();
  const { labelId } = useLabelableContext();

  const setFocused = useSetFieldFocused(disabled, inputRef);

  const blockRevalidationRef = React.useRef(false);
  const pendingCaretRef = React.useRef<number | null>(null);

  useRegisterFieldControl(inputRef, formValue, undefined, !disabled, nameProp);

  // After a paste splices text into the controlled value, the browser would otherwise drop the
  // caret at the end of the new value. Restore it just after the inserted text.
  useIsoLayoutEffect(() => {
    if (pendingCaretRef.current != null) {
      const caret = pendingCaretRef.current;
      pendingCaretRef.current = null;
      inputRef.current?.setSelectionRange(caret, caret);
    }
  });

  // Registration captures the initial value when first enabled. Mark subsequent changes
  // dirty before validation reads the field's required state.
  useIsoLayoutEffect(() => {
    const previous = lastFieldValueRef.current;
    if (previous === undefined && disabled) {
      return;
    }
    lastFieldValueRef.current = value;
    if (previous !== undefined && previous !== value) {
      setDirty(value !== validityData.initialValue);
    }
  }, [disabled, lastFieldValueRef, setDirty, validityData.initialValue, value]);

  useValueChanged(value, () => {
    clearErrors(name);

    if (blockRevalidationRef.current && !shouldValidateOnChange()) {
      blockRevalidationRef.current = false;
      return;
    }

    validation.change(value);
  });

  // Unparseable text validates as empty. Once the text holds the same number again, replace the
  // outcome of any validation that finished meanwhile (even one of the number, since it read the empty
  // input). The hook above only runs when `value` changes.
  const isUnparseable = formValue !== value;
  const unparseableStartRef = React.useRef({ value, validityData });

  useValueChanged(isUnparseable, () => {
    const start = unparseableStartRef.current;
    if (isUnparseable) {
      unparseableStartRef.current = { value, validityData };
      return;
    }

    if (value !== start.value || validityData === start.validityData) {
      return;
    }

    // A late validation of the number itself doesn't make its server error stale.
    if (validityData.value === null) {
      clearErrors(name);
    }

    if (validityData.state.valid === false) {
      validation.commit(value);
    } else {
      validation.change(value);
    }
  });

  const inputProps: React.ComponentProps<'input'> = {
    id,
    form,
    required,
    disabled,
    readOnly,
    inputMode,
    value: inputValue,
    type: 'text',
    autoComplete: 'off',
    autoCorrect: 'off',
    spellCheck: 'false',
    'aria-roledescription': 'Number field',
    'aria-invalid': !disabled && invalid ? true : undefined,
    'aria-labelledby': labelId,
    // If the server's locale does not match the client's locale, the formatting may not match,
    // causing a hydration mismatch.
    suppressHydrationWarning: true,
    onFocus(event) {
      // Read-only inputs are still focusable; only the value-changing handlers stay gated on it.
      if (event.defaultPrevented || disabled) {
        return;
      }

      setFocused(true);
    },
    onBlurCapture() {
      // A field restores the number on blur. Submit it from here on, so that a form submitted by a
      // blur handler doesn't read the field as empty. The text stays without a field, or when disabled
      // or read-only.
      if (isUnparseable && !disabled && !readOnly && setDirty !== NOOP) {
        // Restore the text in the same commit, even if a consumer prevents the bubbling blur.
        ReactDOM.flushSync(() =>
          setInputValue(formatNumber(value, locale, formatOptionsRef.current)),
        );
      }
    },
    onBlur(event) {
      if (event.defaultPrevented || disabled) {
        return;
      }

      setTouched(true);
      setFocused(false);

      if (readOnly) {
        return;
      }

      const hadManualInput = !allowInputSyncRef.current;
      const hadPendingProgrammaticChange = hasPendingCommitRef.current;

      allowInputSyncRef.current = true;

      const isEmpty = inputValue.trim() === '';
      const reason = isEmpty ? REASONS.inputClear : REASONS.inputBlur;
      const formatOptions = formatOptionsRef.current;

      // Without a manual edit, the visible text is purely formatted display, so keep the
      // authoritative numeric value rather than re-parsing it: rounded text discards precision,
      // and compact text (`1.2K`) can't be reversed (e.g. focus/blur with no edits, or blur after
      // a programmatic change).
      let committed = value;
      if (isEmpty) {
        committed = null;
      } else if (hadManualInput) {
        // An unparseable draft may already have been replaced by the formatted value in capture.
        if (draftValueRef.current === null) {
          return;
        }
        committed = parseNumber(inputValue, locale, formatOptions);
        if (committed === null) {
          return;
        }
      }

      // Explicit rounding options apply to the committed value, whether typed or external. Avoid
      // applying Intl's default precision unless the format opts into rounding.
      if (committed !== null && hasNumberFormatRoundingOptions(formatOptions)) {
        committed = removeFloatingPointErrors(committed, formatOptions);
      }

      // A `NaN` value never equals itself, so don't treat it as changed on every blur
      const shouldUpdateValue = value !== committed && !Number.isNaN(committed);

      // Use the stored value after `setValue` clamps it.
      let committedValue = committed;
      if (shouldUpdateValue) {
        blockRevalidationRef.current = !isEmpty;
        const result = setValue(committed, createChangeEventDetails(reason, event.nativeEvent));
        if (result.canceled) {
          blockRevalidationRef.current = false;
          return;
        }
        committedValue = result.value;
        // If validation normalized back to the current value, `useValueChanged` won't fire to
        // reset the flag, so reset it here or the next external change won't revalidate.
        if (committedValue === value) {
          blockRevalidationRef.current = false;
        }
      }
      if (validationMode === 'onBlur') {
        validation.commit(committedValue);
      }
      // Blurring a field that wasn't edited and has no pending change isn't a commit.
      if (hadManualInput || shouldUpdateValue || hadPendingProgrammaticChange) {
        onValueCommitted(committedValue, createGenericEventDetails(reason, event.nativeEvent));
      }

      // Normalize only the displayed text
      const canonicalText = formatNumber(committedValue, locale, formatOptions);
      if (inputValue !== canonicalText) {
        setInputValue(canonicalText);
      }
    },
    onChange(event) {
      // Workaround for https://github.com/react/react/issues/9023
      if (event.nativeEvent.defaultPrevented) {
        return;
      }

      const targetValue = event.currentTarget.value;

      if (targetValue.trim() === '') {
        allowInputSyncRef.current = false;
        draftValueRef.current = null;
        setInputValue(targetValue);
        setValue(null, createChangeEventDetails(REASONS.inputClear, event.nativeEvent));
        return;
      }

      // Update the input text immediately and only fire onValueChange if the typed value is
      // currently parseable into a number. This preserves good UX for IME
      // composition/partial input while still providing live numeric updates when possible.
      const details = getNumberLocaleDetails(locale, formatOptionsRef.current);
      const allowedKeys = details[keySet];
      const isValidCharacterString = Array.from(targetValue).every(
        (ch) =>
          isNumeralChar(ch) ||
          ANY_MINUS_DETECT_RE.test(ch) ||
          allowedKeys.includes(ch) ||
          // Bidi/format controls are stripped by `parseNumber`; don't let them reject the string
          // (RTL locales insert them around exponent/currency signs, e.g. scientific notation).
          FORMAT_CONTROL_DETECT_RE.test(ch),
      );

      // A rejected change leaves the synced text in place, so it doesn't count as a manual edit
      if (!isValidCharacterString) {
        return;
      }

      allowInputSyncRef.current = false;
      const parsedValue = parseNumber(targetValue, locale, formatOptionsRef.current);
      draftValueRef.current = parsedValue;

      setInputValue(targetValue);

      if (parsedValue === null) {
        setUnparseable({ text: targetValue, value });
      } else {
        setValue(parsedValue, createChangeEventDetails(REASONS.inputChange, event.nativeEvent));
      }
    },
    onKeyDown(event) {
      if (event.defaultPrevented || readOnly || disabled) {
        return;
      }

      const nativeEvent = event.nativeEvent;

      const details = getNumberLocaleDetails(locale, formatOptionsRef.current);
      const allowedKeys = details[keySet];
      let isAllowedNonNumericKey = event.key.length === 1 && allowedKeys.includes(event.key);

      const { decimal, currency, percentSign } = details;
      const { selectionStart, selectionEnd } = event.currentTarget;

      // A sign or formatting symbol can replace the existing one in the selection.
      const key = event.key;
      if (
        isAllowedNonNumericKey &&
        (SIGN_RE.test(key) || [decimal, currency, percentSign].includes(key))
      ) {
        const index = SIGN_RE.test(key) ? inputValue.search(SIGN_RE) : inputValue.indexOf(key);
        isAllowedNonNumericKey =
          index < 0 ||
          (selectionStart != null &&
            selectionEnd != null &&
            selectionStart <= index &&
            index < selectionEnd);
      }

      // Alt+ArrowUp/ArrowDown selects smallStep, so don't treat it as a bypass modifier.
      const isStepKey = event.key === 'ArrowUp' || event.key === 'ArrowDown';

      if (
        // Allow composition events (e.g., pinyin)
        // event.nativeEvent.isComposing does not work in Safari:
        // https://bugs.webkit.org/show_bug.cgi?id=165004
        event.which === 229 ||
        (event.altKey && !isStepKey) ||
        event.ctrlKey ||
        event.metaKey ||
        isAllowedNonNumericKey ||
        isNumeralChar(event.key) ||
        NAVIGATE_KEYS.has(event.key)
      ) {
        return;
      }

      // Home/End jump to the corresponding bound, but only when that bound is defined.
      let boundaryValue: number | null = null;
      if (event.key === 'Home' && min != null) {
        boundaryValue = min;
      } else if (event.key === 'End' && max != null) {
        boundaryValue = max;
      }

      // Let the browser handle multi-character keys we don't act on (PageUp, Insert, F-keys,
      // Home/End without min/max); invalid single characters are still blocked below.
      if (event.key.length > 1 && !isStepKey && boundaryValue === null) {
        return;
      }

      // Prevent insertion of text or caret from moving.
      event.preventDefault();
      event.stopPropagation();

      // An invalid single character stops here: its insertion is prevented and nothing changes.
      if (!isStepKey && boundaryValue === null) {
        return;
      }

      if (isStepKey) {
        incrementValue({
          direction: event.key === 'ArrowUp' ? 1 : -1,
          event: nativeEvent,
          reason: REASONS.keyboard,
          commit: true,
        });
      } else {
        // The jump replaces any unsaved text with the bound.
        allowInputSyncRef.current = true;
        setValue(boundaryValue, createChangeEventDetails(REASONS.keyboard, nativeEvent), true);
      }
    },
    onPaste(event) {
      if (event.defaultPrevented || readOnly || disabled) {
        return;
      }

      let pastedData = '';

      try {
        pastedData = event.clipboardData?.getData('text/plain') ?? '';
      } catch {
        /* istanbul ignore else -- `process.env.NODE_ENV` is a build-time constant under test */
        if (process.env.NODE_ENV !== 'production') {
          const ownerStackMessage = SafeReact.captureOwnerStack?.() || '';
          warn(
            '<NumberField.Input> could not read clipboard text during paste handling.',
            ownerStackMessage,
          );
        }

        return;
      }

      // Prevent `onChange` from being called.
      event.preventDefault();

      // Insert the pasted text at the caret/selection instead of replacing the entire value,
      // matching native input behavior (e.g. pasting "5" into "123|" yields "1235").
      // The component renders `type="text"`, which always reports a selection range. Overriding
      // `type` with a selection-less one (`email`, `number`) is unsupported either way: the caret
      // restore above throws on those, so there is no working behavior to preserve here.
      const input = event.currentTarget;
      const selectionStart = input.selectionStart!;
      const selectionEnd = input.selectionEnd!;
      const nextText =
        inputValue.slice(0, selectionStart) + pastedData + inputValue.slice(selectionEnd);

      const parsedValue = parseNumber(nextText, locale, formatOptionsRef.current);

      if (parsedValue !== null) {
        const previousAllowInputSync = allowInputSyncRef.current;
        allowInputSyncRef.current = false;
        const result = setValue(
          parsedValue,
          createChangeEventDetails(REASONS.inputPaste, event.nativeEvent),
        );
        if (result.canceled) {
          allowInputSyncRef.current = previousAllowInputSync;
          return;
        }
        draftValueRef.current = parsedValue;
        pendingCaretRef.current = selectionStart + pastedData.length;
        setInputValue(nextText);
      }
    },
  };

  return useRenderElement('input', componentProps, {
    ref: [forwardedRef, inputRef],
    state,
    props: [inputProps, componentProps, (props) => validation.getValidationProps(disabled, props)],
    stateAttributesMapping,
  });
});

export interface NumberFieldInputState extends NumberFieldRootState {}

export interface NumberFieldInputProps extends BaseUIComponentProps<
  'input',
  NumberFieldInputState,
  React.ComponentPropsWithRef<'input'>
> {
  /**
   * A user-friendly description of the input's role for assistive tech. This is a role
   * description, not an accessible name — use `Field.Label` or `aria-label` to name the control.
   * @default 'Number field'
   */
  'aria-roledescription'?: React.AriaAttributes['aria-roledescription'] | undefined;
}

export namespace NumberFieldInput {
  export type State = NumberFieldInputState;
  export type Props = NumberFieldInputProps;
}
