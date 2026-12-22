'use client';
import * as React from 'react';
import type { TreeCheckboxState } from './TreeCheckbox';

export const TreeCheckboxContext = React.createContext<TreeCheckboxState | undefined>(undefined);

export function useTreeCheckboxContext(): TreeCheckboxState {
  const context = React.useContext(TreeCheckboxContext);
  if (context === undefined) {
    throw new Error(
      'Base UI: TreeCheckboxContext is missing. ' +
        '<Tree.CheckboxIndicator> reads the checked state of <Tree.Checkbox> and cannot ' +
        'render outside it. Place it within <Tree.Checkbox>.',
    );
  }
  return context;
}
