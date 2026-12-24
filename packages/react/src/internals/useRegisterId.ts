'use client';
import type * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';

type SetRegisteredId = React.Dispatch<React.SetStateAction<string | null | undefined>>;

/**
 * Publishes a part's rendered id to its owner while the part is mounted, and
 * clears it on unmount. Pass `undefined` to keep the owner's generated
 * default id, or `null` when the rendered element has no id.
 */
export function useRegisterId(
  registeredId: string | null | undefined,
  setRegisteredId: SetRegisteredId,
) {
  useIsoLayoutEffect(() => {
    setRegisteredId((currentId) => {
      if (registeredId !== undefined) {
        return registeredId;
      }
      return currentId === null ? undefined : currentId;
    });
    return () => {
      setRegisteredId((currentId) => (currentId === registeredId ? null : currentId));
    };
  }, [registeredId, setRegisteredId]);
}
