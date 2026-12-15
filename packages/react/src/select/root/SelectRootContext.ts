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

// The store syncs `disabled` in a layout effect, so the trigger would keep the previous value for
// one commit and stay disabled while effects in the same commit try to focus it.
// https://github.com/mui/base-ui/issues/6464
export const SelectDisabledContext = React.createContext(false);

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

export function useSelectDisabledContext() {
  return React.useContext(SelectDisabledContext);
}
