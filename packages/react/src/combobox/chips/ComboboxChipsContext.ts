'use client';
import * as React from 'react';

/**
 * The rendered chip elements.
 */
export const ComboboxChipsContext = React.createContext<
  React.RefObject<Array<HTMLButtonElement | null>> | undefined
>(undefined);

export function useComboboxChipsContext() {
  return React.useContext(ComboboxChipsContext);
}
