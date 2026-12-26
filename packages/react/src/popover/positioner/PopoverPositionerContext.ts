'use client';
import * as React from 'react';
import type { Side, Align } from '../../internals/useAnchorPositioning';

export interface PopoverPositionerContext {
  side: Side;
  align: Align;
  arrowRef: React.RefCallback<Element>;
  arrowUncentered: boolean;
  arrowStyles: React.CSSProperties;
}

export const PopoverPositionerContext = React.createContext<PopoverPositionerContext | undefined>(
  undefined,
);

export function usePopoverPositionerContext() {
  const context = React.useContext(PopoverPositionerContext);
  if (!context) {
    throw new Error(
      'PopoverPositionerContext is missing. PopoverPositioner parts must be placed within <Popover.Positioner>.',
    );
  }
  return context;
}
