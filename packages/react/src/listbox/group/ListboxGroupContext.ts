'use client';
import * as React from 'react';

export interface ListboxGroupContext {
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
}

export const ListboxGroupContext = React.createContext<ListboxGroupContext | undefined>(undefined);

export function useListboxGroupContext(optional: boolean) {
  const context = React.useContext(ListboxGroupContext);
  if (context === undefined && !optional) {
    throw new Error(
      'Base UI: ListboxGroupContext is missing. ListboxGroup parts must be placed within <Listbox.Group>.',
    );
  }
  return context;
}
