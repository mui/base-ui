'use client';
import * as React from 'react';
import type { ListboxItems } from '../items/createItems';

/**
 * The root's `items`, separate from the store so that parts render with the collection of the
 * same render that changed their own props.
 */
export const ListboxItemsContext = React.createContext<ListboxItems | undefined>(undefined);
