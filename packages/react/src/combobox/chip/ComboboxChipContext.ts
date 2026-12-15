'use client';
import * as React from 'react';

/**
 * The index of the chip.
 */
export const ComboboxChipContext = React.createContext<number | undefined>(undefined);

export function useComboboxChipContext() {
  const context = React.useContext(ComboboxChipContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: ComboboxChipContext is missing. ComboboxChip parts must be placed within <Combobox.Chip>.',
    );
  }
  return context;
}
