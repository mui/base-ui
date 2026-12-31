'use client';
import * as React from 'react';
import type { NumberFieldRoot, NumberFieldRootState } from './NumberFieldRoot';
import type {
  EventWithOptionalKeyState,
  IncrementValueParameters,
  ValueChangeResult,
} from '../utils/types';

export type InputMode = 'numeric' | 'decimal' | 'text';

export interface UnparseableText {
  text: string;
  /** The number the field held when the text was typed. */
  value: number | null;
}

export interface NumberFieldRootContext {
  minWithDefault: number;
  maxWithDefault: number;
  id: string | undefined;
  form: string | undefined;
  setValue: (
    value: number | null,
    details: NumberFieldRoot.ChangeEventDetails,
    commit?: boolean,
  ) => ValueChangeResult;
  getStepAmount: (event?: EventWithOptionalKeyState) => number;
  incrementValue: (params: IncrementValueParameters) => ValueChangeResult;
  inputRef: React.RefObject<HTMLInputElement | null>;
  focusInput: () => void;
  allowInputSyncRef: React.RefObject<boolean | null>;
  draftValueRef: React.RefObject<number | null>;
  formatOptionsRef: React.RefObject<Intl.NumberFormatOptions | undefined>;
  valueRef: React.RefObject<number | null>;
  lastFieldValueRef: React.RefObject<number | null | undefined>;
  hasPendingCommitRef: React.RefObject<boolean>;
  name: string | undefined;
  nameProp: string | undefined;
  inputMode: InputMode;
  allowNegative: boolean;
  min: number | undefined;
  max: number | undefined;
  setInputValue: React.Dispatch<React.SetStateAction<string>>;
  setUnparseable: React.Dispatch<React.SetStateAction<UnparseableText | null>>;
  /** The value the field submits: `null` while the text is unparseable. */
  formValue: number | null;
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
      'NumberFieldRootContext is missing. NumberField parts must be placed within <NumberField.Root>.',
    );
  }

  return context;
}
