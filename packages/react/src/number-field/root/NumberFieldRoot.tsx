'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { useControlled } from '@base-ui/utils/useControlled';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { visuallyHiddenInput, visuallyHiddenInputPinned } from '@base-ui/utils/visuallyHidden';
import { ownerDocument } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import { formatNumber } from '@base-ui/utils/formatNumber';
import { activeElement } from '@base-ui/utils/shadowDom';
import type { InputMode } from './NumberFieldRootContext';
import { NumberFieldRootContext } from './NumberFieldRootContext';
import { useFieldRootContext } from '../../internals/field-root-context/FieldRootContext';
import { useFormContext } from '../../internals/form-context/FormContext';
import type { FieldRootState } from '../../field/root/FieldRoot';
import { useLabelableId } from '../../internals/labelable-provider/useLabelableId';
import type { BaseUIComponentProps } from '../../internals/types';
import { stateAttributesMapping } from '../utils/stateAttributesMapping';
import { useRenderElement } from '../../internals/useRenderElement';
import {
  hasNumberFormatRoundingOptions,
  removeFloatingPointErrors,
  toValidatedNumber,
} from '../utils/validate';
import { parseNumber } from '../utils/parse';
import type {
  EventWithOptionalKeyState,
  ChangeEventCustomProperties,
  IncrementValueParameters,
  ValueChangeResult,
} from '../utils/types';
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import type {
  BaseUIChangeEventDetails,
  BaseUIGenericEventDetails,
  ReasonToEvent,
} from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { handleHiddenInputInvalid } from '../../internals/handleHiddenInputInvalid';
import { useValueChanged } from '../../internals/useValueChanged';

/**
 * Groups all parts of the number field and manages its state.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Number Field](https://base-ui.com/react/components/number-field)
 */
export const NumberFieldRoot = React.forwardRef(function NumberFieldRoot(
  componentProps: NumberFieldRoot.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    id: idProp,
    min,
    max,
    smallStep = 0.1,
    step: stepProp = 1,
    largeStep = 10,
    required = false,
    disabled: disabledProp = false,
    readOnly = false,
    form,
    name: nameProp,
    defaultValue = null,
    value: valueProp,
    onValueChange: onValueChangeProp,
    onValueCommitted: onValueCommittedProp,
    allowWheelScrub = false,
    snapOnStep = false,
    allowOutOfRange = false,
    format,
    locale,
    render,
    className,
    inputRef: inputRefProp,
    style,
    ...elementProps
  } = componentProps;

  const {
    setDirty,
    validityData,
    disabled: fieldDisabled,
    setFilled,
    name: fieldName,
    state: fieldState,
    validation,
    validationMode,
    shouldValidateOnChange,
  } = useFieldRootContext();
  const { clearErrors } = useFormContext();

  const disabled = fieldDisabled || disabledProp;
  const name = fieldName ?? nameProp;
  const step = stepProp === 'any' ? 1 : stepProp;

  const [isScrubbing, setIsScrubbing] = React.useState(false);

  const minWithDefault = min ?? Number.MIN_SAFE_INTEGER;
  const maxWithDefault = max ?? Number.MAX_SAFE_INTEGER;

  const inputRef = React.useRef<HTMLInputElement>(null);
  const hiddenInputRef = useMergedRefs(inputRefProp, validation.inputRef);

  const id = useLabelableId({ id: idProp });

  const [value, setValueUnwrapped] = useControlled({
    controlled: valueProp,
    default: defaultValue,
    name: 'NumberField',
    state: 'value',
  });

  const valueRef = useValueAsRef(value);

  useIsoLayoutEffect(() => {
    setFilled(value !== null);
  }, [setFilled, value]);

  const formatOptionsRef = useValueAsRef(format);

  const hasPendingCommitRef = React.useRef(false);

  const onValueCommitted = useStableCallback(
    (nextValue: number | null, eventDetails: NumberFieldRoot.CommitEventDetails) => {
      hasPendingCommitRef.current = false;
      onValueCommittedProp?.(nextValue, eventDetails);
    },
  );

  // Text the user typed or pasted and hasn't committed yet. While it exists, the input shows it
  // instead of the formatted value. Root is its only writer: `onInputTextChange` sets it, applied
  // changes that don't come from the text replace it (`setValue`), and `onInputBlur` ends it.
  const [draftText, setDraftText] = React.useState<string | null>(null);

  // During SSR, the value is formatted on the server, whose locale may differ from the client's
  // locale. This causes a hydration mismatch, which the inputs suppress. This is preferable to
  // rendering an empty input field and then updating it with the formatted value, as the user
  // can still see the value prior to hydration, even if it's not formatted correctly.
  const inputValue = draftText ?? formatNumber(value, locale, format);
  const [inputMode, setInputMode] = React.useState<InputMode>('numeric');

  const allowNegative = minWithDefault < 0 || allowOutOfRange;

  const getStepAmount = useStableCallback((event?: EventWithOptionalKeyState) => {
    if (event?.altKey) {
      return smallStep;
    }
    if (event?.shiftKey) {
      return largeStep;
    }
    return step;
  });

  const setValue = useStableCallback(
    (
      unvalidatedValue: number | null,
      details: NumberFieldRoot.ChangeEventDetails,
      options: SetValueOptions = {},
    ): ValueChangeResult => {
      const { signedStep, steps, fromTypedText = false } = options;
      const eventWithOptionalKeyState = details.event as EventWithOptionalKeyState;

      // Direct text entry (typing, pasting, clearing, autofill) behaves natively; step-based
      // interactions (keyboard arrows, buttons, wheel, scrub) do not. All direct-entry reasons
      // (`input-change`, `input-clear`, `input-blur`, `input-paste`) share the `input-` prefix.
      const isInputReason = details.reason.startsWith('input-') || details.reason === REASONS.none;

      // Only allow out-of-range values for direct text entry. Step-based interactions still clamp.
      const shouldClampValue = !allowOutOfRange || !isInputReason;

      const validatedValue = toValidatedNumber(
        unvalidatedValue,
        signedStep,
        minWithDefault,
        maxWithDefault,
        snapOnStep ? (min ?? 0) : undefined,
        formatOptionsRef.current,
        eventWithOptionalKeyState?.altKey ?? false,
        shouldClampValue,
        steps,
      );

      // Notify about a change even when the numeric value is unchanged for input reasons: the
      // typed text may clamp/snap to the current value, or differ while validation normalizes
      // it back to the existing value. Typed text is passed explicitly because the draft in
      // render state doesn't include the keystroke being handled yet.
      const shouldFireChange =
        validatedValue !== value ||
        (isInputReason && (unvalidatedValue !== value || fromTypedText));

      if (shouldFireChange) {
        onValueChangeProp?.(validatedValue, details);

        if (details.isCanceled) {
          // Report a vetoed change as not applied, so callers don't commit a value never stored.
          return { value: valueRef.current, changed: false };
        }

        setValueUnwrapped(validatedValue);
        setDirty(validatedValue !== validityData.initialValue);
        hasPendingCommitRef.current = true;
      }

      // A change that didn't come from the text replaces the draft, so the input shows the
      // formatted stored value again.
      if (!fromTypedText) {
        setDraftText(null);
      }

      return { value: validatedValue, changed: shouldFireChange };
    },
  );

  const incrementValue = useStableCallback(
    ({ direction, event, reason, steps = 1 }: IncrementValueParameters): ValueChangeResult => {
      // Every step starts from the visible text when it holds unsaved edits, then the stepped
      // value replaces that text. Parsing the synced display instead would lose precision that
      // formatting rounded away, so synced text steps from the stored value.
      const draftValue =
        draftText === null ? null : parseNumber(draftText, locale, formatOptionsRef.current);
      const prevValue = draftValue ?? valueRef.current;
      const nativeEvent = event as ReasonToEvent<IncrementValueParameters['reason']> | undefined;

      if (typeof prevValue !== 'number') {
        // Seed an empty field with 0; `setValue` clamps it to the in-range value nearest 0
        // (e.g. `max` for a negative range). No `direction`: the seed isn't a step, so it must
        // not be directionally snapped.
        return setValue(0, createChangeEventDetails(reason, nativeEvent));
      }

      return setValue(
        prevValue,
        createChangeEventDetails(reason, nativeEvent, undefined, { direction }),
        { signedStep: getStepAmount(event as EventWithOptionalKeyState) * direction, steps },
      );
    },
  );

  const onInputTextChange = useStableCallback(
    (text: string, details: NumberFieldRoot.ChangeEventDetails) => {
      setDraftText(text);

      // Partial text such as `-` or `1,` stays visible without changing the value.
      const isCleared = details.reason === REASONS.inputClear;
      const parsedValue = isCleared ? null : parseNumber(text, locale, formatOptionsRef.current);
      if (parsedValue === null && !isCleared) {
        return;
      }

      setValue(parsedValue, details, { fromTypedText: true });
    },
  );

  const blockRevalidationRef = React.useRef(false);

  useValueChanged(value, () => {
    clearErrors(name);

    if (blockRevalidationRef.current && !shouldValidateOnChange()) {
      blockRevalidationRef.current = false;
      return;
    }

    validation.change(value);
  });

  function commitClearedText(nativeEvent: FocusEvent, shouldReportCommit: boolean) {
    const clearDetails = createChangeEventDetails(REASONS.inputClear, nativeEvent);
    setValue(null, clearDetails);
    // Respect a canceled clear, mirroring the non-empty blur path below.
    if (clearDetails.isCanceled) {
      return;
    }
    if (validationMode === 'onBlur') {
      void validation.commit(null);
    }
    if (shouldReportCommit) {
      const commitDetails = createGenericEventDetails(REASONS.inputClear, nativeEvent);
      onValueCommitted(null, commitDetails);
    }
  }

  function commitBlurredValue(
    committed: number,
    nativeEvent: FocusEvent,
    hadPendingCommit: boolean,
  ) {
    // A `NaN` value never equals itself, so don't treat it as changed on every blur
    const shouldUpdateValue = value !== committed && !Number.isNaN(committed);

    let committedValue: number | null = committed;
    if (shouldUpdateValue) {
      const changeDetails = createChangeEventDetails(REASONS.inputBlur, nativeEvent);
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
      void validation.commit(committedValue);
    }
    if (hadPendingCommit || shouldUpdateValue) {
      const commitDetails = createGenericEventDetails(REASONS.inputBlur, nativeEvent);
      onValueCommitted(committedValue, commitDetails);
    }
  }

  const onInputBlur = useStableCallback((nativeEvent: FocusEvent) => {
    const hadManualInput = draftText !== null;
    // Manual edits and applied programmatic changes are committed on blur even when the
    // value is unchanged.
    const hadPendingCommit = hadManualInput || hasPendingCommitRef.current;

    // Blur ends editing. Whether or not the text commits, the input then shows the stored value.
    setDraftText(null);

    if (inputValue.trim() === '') {
      // Don't report a commit when blurring an already-empty field that the user never
      // interacted with: nothing was cleared and no programmatic change is pending.
      commitClearedText(nativeEvent, hadPendingCommit || value !== null);
      return;
    }

    const formatOptions = formatOptionsRef.current;

    // Without a manual edit, the visible text is purely formatted display, so keep the
    // authoritative numeric value rather than re-parsing it: rounded text discards precision,
    // and compact text (`1.2K`) can't be reversed (e.g. focus/blur with no edits, or blur after
    // a programmatic change). Non-empty synced text always has a numeric value.
    const committed = hadManualInput ? parseNumber(inputValue, locale, formatOptions) : value;
    if (committed === null) {
      return;
    }

    // Explicit rounding options apply to the committed value, whether typed or external. Avoid
    // applying Intl's default precision unless the format opts into rounding.
    const roundedValue = hasNumberFormatRoundingOptions(formatOptions)
      ? removeFloatingPointErrors(committed, formatOptions)
      : committed;
    commitBlurredValue(roundedValue, nativeEvent, hadPendingCommit);
  });

  useIsoLayoutEffect(
    function setDynamicInputModeForIOS() {
      if (!platform.os.ios) {
        return;
      }

      // iOS numeric software keyboard doesn't have a minus key, so we need to use the default
      // keyboard to let the user input a negative number. It doesn't have a decimal key for
      // "numeric" input mode either, but "decimal" is better than the "text" input if possible
      // to use.
      setInputMode(minWithDefault >= 0 ? 'decimal' : 'text');
    },
    [minWithDefault],
  );

  // Programmatic focus leaves the caret at the start (Chrome/Firefox) or selects the whole value
  // (Safari). Store the caret at the end before focusing: every engine restores the stored
  // selection on `focus()`, and a selection the consumer sets in `onFocus` still wins. Keyboard
  // and pointer focus keep the browser's native selection behavior.
  const focusInput = useStableCallback(() => {
    const input = inputRef.current;
    if (!input) {
      return;
    }
    const length = input.value.length;
    input.setSelectionRange(length, length);
    input.focus();
  });

  // React attaches `onWheel` as a passive listener, so calling `preventDefault` there is ignored.
  // Attach a native (non-passive) `wheel` listener to the input instead to prevent page scrolling.
  React.useEffect(
    function registerElementWheelListener() {
      const element = inputRef.current;
      if (disabled || readOnly || !allowWheelScrub || !element) {
        return undefined;
      }

      function handleWheel(event: WheelEvent) {
        if (
          // Allow pinch-zooming.
          event.ctrlKey ||
          activeElement(ownerDocument(inputRef.current)) !== inputRef.current
        ) {
          return;
        }

        // Some browsers deliver shift + wheel on the horizontal axis, so there the horizontal
        // delta is the intended vertical one. Touchpads emit sub-pixel noise on the cross axis,
        // so compare the axes rather than requiring an exact zero.
        const isHorizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
        const delta = event.shiftKey && isHorizontal ? event.deltaX : event.deltaY;

        // Ignore horizontal gestures so the page can scroll instead of scrubbing. Shift is exempt:
        // its gesture is horizontal wherever the browser swaps the axis.
        if (delta === 0 || (!event.shiftKey && isHorizontal)) {
          return;
        }

        // Prevent the default behavior to avoid scrolling the page.
        event.preventDefault();

        // Each wheel turn is a discrete, final change, so commit it immediately like keyboard
        // steps (gated on an actual change so boundary no-ops don't commit).
        const result = incrementValue({
          direction: delta > 0 ? -1 : 1,
          event,
          reason: REASONS.wheel,
        });
        if (result.changed) {
          onValueCommitted(result.value, createGenericEventDetails(REASONS.wheel, event));
        }
      }

      return addEventListener(element, 'wheel', handleWheel);
    },
    [allowWheelScrub, incrementValue, disabled, readOnly, onValueCommitted],
  );

  const state: NumberFieldRootState = React.useMemo(
    () => ({
      ...fieldState,
      disabled,
      readOnly,
      required,
      value,
      inputValue,
      scrubbing: isScrubbing,
    }),
    [fieldState, disabled, readOnly, required, value, inputValue, isScrubbing],
  );

  const contextValue: NumberFieldRootContext = React.useMemo(
    () => ({
      inputRef,
      focusInput,
      minWithDefault,
      maxWithDefault,
      id,
      form,
      setValue,
      incrementValue,
      getStepAmount,
      formatOptionsRef,
      valueRef,
      onInputTextChange,
      onInputBlur,
      name,
      nameProp,
      inputMode,
      allowNegative,
      min,
      max,
      locale,
      setIsScrubbing,
      state,
      onValueCommitted,
    }),
    [
      focusInput,
      minWithDefault,
      maxWithDefault,
      id,
      form,
      setValue,
      incrementValue,
      getStepAmount,
      formatOptionsRef,
      valueRef,
      onInputTextChange,
      onInputBlur,
      name,
      nameProp,
      inputMode,
      allowNegative,
      min,
      max,
      locale,
      state,
      onValueCommitted,
    ],
  );

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    state,
    props: elementProps,
    stateAttributesMapping,
  });

  return (
    <NumberFieldRootContext.Provider value={contextValue}>
      {element}
      <input
        {...validation.getValidationProps(disabled, {
          onFocus: focusInput,
          onChange(event: React.ChangeEvent<HTMLInputElement>) {
            // Workaround for https://github.com/react/react/issues/9023
            if (event.nativeEvent.defaultPrevented || disabled || readOnly) {
              return;
            }

            // Handle browser autofill.
            const nextValue = event.currentTarget.valueAsNumber;
            const parsedValue = Number.isNaN(nextValue) ? null : nextValue;

            // `setValue` updates the dirty flag from the stored (clamped) value, so validate with
            // that same value rather than the raw autofilled one.
            const details = createChangeEventDetails(REASONS.none, event.nativeEvent);
            const result = setValue(parsedValue, details);
            clearErrors(name);
            validation.change(details.isCanceled ? parsedValue : result.value);
          },
        })}
        ref={hiddenInputRef}
        type="number"
        form={form}
        name={name}
        value={value ?? ''}
        min={min}
        max={max}
        // stepMismatch validation is broken unless an explicit `min` is added.
        // See https://github.com/react/react/issues/12334.
        step={stepProp}
        disabled={disabled}
        readOnly={readOnly}
        required={required}
        aria-hidden
        tabIndex={-1}
        style={name ? visuallyHiddenInput : visuallyHiddenInputPinned}
        onInvalid={handleHiddenInputInvalid}
        suppressHydrationWarning
      />
    </NumberFieldRootContext.Provider>
  );
});

interface SetValueOptions {
  /**
   * The signed step amount, for step-based changes.
   */
  signedStep?: number | undefined;
  /**
   * Number of multiples of `signedStep` to apply.
   */
  steps?: number | undefined;
  /**
   * Whether the value was parsed from text the user typed or pasted, which keeps that text as
   * the draft.
   */
  fromTypedText?: boolean | undefined;
}

export interface NumberFieldRootProps extends Omit<
  BaseUIComponentProps<'div', NumberFieldRootState>,
  'onChange'
> {
  /**
   * The id of the input element.
   */
  id?: string | undefined;
  /**
   * The minimum value of the input element.
   */
  min?: number | undefined;
  /**
   * The maximum value of the input element.
   */
  max?: number | undefined;
  /**
   * When true, direct text entry may be outside the `min`/`max` range without clamping,
   * so native range underflow/overflow validation can occur.
   * Step-based interactions (keyboard arrows, buttons, wheel, scrub) still clamp.
   * @default false
   */
  allowOutOfRange?: boolean | undefined;
  /**
   * The small step value of the input element when incrementing while the alt key is held.
   * Snaps to multiples of this value when `snapOnStep` is enabled.
   * @default 0.1
   */
  smallStep?: number | undefined;
  /**
   * Amount to increment and decrement with the buttons and arrow keys, or to scrub with pointer movement in the scrub area.
   * To always enable step validation on form submission, specify the `min` prop explicitly in conjunction with this prop.
   * Specify `step="any"` to always disable step validation; interactive stepping then uses a base amount of `1`, while the alt and shift keys still step by `smallStep` and `largeStep`.
   * @default 1
   */
  step?: number | 'any' | undefined;
  /**
   * The large step value of the input element when incrementing while the shift key is held.
   * Snaps to multiples of this value when `snapOnStep` is enabled.
   * @default 10
   */
  largeStep?: number | undefined;
  /**
   * Whether the user must enter a value before submitting a form.
   * @default false
   */
  required?: boolean | undefined;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Whether the user should be unable to change the field value.
   * @default false
   */
  readOnly?: boolean | undefined;
  /**
   * Identifies the field when a form is submitted.
   */
  name?: string | undefined;
  /**
   * Identifies the form that owns the hidden input.
   * Useful when the number field is rendered outside the form.
   */
  form?: string | undefined;
  /**
   * The raw numeric value of the field.
   */
  value?: number | null | undefined;
  /**
   * The uncontrolled value of the field when it's initially rendered.
   *
   * To render a controlled number field, use the `value` prop instead.
   */
  defaultValue?: number | undefined;
  /**
   * Whether to allow the user to scrub the input value with the mouse wheel while focused and
   * hovering over the input.
   * @default false
   */
  allowWheelScrub?: boolean | undefined;
  /**
   * Whether the value should snap to the nearest step when incrementing or decrementing.
   * @default false
   */
  snapOnStep?: boolean | undefined;
  /**
   * Options to format the input value.
   */
  format?: Intl.NumberFormatOptions | undefined;
  /**
   * Callback fired when the number value changes.
   *
   * The `eventDetails.reason` indicates what triggered the change:
   * - `'input-change'` for parseable typing or programmatic text updates
   * - `'input-clear'` when the field becomes empty
   * - `'input-blur'` when formatting (and clamping, if enabled) occurs on blur
   * - `'input-paste'` for paste interactions
   * - `'keyboard'` for arrow-key/Home/End stepping (typing digits uses `'input-change'`/`'input-clear'`)
   * - `'increment-press'` / `'decrement-press'` for button presses on the increment and decrement controls
   * - `'wheel'` for wheel-based scrubbing
   * - `'scrub'` for scrub area drags
   */
  onValueChange?:
    ((value: number | null, eventDetails: NumberFieldRoot.ChangeEventDetails) => void) | undefined;
  /**
   * Callback function that is fired when the value is committed.
   * It runs later than `onValueChange`, when:
   * - The input is blurred after typing a value.
   * - The pointer is released after scrubbing or pressing the increment/decrement buttons.
   *
   * It runs simultaneously with `onValueChange` when interacting with the keyboard or the
   * mouse wheel.
   *
   * **Warning**: This is a generic event not a change event.
   */
  onValueCommitted?:
    ((value: number | null, eventDetails: NumberFieldRoot.CommitEventDetails) => void) | undefined;
  /**
   * The locale of the input element.
   * Defaults to the user's runtime locale.
   */
  locale?: Intl.LocalesArgument | undefined;
  /**
   * A ref to access the hidden input element.
   */
  inputRef?: React.Ref<HTMLInputElement> | undefined;
}

export interface NumberFieldRootState extends FieldRootState {
  /**
   * The raw numeric value of the field.
   */
  value: number | null;
  /**
   * The formatted string value presented in the input element.
   */
  inputValue: string;
  /**
   * Whether the user must enter a value before submitting a form.
   */
  required: boolean;
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the user should be unable to change the field value.
   */
  readOnly: boolean;
  /**
   * Whether the user is currently scrubbing the field.
   */
  scrubbing: boolean;
}

export type NumberFieldRootChangeEventReason =
  | typeof REASONS.inputChange
  | typeof REASONS.inputClear
  | typeof REASONS.inputBlur
  | typeof REASONS.inputPaste
  | typeof REASONS.keyboard
  | typeof REASONS.incrementPress
  | typeof REASONS.decrementPress
  | typeof REASONS.wheel
  | typeof REASONS.scrub
  | typeof REASONS.none;
export type NumberFieldRootChangeEventDetails = BaseUIChangeEventDetails<
  NumberFieldRootChangeEventReason,
  ChangeEventCustomProperties
>;

// `none` is kept for consistency with other components even though the number field never
// commits with it.
export type NumberFieldRootCommitEventReason =
  | typeof REASONS.inputBlur
  | typeof REASONS.inputClear
  | typeof REASONS.keyboard
  | typeof REASONS.incrementPress
  | typeof REASONS.decrementPress
  | typeof REASONS.wheel
  | typeof REASONS.scrub
  | typeof REASONS.none;
export type NumberFieldRootCommitEventDetails =
  BaseUIGenericEventDetails<NumberFieldRoot.CommitEventReason>;

export namespace NumberFieldRoot {
  export type State = NumberFieldRootState;
  export type Props = NumberFieldRootProps;
  export type ChangeEventReason = NumberFieldRootChangeEventReason;
  export type ChangeEventDetails = NumberFieldRootChangeEventDetails;
  export type CommitEventReason = NumberFieldRootCommitEventReason;
  export type CommitEventDetails = NumberFieldRootCommitEventDetails;
}
