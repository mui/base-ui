'use client';
import * as React from 'react';

/**
 * Whether the item is selected.
 */
export const ComboboxItemContext = React.createContext<boolean | undefined>(undefined);

export function useComboboxItemContext() {
  const context = React.useContext(ComboboxItemContext);
  if (context === undefined) {
    throw new Error(
      'ComboboxItemContext is missing. ComboboxItem parts must be placed within <Combobox.Item>.',
    );
  }
  return context;
}
