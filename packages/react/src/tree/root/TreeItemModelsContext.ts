'use client';
import * as React from 'react';
import type { TreeItemKeyed } from '../store/types';

/**
 * The models of controlled `items`, which reach the store after the rows render.
 * `null` for uncontrolled items.
 */
export const TreeItemModelsContext = React.createContext<TreeItemKeyed<any> | null>(null);
