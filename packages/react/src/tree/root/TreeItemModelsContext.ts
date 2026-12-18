'use client';
import * as React from 'react';
import type { TreeItemKeyed } from '../store/types';

/**
 * The models of the controlled `items` the root renders, by item key, or `null` when the
 * items are uncontrolled. The store only gets them in a layout effect, after the rows
 * render, so the rows read them here to render the new models in the same commit.
 */
export const TreeItemModelsContext = React.createContext<TreeItemKeyed<any> | null>(null);
