'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '../useIsoLayoutEffect';
import type { Store } from './Store';

/**
 * Synchronizes multiple external values into a store.
 * Each value must match its state key. Pass an exact known subset rather than a broad
 * `Partial<State>`, which may contain `undefined` for required state fields.
 *
 * Note that while the values in `state` are updated immediately, the values returned
 * by the store's hooks are updated before the next render (similarly to React's `useState`).
 *
 * @param store The store to write to.
 * @param statePart An exact subset of state fields to synchronize. Unknown keys are not accepted.
 */
export function useSyncedValues<State extends object, const Key extends keyof State>(
  store: Pick<Store<State>, 'state' | 'update'>,
  statePart: Pick<State, Key>,
) {
  if (process.env.NODE_ENV !== 'production') {
    // Check that an object with the same shape is passed on every render
    // The condition is a build-time constant, so the hook order is the same on every render.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useDebugValue(statePart, (p) => Object.keys(p));
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const keys = React.useRef<Array<keyof State>>(
      Object.keys(statePart) as Array<keyof State>,
    ).current;

    const nextKeys = Object.keys(statePart);
    if (keys.length !== nextKeys.length || keys.some((key, index) => key !== nextKeys[index])) {
      console.error(
        'ReactStore.useSyncedValues expects the same prop keys on every render. Keys should be stable.',
      );
    }
  }

  const dependencies = Object.values(statePart);

  useIsoLayoutEffect(() => {
    store.update(statePart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, ...dependencies]);
}
