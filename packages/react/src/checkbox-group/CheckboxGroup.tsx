'use client';
import * as React from 'react';
import { useControlled } from '@base-ui/utils/useControlled';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { EMPTY_ARRAY, NOOP } from '@base-ui/utils/empty';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { useRenderElement } from '../internals/useRenderElement';
import { CheckboxGroupContext, useCheckboxGroupContext } from './CheckboxGroupContext';
import type { FieldRootState } from '../field/root/FieldRoot';
import { isEligibleInput } from '../field/root/useFieldValidation';
import { useFieldRootContext } from '../internals/field-root-context/FieldRootContext';
import { useRegisterFieldControl } from '../internals/field-register-control/useRegisterFieldControl';
import { useLabelableContext } from '../internals/labelable-provider/LabelableContext';
import { useLabelableId } from '../internals/labelable-provider/useLabelableId';
import type { BaseUIComponentProps } from '../internals/types';
import { fieldValidityMapping } from '../internals/field-constants/constants';
import { useCheckboxGroupParent } from './useCheckboxGroupParent';
import type { BaseUIChangeEventDetails } from '../internals/createBaseUIEventDetails';
import type { REASONS } from '../internals/reasons';
import { useFormContext } from '../internals/form-context/FormContext';

/**
 * Provides a shared state to a series of checkboxes.
 *
 * Documentation: [Base UI Checkbox Group](https://base-ui.com/react/components/checkbox-group)
 */
export const CheckboxGroup = React.forwardRef(function CheckboxGroup(
  componentProps: CheckboxGroup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    allValues,
    defaultValue: defaultValueProp,
    disabled: disabledProp = false,
    id: idProp,
    onValueChange,
    value: externalValue,
    ...elementProps
  } = componentProps;

  const {
    disabled: fieldDisabled,
    name: fieldName,
    state: fieldState,
    validation,
    setFilled,
    setDirty,
    validityData,
  } = useFieldRootContext();
  const { labelId, registerControlId, getDescriptionProps } = useLabelableContext();
  const { clearErrors, elementRef } = useFormContext();

  const disabled = fieldDisabled || disabledProp;
  const defaultValue = defaultValueProp ?? EMPTY_ARRAY;

  const [value, setValueUnwrapped] = useControlled({
    controlled: externalValue,
    default: defaultValue,
    name: 'CheckboxGroup',
    state: 'value',
  });

  const setValue = useStableCallback(
    (v: string[], eventDetails: CheckboxGroup.ChangeEventDetails) => {
      onValueChange?.(v, eventDetails);

      if (eventDetails.isCanceled) {
        return;
      }

      setValueUnwrapped(v);
    },
  );

  const parent = useCheckboxGroupParent({
    allValues,
    value,
    onValueChange: setValue,
  });

  // The group is the field's control and takes its name from `aria-labelledby`, so `Field.Label`
  // must not point `htmlFor` at one arbitrary checkbox inside the group.
  useLabelableId({ id: null });

  const getInputControl = validation.getInputControl;

  const controlRef = React.useMemo<React.RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return getInputControl();
      },
    }),
    [getInputControl],
  );

  // Register once per field. A child mounting or unmounting must not replace the
  // field control and cancel pending validation.
  const parentGroup = useCheckboxGroupContext();
  const outerGroup =
    parentGroup?.validation === validation && !parentGroup.disabled ? parentGroup : undefined;
  const ownsField = !outerGroup && !disabled;
  const committedValue = React.useRef<string[] | null>(null);
  // An independent group can supply the selection until it unmounts or the outer group updates.
  const nestedSelection = React.useRef<typeof committedValue | null>(null);
  const getFieldValue = useStableCallback(() => nestedSelection.current?.current ?? value);

  const getFormValue = useStableCallback(() => {
    const formElement = elementRef.current;
    if (!formElement) {
      return getFieldValue();
    }

    const successfulValues = new Set<string>();
    for (const [input, registration] of validation.registeredInputs) {
      if (
        registration.value !== undefined &&
        input.checked &&
        isEligibleInput(input, formElement)
      ) {
        successfulValues.add(registration.value);
      }
    }

    return getFieldValue().filter((inputValue) => successfulValues.has(inputValue));
  });

  useRegisterFieldControl(controlRef, value, getFormValue, ownsField, fieldName, getFieldValue);

  const updateSelection = useStableCallback((group: typeof committedValue, changed: boolean) => {
    if (!group.current) {
      if (nestedSelection.current === group) {
        nestedSelection.current = null;
        validation.change(undefined, true);
      }
      return;
    }
    // Child layout effects run first. When the outer group also updates, validate
    // its selection once, including when it recreates an equivalent array.
    const previous = committedValue.current;
    if (previous !== value && (!changed || !previous || !areArraysEqual(previous, value))) {
      return;
    }

    // Mounting a preselected child can replace the selection without a change event.
    // Only invalidate pending work if it would validate a different value.
    if (!changed && group !== committedValue) {
      if (!group.current.length || areArraysEqual(group.current, getFieldValue())) {
        return;
      }
      validation.change(undefined, true);
    }

    nestedSelection.current =
      previous === value && group !== committedValue && group.current.length ? group : null;
    if (changed) {
      clearErrors(fieldName);
      const initialValue = Array.isArray(validityData.initialValue)
        ? validityData.initialValue
        : EMPTY_ARRAY;
      const next = getFieldValue();
      setDirty(!areArraysEqual(next, initialValue));
      validation.change(next);
    }
  });

  const updateField = disabled && outerGroup ? NOOP : (outerGroup?.updateField ?? updateSelection);
  const readField = outerGroup?.readField ?? getFieldValue;

  // Suspense disconnects layout effects without losing the component's state.
  // Keep the last reported selection across that cleanup and temporary disabling.
  const lastReportedValue = React.useRef(value);
  useIsoLayoutEffect(() => {
    setFilled(value.length > 0);
    if (updateField === NOOP) {
      return;
    }
    const mounting = committedValue.current === null;
    const changed = !areArraysEqual(lastReportedValue.current, value);
    lastReportedValue.current = value;
    committedValue.current = value;
    if (mounting || changed) {
      updateField(committedValue, changed);
    }
  }, [value, updateField, setFilled]);

  useIsoLayoutEffect(
    () => () => {
      committedValue.current = null;
      updateField(committedValue, false);
    },
    [updateField],
  );

  const state: CheckboxGroupState = {
    ...fieldState,
    disabled,
  };

  const contextValue: CheckboxGroupContext = React.useMemo(
    () => ({
      allValues,
      value,
      updateField,
      readField,
      parent,
      disabled,
      validation,
      registerControlId,
    }),
    [allValues, value, updateField, readField, parent, disabled, validation, registerControlId],
  );

  const element = useRenderElement('div', elementProps, {
    state,
    ref: forwardedRef,
    props: [
      {
        id: idProp,
        role: 'group',
        'aria-labelledby': labelId,
      },
      elementProps,
      getDescriptionProps,
    ],
    stateAttributesMapping: fieldValidityMapping,
  });

  return (
    <CheckboxGroupContext.Provider value={contextValue}>{element}</CheckboxGroupContext.Provider>
  );
});

export interface CheckboxGroupState extends FieldRootState {
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
}

export interface CheckboxGroupProps extends BaseUIComponentProps<'div', CheckboxGroupState> {
  /**
   * Values of the checked child checkboxes.
   *
   * To render an uncontrolled checkbox group, use the `defaultValue` prop instead.
   */
  value?: string[] | undefined;
  /**
   * Values of the initially checked child checkboxes.
   *
   * To render a controlled checkbox group, use the `value` prop instead.
   */
  defaultValue?: string[] | undefined;
  /**
   * Event handler called when a checkbox in the group is ticked or unticked.
   * Provides the new value as an argument.
   */
  onValueChange?:
    ((value: string[], eventDetails: CheckboxGroupChangeEventDetails) => void) | undefined;
  /**
   * Values of all child checkboxes in the group. Use this when creating a parent checkbox.
   */
  allValues?: string[] | undefined;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
}

export type CheckboxGroupChangeEventReason = typeof REASONS.none;
export type CheckboxGroupChangeEventDetails =
  BaseUIChangeEventDetails<CheckboxGroup.ChangeEventReason>;

export namespace CheckboxGroup {
  export type State = CheckboxGroupState;
  export type Props = CheckboxGroupProps;
  export type ChangeEventReason = CheckboxGroupChangeEventReason;
  export type ChangeEventDetails = CheckboxGroupChangeEventDetails;
}
