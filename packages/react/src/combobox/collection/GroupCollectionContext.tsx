'use client';
import * as React from 'react';

/**
 * The items of the closest `Combobox.Group` that received `items`.
 */
export const GroupCollectionContext = React.createContext<readonly any[] | null>(null);
