'use client';
import * as React from 'react';
import type { ComboboxStore } from '../store';

export interface ComboboxDerivedItemsContext {
  hasItems: boolean;
  isGrouped: boolean;
  filteredItems: any[];
  /**
   * `filteredItems` flattened across groups, before projection to selection values. This is what
   * the list renders, so the built-in virtualizer windows this rather than the values below.
   */
  flatFilteredItems: any[];
  /**
   * `filteredItems` flattened across groups and projected to selection values. Identical to
   * `flatFilteredItems` unless `items` is a `createItems()` collection with `itemToValue`.
   */
  flatFilteredValues: any[];
}

export const ComboboxRootContext = React.createContext<ComboboxStore | undefined>(undefined);
export const ComboboxDerivedItemsContext = React.createContext<
  ComboboxDerivedItemsContext | undefined
>(undefined);
export const ComboboxHasItemsContext = React.createContext<boolean>(false);
// `inputValue` can't be placed in the store.
// https://github.com/mui/base-ui/issues/2703
export const ComboboxInputValueContext =
  React.createContext<React.ComponentProps<'input'>['value']>('');

// The store syncs `disabled` in a layout effect, so the input and trigger would keep the previous
// value for one commit and stay disabled while effects in the same commit try to focus them.
// https://github.com/mui/base-ui/issues/6464
export const ComboboxDisabledContext = React.createContext<boolean>(false);

export function useComboboxRootContext() {
  const context = React.useContext(ComboboxRootContext) as ComboboxStore | undefined;
  if (!context) {
    throw new Error(
      'ComboboxRootContext is missing. Combobox parts must be placed within <Combobox.Root>.',
    );
  }
  return context;
}

export function useComboboxDerivedItemsContext() {
  const context = React.useContext(ComboboxDerivedItemsContext);
  if (!context) {
    throw new Error(
      'ComboboxItemsContext is missing. Combobox parts must be placed within <Combobox.Root>.',
    );
  }
  return context;
}

export function useComboboxInputValueContext() {
  return React.useContext(ComboboxInputValueContext);
}

export function useComboboxHasItemsContext() {
  return React.useContext(ComboboxHasItemsContext);
}

export function useComboboxDisabledContext() {
  return React.useContext(ComboboxDisabledContext);
}
