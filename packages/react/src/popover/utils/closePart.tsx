'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';

export const ClosePartContext = React.createContext<(() => () => void) | undefined>(undefined);

export function useClosePartRegistration() {
  const register = React.useContext(ClosePartContext);

  useIsoLayoutEffect(() => register?.(), [register]);
}
