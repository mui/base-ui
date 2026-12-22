'use client';
import * as React from 'react';
import type { TreeStore } from '../store/TreeStore';

/**
 * The store of the list that renders the rows from a function child. Compare it with the current
 * store: in a tree nested in a row, it can be the one of the outer tree.
 */
export const TreeRowsContext = React.createContext<TreeStore<any, any> | null>(null);
