'use client';
import * as React from 'react';
import type { NumberFieldRoot, NumberFieldRootState } from './NumberFieldRoot';
import type {
  EventWithOptionalKeyState,
  IncrementValueParameters,
  ValueChangeResult,
} from '../utils/types';

export type InputMode = 'numeric' | 'decimal' | 'text';

export interface NumberFieldRootContext {
  minWithDefault: number;
  maxWithDefault: number;
  id: string | undefined;
  form: string | undefined;
  setValue: (
    value: number | null,
    details: NumberFieldRoot.ChangeEventDetails,
  ) => ValueChangeResult;
  getStepAmount: (event?: EventWithOptionalKeyState) => number;
  incrementValue: (params: IncrementValueParameters) => ValueChangeResult;
  inputRef: React.RefObject<HTMLInputElement | null>;
  focusInput: () => void;
  formatOptionsRef: React.RefObject<Intl.NumberFormatOptions | undefined>;
  valueRef: React.RefObject<number | null>;
  /**
   * Reports text the user typed, pasted or cleared in the input.
   */
  onInputTextChange: (text: string, details: NumberFieldRoot.ChangeEventDetails) => void;
  /**
   * Reports that the input lost focus, which commits the text.
   */
  onInputBlur: (nativeEvent: FocusEvent) => void;
  name: string | undefined;
  nameProp: string | undefined;
  inputMode: InputMode;
  allowNegative: boolean;
  min: number | undefined;
  max: number | undefined;
  locale: Intl.LocalesArgument;
  setIsScrubbing: React.Dispatch<React.SetStateAction<boolean>>;
  state: NumberFieldRootState;
  onValueCommitted: (
    value: number | null,
    eventDetails: NumberFieldRoot.CommitEventDetails,
  ) => void;
}

export const NumberFieldRootContext = React.createContext<NumberFieldRootContext | undefined>(
  undefined,
);

export function useNumberFieldRootContext() {
  const context = React.useContext(NumberFieldRootContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: NumberFieldRootContext is missing. NumberField parts must be placed within <NumberField.Root>.',
    );
  }

  return context;
}
