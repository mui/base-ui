'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { useFieldRootContext } from '../../internals/field-root-context/FieldRootContext';
import { useSetFieldFocused } from '../../internals/field-root-context/useSetFieldFocused';
import { useRegisterFieldControl } from '../../internals/field-register-control/useRegisterFieldControl';
import { useFormContext } from '../../internals/form-context/FormContext';
import { useLabelableContext } from '../../internals/labelable-provider/LabelableContext';
import { useLabelableId } from '../../internals/labelable-provider/useLabelableId';
import type { UseRenderElementParameters } from '../../internals/useRenderElement';
import { useValueChanged } from '../../internals/useValueChanged';
import { useFormReset, useFormResetRef } from '../../internals/useFormReset';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { FieldControl, FieldControlState } from './FieldControl';
import { FieldControlOwnerContext } from './FieldControlOwnerContext';

/**
 * The behavior of `Field.Control`: its id, value, dirty, filled, focused and touched state, and
 * validation. Components whose value is a plain text input, such as `PasswordField.Input`, render
 * their own element with these props so they can add their own state.
 *
 * Rendered as another control's render element, it passes the owner's props through and calls
 * its own `onValueChange`, so the Field sees one control. The owner's `value` and
 * `onValueChange` drive the Field, so set them on the owner.
 */
export function useFieldControl(componentProps: FieldControl.Props): UseFieldControlReturnValue {
  const {
    render,
    className,
    id: idProp,
    name: nameProp,
    value,
    disabled: disabledProp = false,
    onValueChange,
    defaultValue,
    autoFocus = false,
    style,
    ...elementProps
  } = componentProps;

  const {
    state: fieldState,
    name: fieldName,
    disabled: fieldDisabled,
    setTouched,
    setDirty,
    validityData,
    setFilled,
    validationMode,
    validation,
  } = useFieldRootContext();
  const { elementRef: formElementRef, submitCountRef } = useFormContext();

  const ownerState = React.useContext(FieldControlOwnerContext);
  const owned = ownerState !== undefined;

  const disabled = fieldDisabled || disabledProp;
  const name = fieldName ?? nameProp;

  const state: FieldControlState = {
    ...fieldState,
    disabled,
  };

  const { labelId } = useLabelableContext();

  const id = useLabelableId({ id: idProp, enabled: !owned });

  const isControlled = value !== undefined;
  const initialValue = validityData.initialValue ?? '';
  // The DOM value is always a string, so dirty comparisons must serialize the controlled value.
  const serializedValue = value == null ? undefined : String(value);

  const subscribeFormReset = useFormReset((eventDetails, input) => {
    // The browser restores options and `checked` to their defaults, which React doesn't keep in
    // sync with controlled values.
    if ((elementProps as React.ComponentProps<'input'>).checked !== undefined) {
      input.defaultChecked = input.checked;
    }
    const previousValue = input.value;
    const options = (input as { options?: HTMLOptionsCollection | undefined }).options;
    for (const option of options ?? []) {
      if (isControlled) {
        option.defaultSelected = option.selected;
      } else {
        option.selected = option.defaultSelected;
      }
    }
    if (isControlled || /^(checkbox|radio)$/.test(input.type)) {
      return;
    }
    if (!options) {
      // Assigning the value also tells React about it. It would otherwise ignore the same text
      // being typed again. The browser sanitizes it, such as to a range's midpoint.
      input.value = input.defaultValue;
    }
    const nextValue = input.value;
    if (nextValue !== previousValue) {
      onValueChange?.(
        nextValue,
        // The browser restores the input anyway, so canceling can't keep its value.
        createChangeEventDetails(REASONS.formReset, eventDetails.event),
      );
    }
    setFilled(nextValue !== '');
  });
  const inputRef = React.useRef<HTMLInputElement>(null);
  const controlRef = useFormResetRef(!owned && subscribeFormReset, inputRef);

  const getValueFromInput = useStableCallback(() => validation.inputRef.current?.value);

  useRegisterFieldControl(
    validation.inputRef,
    serializedValue,
    getValueFromInput,
    !disabled && !owned,
    nameProp,
  );

  useIsoLayoutEffect(() => {
    if (owned) {
      return;
    }

    const currentValue = serializedValue ?? validation.inputRef.current?.value;
    if (currentValue !== undefined) {
      setFilled(currentValue !== '');
    }
  }, [owned, serializedValue, defaultValue, validation.inputRef, setFilled]);

  useValueChanged(serializedValue, () => {
    if (owned || serializedValue === undefined) {
      return;
    }

    setDirty(serializedValue !== initialValue);

    validation.change(serializedValue);
  });

  const setFocused = useSetFieldFocused(disabled, inputRef);
  const enterValidationTimeout = useTimeout();

  const baseProps = {
    id,
    disabled,
    name,
    autoFocus,
    ...(isControlled ? { value } : { defaultValue }),
  };

  if (owned) {
    return {
      state: ownerState,
      ref: controlRef,
      props: [
        {
          ...baseProps,
          onChange(event) {
            onValueChange?.(
              event.currentTarget.value,
              createChangeEventDetails(REASONS.none, event.nativeEvent),
            );
          },
        },
        elementProps,
      ],
    };
  }

  const props: UseFieldControlReturnValue['props'] = [
    {
      ...baseProps,
      ref: validation.inputRef,
      'aria-labelledby': labelId,
      onChange(event) {
        const inputValue = event.currentTarget.value;
        const details = createChangeEventDetails(REASONS.none, event.nativeEvent);
        onValueChange?.(inputValue, details);

        // Controlled values sync from the `value` prop instead, so that a value the consumer
        // rejects or rewrites never reaches the field state.
        if (isControlled) {
          return;
        }

        // `validation.change` reads `markedDirtyRef`, so update dirty before validating.
        setDirty(inputValue !== initialValue);
        setFilled(inputValue !== '');

        // Workaround for https://github.com/react/react/issues/9023
        if (!event.nativeEvent.defaultPrevented && !details.isCanceled) {
          validation.change(inputValue);
        }
      },
      onFocus() {
        setFocused(true);
      },
      onBlur(event) {
        setTouched(true);
        setFocused(false);

        if (validationMode === 'onBlur') {
          const inputValue = event.currentTarget.value;
          validation.commit(inputValue);

          if (isControlled) {
            // Controlled blur handlers can normalize the value before this microtask runs.
            // A rewrite back to the initial value is a programmatic reset: the field looks
            // pristine, so committing it would only surface `valueMissing` noise.
            queueMicrotask(() => {
              const nextValue = validation.inputRef.current?.value;
              if (
                nextValue !== undefined &&
                nextValue !== inputValue &&
                nextValue !== initialValue
              ) {
                validation.commit(nextValue);
              }
            });
          }
        }
      },
      onKeyDown(event) {
        const input = event.currentTarget;
        if (input.tagName === 'INPUT' && event.key === 'Enter') {
          setTouched(true);
          if (input.form && input.form === formElementRef.current && !event.defaultPrevented) {
            const submitCount = submitCountRef.current;

            // Implicit submission runs after keydown. Fall back unless Form handles it first.
            enterValidationTimeout.start(0, () => {
              if (submitCountRef.current === submitCount) {
                validation.commit(input.value);
              }
            });
          } else {
            validation.commit(input.value);
          }
        }
      },
    },
    elementProps,
    (externalProps) => validation.getValidationProps(disabled, externalProps),
  ];

  return { state, ref: controlRef, props };
}

export interface UseFieldControlReturnValue {
  /**
   * The control's state, to extend with the component's own state.
   */
  state: FieldControlState;
  /**
   * The ref to apply to the rendered element.
   */
  ref: React.RefCallback<HTMLInputElement>;
  /**
   * The props to merge onto the rendered element, in order, before any that must override them.
   */
  props: Extract<
    UseRenderElementParameters<FieldControlState, HTMLElement, 'input', undefined>['props'],
    readonly unknown[]
  >;
}
