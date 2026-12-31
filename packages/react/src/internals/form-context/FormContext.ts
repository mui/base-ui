'use client';
import * as React from 'react';
import type { FieldValidityData } from '../../field/root/FieldRoot';
import { NOOP } from '../noop';
import type { Form } from '../../form/Form';

export type Errors = Record<string, string | string[]>;

export type FormFields = Map<
  symbol,
  {
    name: string | undefined;
    /**
     * After this returns, the field registry entry reflects the latest synchronous
     * validity verdict. Async validators do not block submit.
     */
    validate: () => void;
    validityData: FieldValidityData;
    controlRef: React.RefObject<HTMLElement | null>;
    getValue: () => unknown;
  }
>;

export interface FieldRegistration {
  fields: FormFields;
  key: symbol;
}

export interface FormContext {
  errors: Errors;
  clearErrors: (name: string | undefined) => void;
  elementRef: React.RefObject<HTMLFormElement | null>;
  fields: FormFields | null;
  validationMode: Form.ValidationMode;
  /**
   * Zero or negative while there is no submission to revalidate for. A reset negates the count
   * instead of zeroing it, so that it still differs from before the submission.
   */
  submitCountRef: React.RefObject<number>;
}

export const FormContext = React.createContext<FormContext>({
  elementRef: { current: null },
  fields: null,
  errors: {},
  clearErrors: NOOP,
  validationMode: 'onSubmit',
  submitCountRef: {
    current: 0,
  },
});

export function useFormContext() {
  return React.useContext(FormContext);
}
