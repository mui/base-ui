'use client';
import * as React from 'react';
import type { SelectStore } from '../store';

export const SelectRootContext = React.createContext<SelectStore | undefined>(undefined);
// When options and a controlled value change together, item reconciliation can run before
// the store syncs and clear the new selection using stale inputs. React context provides
// the current render's value and selection mode. https://github.com/mui/base-ui/issues/5875
export const SelectSelectionContext = React.createContext<{
  value: any;
  multiple: boolean;
} | null>(null);
// Root `disabled`, `readOnly`, and `required` are synced into the store in a layout effect.
// Provide the current render's values via context so `Select.Trigger` reflects updates in the
// same commit before `useLayoutEffect` / `useEffect` callbacks run.
// https://github.com/mui/base-ui/issues/6464
export const SelectTriggerPropsContext = React.createContext<{
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
} | null>(null);

export function useSelectRootContext() {
  const store = React.useContext(SelectRootContext);
  if (store === undefined) {
    throw new Error(
      'Base UI: SelectRootContext is missing. Select parts must be placed within <Select.Root>.',
    );
  }
  return store;
}

export function useSelectSelectionContext() {
  const selection = React.useContext(SelectSelectionContext);
  if (selection === null) {
    throw new Error(
      'Base UI: SelectRootContext is missing. Select parts must be placed within <Select.Root>.',
    );
  }
  return selection;
}

export function useSelectTriggerPropsContext() {
  const props = React.useContext(SelectTriggerPropsContext);
  if (props === null) {
    throw new Error(
      'Base UI: SelectRootContext is missing. Select parts must be placed within <Select.Root>.',
    );
  }
  return props;
}
