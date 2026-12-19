'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { resolveRenderedId } from '../../internals/resolveRenderedId';

export function useFallbackId() {
  const defaultId = useBaseUiId();
  // `undefined` uses the initial generated fallback; `null` means the element unmounted.
  const [registeredId, setRegisteredId] = React.useState<string | null | undefined>();
  const id = registeredId === null ? undefined : (registeredId ?? defaultId);
  return [defaultId, id, setRegisteredId] as const;
}

export function useRegisterFallbackId(
  props: { id?: string | undefined; render?: unknown },
  defaultId: string | undefined,
  setRegisteredId: React.Dispatch<React.SetStateAction<string | null | undefined>>,
) {
  const id =
    resolveRenderedId({ id: props.id || undefined, render: props.render }, defaultId) || undefined;
  // `null` tells consumers that the rendered element has no id.
  const registeredId = id === defaultId ? undefined : (id ?? null);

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

  return id;
}
