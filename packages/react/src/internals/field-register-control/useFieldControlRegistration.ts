'use client';
import * as React from 'react';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { getCombinedFieldValidityData } from '../../field/utils/getCombinedFieldValidityData';
import type { FieldRegistration } from '../form-context/FormContext';
import type { FieldValidityData } from '../../field/root/FieldRoot';

export interface FieldControlRegistration {
  controlRef: React.RefObject<any>;
  name?: string | undefined;
  getValue?: (() => unknown) | undefined;
  /** Reads a logical selection that can change without rendering the registered control. */
  getValidationValue?: (() => unknown) | undefined;
  value: unknown;
}

export function useFieldControlRegistration(params: UseFieldControlRegistrationParameters) {
  const {
    change,
    commit,
    invalid,
    markedDirtyRef,
    name,
    setRegisteredFieldName,
    setDirty,
    field,
    setValidityData,
    validityData,
  } = params;

  const { fields, key: fieldKey } = field;
  const activeFieldControlSourceRef = React.useRef<symbol | null>(null);
  const registrationRef = React.useRef<FieldControlRegistration | null>(null);

  const getValueForForm = useStableCallback(() => {
    const registration = registrationRef.current;
    return registration?.getValue ? registration.getValue() : registration?.value;
  });

  function getRegistrationValue(registration: FieldControlRegistration) {
    if (registration.getValidationValue) {
      return registration.getValidationValue();
    }
    return registration.value === undefined ? getValueForForm() : registration.value;
  }

  const validate = useStableCallback(() => {
    const registration = registrationRef.current;
    markedDirtyRef.current = true;
    commit(registration ? getRegistrationValue(registration) : validityData.value);
  });

  const refreshRegistration = useStableCallback((registration: FieldControlRegistration) => {
    fields.set(fieldKey, {
      getValue: getValueForForm,
      name: name ?? registration.name,
      controlRef: registration.controlRef,
      validityData: getCombinedFieldValidityData(validityData, invalid),
      validate,
    });
  });

  // The first enabled control sets the field's baseline. A replacement control doesn't
  // observe a value change on mount, so clear stale dirty state when it restores that value.
  function registerInitialValue(registration: FieldControlRegistration) {
    const value = getRegistrationValue(registration);
    if (!('initialValue' in field)) {
      field.initialValue = value;
      setValidityData((prev) =>
        Object.is(prev.initialValue, value) ? prev : { ...prev, initialValue: value },
      );
    }

    const { initialValue } = field;
    if (
      Object.is(value, initialValue) ||
      (Array.isArray(value) && Array.isArray(initialValue) && areArraysEqual(value, initialValue))
    ) {
      setDirty(false);
    }
  }

  useIsoLayoutEffect(() => {
    const registration = registrationRef.current;
    if (registration) {
      setRegisteredFieldName(name ? undefined : registration.name);
    }
  }, [name, setRegisteredFieldName]);

  useIsoLayoutEffect(() => {
    const registration = registrationRef.current;
    if (registration) {
      refreshRegistration(registration);
    }
  }, [invalid, name, refreshRegistration, validityData]);

  useIsoLayoutEffect(() => {
    return () => {
      fields.delete(fieldKey);
    };
  }, [fields, fieldKey]);

  const register = useStableCallback(
    (source: symbol, registration: FieldControlRegistration | undefined) => {
      if (!registration) {
        if (activeFieldControlSourceRef.current === source) {
          activeFieldControlSourceRef.current = null;
          change(undefined, true);
          fields.delete(fieldKey);
          registrationRef.current = null;
          setRegisteredFieldName(undefined);
        }
        return;
      }

      const previousSource = activeFieldControlSourceRef.current;

      // Drop work owned by a replaced control, but not on first registration.
      if (previousSource && previousSource !== source) {
        change(undefined, true);
      }

      activeFieldControlSourceRef.current = source;
      registrationRef.current = registration;
      if (!name) {
        setRegisteredFieldName(registration.name);
      }

      if (previousSource !== source) {
        registerInitialValue(registration);
      }
      refreshRegistration(registration);
    },
  );

  return [validate, register] as const;
}

export interface UseFieldControlRegistrationParameters {
  change: (value: unknown, cancelPending?: boolean) => void;
  commit: (value: unknown) => void;
  invalid: boolean;
  markedDirtyRef: React.RefObject<boolean>;
  name: string | undefined;
  setDirty: (dirty: boolean) => void;
  setRegisteredFieldName: (name: string | undefined) => void;
  field: FieldRegistration;
  setValidityData: React.Dispatch<React.SetStateAction<FieldValidityData>>;
  validityData: FieldValidityData;
}
