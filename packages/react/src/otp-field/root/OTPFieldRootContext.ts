'use client';
import * as React from 'react';
import type { OTPFieldRoot, OTPFieldRootState } from './OTPFieldRoot';

export interface OTPFieldRootContext {
  activeIndex: number;
  autoComplete: string | undefined;
  form: string | undefined;
  focusInput: (index: number) => void;
  handleInputBlur: (event: React.FocusEvent<HTMLInputElement>) => void;
  handleInputFocus: (index: number, event: React.FocusEvent<HTMLInputElement>) => void;
  id: string | undefined;
  inputMode: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  inputAriaLabelledBy: string | undefined;
  invalid: boolean | undefined;
  mask: boolean;
  pattern: string | undefined;
  normalizeInput: (value: string, reason: OTPFieldRoot.InvalidEventReason, event: Event) => string;
  normalizeValue: ((value: string) => string) | undefined;
  setFocused: React.Dispatch<React.SetStateAction<boolean>>;
  setValue: (
    value: string,
    reason: OTPFieldRoot.ChangeEventReason,
    event: Event,
    focusIndex?: number,
  ) => string | null;
  state: OTPFieldRootState;
  validationType: OTPFieldRoot.ValidationType;
}

export const OTPFieldRootContext = React.createContext<OTPFieldRootContext | undefined>(undefined);

export function useOTPFieldRootContext() {
  const context = React.useContext(OTPFieldRootContext);

  if (context === undefined) {
    throw new Error(
      'Base UI: OTPFieldRootContext is missing. OTPField parts must be placed within <OTPField.Root>.',
    );
  }

  return context;
}
