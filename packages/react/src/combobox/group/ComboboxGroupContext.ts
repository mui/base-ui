'use client';
import * as React from 'react';

type SetLabelId = React.Dispatch<React.SetStateAction<string | undefined>>;

/**
 * Registers the id of the group's label.
 */
export const ComboboxGroupContext = React.createContext<SetLabelId | undefined>(undefined);

export function useComboboxGroupContext(optional?: false): SetLabelId;
export function useComboboxGroupContext(optional: true): SetLabelId | undefined;
export function useComboboxGroupContext(optional: boolean): SetLabelId | undefined;
export function useComboboxGroupContext(optional?: boolean) {
  const context = React.useContext(ComboboxGroupContext);
  if (context === undefined && !optional) {
    throw new Error(
      'ComboboxGroupContext is missing. ComboboxGroup parts must be placed within <Combobox.Group>.',
    );
  }
  return context;
}
