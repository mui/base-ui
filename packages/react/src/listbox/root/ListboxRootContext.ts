'use client';
import * as React from 'react';
import type { ListboxStore } from '../store';

export const ListboxRootContext = React.createContext<ListboxStore | undefined>(undefined);

/**
 * The selected values. The store only gets them in a layout effect, so items that read them there
 * would render twice, and the second render would block even when the selection changed in a
 * transition.
 */
export const ListboxSelectionContext = React.createContext<ReadonlySet<any>>(new Set());

export function useListboxRootContext() {
  const store = React.useContext(ListboxRootContext);
  if (store === undefined) {
    throw new Error(
      'Base UI: ListboxRootContext is missing. Listbox parts must be placed within <Listbox.Root>.',
    );
  }
  return store;
}
