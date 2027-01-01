'use client';
import * as React from 'react';

/**
 * The items of the closest `Combobox.Group` that received `items`.
 */
export const GroupCollectionContext = React.createContext<readonly any[] | null>(null);

// A single rendered candidate still needs its index in the full list.
export const TypeaheadIndexContext = React.createContext<number | undefined>(undefined);
