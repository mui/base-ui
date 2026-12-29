'use client';
import * as React from 'react';
import { SafeReact } from '@base-ui/utils/safeReact';
import { warn } from '@base-ui/utils/warn';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { formatNumber } from '@base-ui/utils/formatNumber';
import { useNumberFieldRootContext } from '../root/NumberFieldRootContext';
import type { BaseUIComponentProps } from '../../internals/types';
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
import type { ValueChangeResult } from '../utils/types';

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
  const { render, className, style, ...elementProps } = componentProps;

  const {
    allowInputSyncRef,
    draftValueRef,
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
    locale,
    inputRef,
    onValueCommitted,
    hasPendingCommitRef,
  } = useNumberFieldRootContext();
  const { disabled, readOnly, required, value, inputValue } = state;
  const keySet = allowNegative ? 'signedKeys' : 'keys';

  const { clearErrors } = useFormContext();
  const { validationMode, setTouched, invalid, shouldValidateOnChange, validation } =
    useFieldRootContext();
  const { labelId } = useLabelableContext();

  const setFocused = useSetFieldFocused(disabled, inputRef);

  const blockRevalidationRef = React.useRef(false);
  const pendingCaretRef = React.useRef<number | null>(null);

  useRegisterFieldControl(inputRef, value, undefined, !disabled, nameProp);

  // After a paste splices text into the controlled value, the browser would otherwise drop the
  // caret at the end of the new value. Restore it just after the inserted text.
  useIsoLayoutEffect(() => {
    if (pendingCaretRef.current != null) {
      const caret = pendingCaretRef.current;
      pendingCaretRef.current = null;
      inputRef.current?.setSelectionRange(caret, caret);
    }
  });

  useValueChanged(value, () => {
    clearErrors(name);

    if (blockRevalidationRef.current && !shouldValidateOnChange()) {
      blockRevalidationRef.current = false;
      return;
    }

    validation.change(value);
  });

  // Only individual characters need locale-specific validation. Navigation and shortcuts
  // shouldn't have to discover the formatter's symbols.
  function isAllowedCharacter(key: string, input: HTMLInputElement) {
    if (isNumeralChar(key)) {
      return true;
    }

    const details = getNumberLocaleDetails(locale, formatOptionsRef.current);
    if (!details[keySet].includes(key)) {
      return false;
    }

    const isSign = SIGN_RE.test(key);
    if (!isSign && ![details.decimal, details.currency, details.percentSign].includes(key)) {
      return true;
    }

    // A sign or formatting symbol can replace the existing one in the selection.
    const index = isSign ? inputValue.search(SIGN_RE) : inputValue.indexOf(key);
    if (index < 0) {
      return true;
    }

    const { selectionStart, selectionEnd } = input;
    return (
      selectionStart != null &&
      selectionEnd != null &&
      selectionStart <= index &&
      index < selectionEnd
    );
  }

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

      if (inputValue.trim() === '') {
        const clearDetails = createChangeEventDetails(REASONS.inputClear, event.nativeEvent);
        setValue(null, clearDetails);
        // Respect a canceled clear, mirroring the non-empty blur path below.
        if (clearDetails.isCanceled) {
          return;
        }
        if (validationMode === 'onBlur') {
          validation.commit(null);
        }
        // Don't report a commit when blurring an already-empty field that the user never
        // interacted with: nothing was cleared and no programmatic change is pending.
        if (hadManualInput || hadPendingProgrammaticChange || value !== null) {
          onValueCommitted(null, createGenericEventDetails(REASONS.inputClear, event.nativeEvent));
        }
        return;
      }

      const formatOptions = formatOptionsRef.current;

      // Without a manual edit, the visible text is purely formatted display, so keep the
      // authoritative numeric value rather than re-parsing it: rounded text discards precision,
      // and compact text (`1.2K`) can't be reversed (e.g. focus/blur with no edits, or blur after
      // a programmatic change).
      let committed = hadManualInput ? parseNumber(inputValue, locale, formatOptions) : value;
      if (hadManualInput && committed === null) {
        return;
      }

      // Explicit rounding options apply to the committed value, whether typed or external. Avoid
      // applying Intl's default precision unless the format opts into rounding.
      if (committed !== null && hasNumberFormatRoundingOptions(formatOptions)) {
        committed = removeFloatingPointErrors(committed, formatOptions);
      }

      const nextEventDetails = createGenericEventDetails(REASONS.inputBlur, event.nativeEvent);
      // A `NaN` value never equals itself, so don't treat it as changed on every blur
      const shouldUpdateValue = value !== committed && !Number.isNaN(committed);

      // Use the stored value after `setValue` clamps it.
      let committedValue = committed;
      if (shouldUpdateValue) {
        const changeDetails = createChangeEventDetails(REASONS.inputBlur, event.nativeEvent);
        blockRevalidationRef.current = true;
        const result = setValue(committed, changeDetails);
        if (changeDetails.isCanceled) {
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
      if (hadManualInput || shouldUpdateValue || hadPendingProgrammaticChange) {
        onValueCommitted(committedValue, nextEventDetails);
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

      if (parsedValue !== null) {
        setValue(parsedValue, createChangeEventDetails(REASONS.inputChange, event.nativeEvent));
      }
    },
    onKeyDown(event) {
      const { key, nativeEvent } = event;
      const isStepKey = key === 'ArrowUp' || key === 'ArrowDown';

      if (
        event.defaultPrevented ||
        readOnly ||
        disabled ||
        // Allow composition events (e.g., pinyin). isComposing does not work in Safari:
        // https://bugs.webkit.org/show_bug.cgi?id=165004
        event.which === 229 ||
        // Alt+ArrowUp/ArrowDown selects smallStep.
        (event.altKey && !isStepKey) ||
        event.ctrlKey ||
        event.metaKey
      ) {
        return;
      }

      // Leave named keys to the browser except stepping and jumps to a defined bound.
      let boundaryValue: number | undefined;
      if (key === 'Home') {
        boundaryValue = min;
      } else if (key === 'End') {
        boundaryValue = max;
      }

      if (key.length > 1 && !isStepKey && boundaryValue == null) {
        return;
      }

      if (key.length === 1 && isAllowedCharacter(key, event.currentTarget)) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      let result: ValueChangeResult;
      if (isStepKey) {
        result = incrementValue({
          direction: key === 'ArrowUp' ? 1 : -1,
          event: nativeEvent,
          reason: REASONS.keyboard,
        });
      } else if (boundaryValue != null) {
        // The jump replaces any unsaved text with the bound.
        allowInputSyncRef.current = true;
        result = setValue(boundaryValue, createChangeEventDetails(REASONS.keyboard, nativeEvent));
      } else {
        // Block invalid characters without changing the value.
        return;
      }

      if (result.changed) {
        const commitDetails = createGenericEventDetails(REASONS.keyboard, nativeEvent);
        onValueCommitted(result.value, commitDetails);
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
        allowInputSyncRef.current = false;
        draftValueRef.current = parsedValue;
        pendingCaretRef.current = selectionStart + pastedData.length;
        setValue(parsedValue, createChangeEventDetails(REASONS.inputPaste, event.nativeEvent));
        setInputValue(nextText);
      }
    },
  };

  return useRenderElement('input', componentProps, {
    ref: [forwardedRef, inputRef],
    state,
    props: [inputProps, elementProps, (props) => validation.getValidationProps(disabled, props)],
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
