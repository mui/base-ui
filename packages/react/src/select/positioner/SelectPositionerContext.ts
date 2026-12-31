'use client';
import * as React from 'react';
import type { SelectCollection } from '../utils/getSelectCollection';
import type { Side, UseAnchorPositioningReturnValue } from '../../internals/useAnchorPositioning';

export interface SelectPositionerContext extends Omit<UseAnchorPositioningReturnValue, 'side'> {
  side: 'none' | Side;
  alignItemWithTriggerActive: boolean;
  /** Whether `alignItemWithTrigger` was set to `true`, rather than left at its default. */
  alignItemWithTriggerExplicit: boolean;
  /** The items that a `<Virtualizer>` in the list renders. */
  collection: SelectCollection;
  /** Whether a `<Virtualizer>` renders the list, whether or not it's enabled. */
  virtualized: boolean;
  setControlledAlignItemWithTrigger: React.Dispatch<React.SetStateAction<boolean>>;
}

export const SelectPositionerContext = React.createContext<SelectPositionerContext | undefined>(
  undefined,
);

export function useSelectPositionerContext() {
  const context = React.useContext(SelectPositionerContext);
  if (!context) {
    throw new Error(
      'SelectPositionerContext is missing. SelectPositioner parts must be placed within <Select.Positioner>.',
    );
  }
  return context;
}
