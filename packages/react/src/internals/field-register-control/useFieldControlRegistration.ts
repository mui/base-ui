'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { NOOP } from '../noop';
import { getCombinedFieldValidityData } from '../../field/utils/getCombinedFieldValidityData';
import type { FieldRegistration } from '../form-context/FormContext';
import type { FieldValidityData } from '../../field/root/FieldRoot';

export interface FieldControlRegistration {
  controlRef: React.RefObject<any>;
  name?: string | undefined;
  getValue?: (() => unknown) | undefined;
  value: unknown;
}

export function useFieldControlRegistration(params: UseFieldControlRegistrationParameters) {
  const {
    change,
    commit,
    invalid,
    markedDirtyRef,
    resetPendingRef,
    name,
    setRegisteredFieldName,
    field: { fields, key: fieldKey },
    setValidityData,
    validityData,
  } = params;

  const activeFieldControlSourceRef = React.useRef<symbol | null>(null);
  const registrationRef = React.useRef<FieldControlRegistration | null>(null);
  const initialValueCapturedRef = React.useRef(false);

  const getValueForForm = useStableCallback(() => {
    const registration = registrationRef.current;
    return registration?.getValue ? registration.getValue() : registration?.value;
  });

  function getRegistrationValue(registration: FieldControlRegistration) {
    return registration.value === undefined ? getValueForForm() : registration.value;
  }

  const validate = useStableCallback(() => {
    if (resetPendingRef.current) {
      // Submitting right after `form.reset()` would otherwise validate and submit the values from
      // before it, and the reset would then clear the errors.
      ReactDOM.flushSync(NOOP);
    }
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

  // The baseline belongs to the field, not to a control instance: registration re-runs on every
  // value change, and a control that unmounts and remounts (or is swapped for another one) comes
  // back as a brand new registration. Capturing more than once would turn whichever value the
  // control happens to hold at that point into the initial value, so a modified field would read
  // pristine and its real initial value would read dirty. Consumers that want a fresh baseline
  // remount or key `<Field.Root>` itself.
  function captureInitialValue(registration: FieldControlRegistration) {
    if (initialValueCapturedRef.current) {
      return;
    }

    initialValueCapturedRef.current = true;
    const initialValue = getRegistrationValue(registration);

    setValidityData((prev) =>
      prev.initialValue === initialValue ? prev : { ...prev, initialValue },
    );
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

      captureInitialValue(registration);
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
  resetPendingRef: React.RefObject<boolean>;
  name: string | undefined;
  setRegisteredFieldName: (name: string | undefined) => void;
  field: FieldRegistration;
  setValidityData: React.Dispatch<React.SetStateAction<FieldValidityData>>;
  validityData: FieldValidityData;
}
