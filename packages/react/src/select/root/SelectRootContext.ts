'use client';
import * as React from 'react';
import type { SelectStore } from '../store';

export const SelectRootContext = React.createContext<SelectStore | undefined>(undefined);

// The store syncs `disabled` in a layout effect, so the trigger would keep the previous value for
// one commit and stay disabled while effects in the same commit try to focus it.
// https://github.com/mui/base-ui/issues/6464
export const SelectDisabledContext = React.createContext(false);

export function useSelectRootContext() {
  const store = React.useContext(SelectRootContext);
  if (store === undefined) {
    throw new Error(
      'SelectRootContext is missing. Select parts must be placed within <Select.Root>.',
    );
  }
  return store;
}

export function useSelectDisabledContext() {
  return React.useContext(SelectDisabledContext);
}
