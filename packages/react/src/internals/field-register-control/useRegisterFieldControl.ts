'use client';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useFieldRootContext } from '../field-root-context/FieldRootContext';
import type { FieldControlRegistration } from './useFieldControlRegistration';

export function useRegisterFieldControl(
  controlRef: FieldControlRegistration['controlRef'],
  value: FieldControlRegistration['value'],
  getFormValueOverride?: FieldControlRegistration['getValue'],
  enabled = true,
  name?: FieldControlRegistration['name'],
) {
  const { registerFieldControl } = useFieldRootContext();
  const sourceRef = useRefWithInit(() => Symbol());

  // Update the entry in place so a value change doesn't move the field to the end of the map.
  useIsoLayoutEffect(() => {
    const source = sourceRef.current;

    if (!enabled) {
      registerFieldControl(source, undefined);
      return;
    }

    const registration: FieldControlRegistration = {
      controlRef,
      getValue: getFormValueOverride,
      name,
      value,
    };

    registerFieldControl(source, registration);
  }, [controlRef, enabled, getFormValueOverride, name, registerFieldControl, sourceRef, value]);

  useIsoLayoutEffect(() => {
    const source = sourceRef.current;
    return () => {
      registerFieldControl(source, undefined);
    };
  }, [registerFieldControl, sourceRef]);
}
