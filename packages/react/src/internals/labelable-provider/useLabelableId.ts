'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useBaseUiId } from '../useBaseUiId';
import { useLabelableContext } from './LabelableContext';

export function useLabelableId(params: UseLabelableIdParameters = {}) {
  const { id, enabled = true } = params;

  const { controlId, registerControlId, resetControlId } = useLabelableContext();

  // Deliberately not seeded with `id`: on React 17 the seed would stick around after the
  // `id` prop is removed, leaving the control on a stale id forever.
  const defaultId = useBaseUiId();

  const controlSourceRef = useRefWithInit(() => Symbol());
  const hasRegisteredRef = React.useRef(false);
  const hadExplicitIdRef = React.useRef(false);

  const unregisterControlId = useStableCallback(() => {
    if (hasRegisteredRef.current) {
      hasRegisteredRef.current = false;
      registerControlId(controlSourceRef.current, undefined);
    }
  });

  useIsoLayoutEffect(() => {
    if (!enabled) {
      unregisterControlId();
      return;
    }

    if (id !== undefined) {
      hadExplicitIdRef.current = true;
    } else if (!hadExplicitIdRef.current) {
      // An id-less replacement must claim the provider's fallback so a previously registered
      // explicit id is not retained after its control unmounts.
      resetControlId();
      return;
    }

    const nextId = id === undefined ? defaultId : id;

    // React 17 may not have assigned the fallback id yet.
    if (nextId === undefined) {
      unregisterControlId();
      return;
    }

    hasRegisteredRef.current = true;
    registerControlId(controlSourceRef.current, nextId);
  }, [
    id,
    enabled,
    registerControlId,
    resetControlId,
    defaultId,
    controlSourceRef,
    unregisterControlId,
  ]);

  // Unregistering in the layout phase, not a passive effect: a replacement control's layout
  // effect would otherwise run first and still see the outgoing control's registration.
  useIsoLayoutEffect(() => {
    return unregisterControlId;
  }, [unregisterControlId]);

  // The provider's id wins until registration runs: the label renders `htmlFor` from the
  // provider's pre-registration state, so preempting it with an explicit `id` here would
  // leave the pair unassociated in server-rendered markup.
  return (enabled ? controlId : undefined) ?? id ?? defaultId;
}

export interface UseLabelableIdParameters {
  /**
   * The control's `id`. Pass `null` for a control that takes its name from `aria-labelledby`
   * instead, so that the label omits `htmlFor`.
   */
  id?: string | null | undefined;
  /**
   * Whether the control owns the label association of its labelable scope.
   * @default true
   */
  enabled?: boolean | undefined;
}

export type UseLabelableIdReturnValue = string;

export interface UseLabelableIdState {}
