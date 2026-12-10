'use client';
import * as React from 'react';

/**
 * Registers the id of the group's label.
 */
export const ComboboxGroupContext = React.createContext<
  | {
      setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
      mountedRef: React.RefObject<boolean>;
    }
  | undefined
>(undefined);

export function useComboboxGroupContext() {
  const context = React.useContext(ComboboxGroupContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: ComboboxGroupContext is missing. ComboboxGroup parts must be placed within <Combobox.Group>.',
    );
  }
  return context;
}
