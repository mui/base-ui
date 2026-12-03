'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';

export const ClosePartContext = React.createContext<(() => () => void) | undefined>(undefined);

export function useClosePartCount() {
  const [closePartCount, setClosePartCount] = React.useState(0);

  const register = useStableCallback(() => {
    setClosePartCount((count) => count + 1);
    return () => setClosePartCount((count) => count - 1);
  });

  return { register, hasClosePart: closePartCount > 0 };
}

export function useClosePartRegistration() {
  const register = React.useContext(ClosePartContext);

  useIsoLayoutEffect(() => register?.(), [register]);
}
