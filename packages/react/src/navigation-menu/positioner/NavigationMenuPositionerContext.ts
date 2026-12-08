'use client';
import * as React from 'react';
import type { useAnchorPositioning } from '../../internals/useAnchorPositioning';

export interface NavigationMenuPositionerContext extends ReturnType<typeof useAnchorPositioning> {
  /**
   * Connects the popup to the positioner's size transitions.
   */
  popupSizeRef: React.RefCallback<HTMLElement>;
}

export const NavigationMenuPositionerContext = React.createContext<
  NavigationMenuPositionerContext | undefined
>(undefined);

export function useNavigationMenuPositionerContext(
  optional: true,
): NavigationMenuPositionerContext | undefined;
export function useNavigationMenuPositionerContext(
  optional?: false,
): NavigationMenuPositionerContext;
export function useNavigationMenuPositionerContext(optional = false) {
  const context = React.useContext(NavigationMenuPositionerContext);
  if (!context && !optional) {
    throw new Error(
      'Base UI: NavigationMenuPositionerContext is missing. NavigationMenuPositioner parts must be placed within <NavigationMenu.Positioner>.',
    );
  }
  return context;
}
