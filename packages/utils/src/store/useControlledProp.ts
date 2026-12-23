'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '../useIsoLayoutEffect';
import type { Store } from './Store';

/**
 * Registers a controllable prop for a specific key of a store. If `controlled` is non-undefined,
 * the store's state at `key` is updated to match `controlled`.
 *
 * @param store The store to write to.
 * @param key Key of the state to control.
 * @param controlled The controlled value, or `undefined` when uncontrolled.
 */
export function useControlledProp<State extends object, Key extends keyof State>(
  store: Pick<Store<State>, 'state' | 'set'>,
  key: Key,
  controlled: State[Key] | undefined,
) {
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useDebugValue(key);
  }
  const isControlled = controlled !== undefined;

  useIsoLayoutEffect(() => {
    if (isControlled) {
      // Set the internal state to match the controlled value.
      store.set(key, controlled);
    }
  }, [store, key, controlled, isControlled]);

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line
    const cache = ((store as any).controlledValues ??= new Map<keyof State, boolean>());
    if (!cache.has(key)) {
      cache.set(key, isControlled);
    }
    const previouslyControlled = cache.get(key);
    if (previouslyControlled !== undefined && previouslyControlled !== isControlled) {
      console.error(
        `A component is changing the ${
          previouslyControlled ? '' : 'un'
        }controlled state of ${key.toString()} to be ${previouslyControlled ? 'un' : ''}controlled. Elements should not switch from uncontrolled to controlled (or vice versa).`,
      );
    }
  }
}
