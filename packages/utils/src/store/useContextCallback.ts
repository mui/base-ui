'use client';
import * as React from 'react';
import { useStableCallback } from '../useStableCallback';
import { NOOP } from '../empty';

/**
 * Wraps a function with `useStableCallback` to ensure it has a stable reference
 * and assigns it to the context of a store.
 *
 * @param context Context of the store.
 * @param key Key of the event callback. Must be a function in the context.
 * @param fn Function to assign.
 */
export function useContextCallback<Context, Key extends ContextFunctionKeys<Context>>(
  context: Context,
  key: Key,
  fn: ContextFunction<Context, Key> | undefined,
) {
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    React.useDebugValue(key);
  }
  const stableFunction = useStableCallback(fn ?? (NOOP as ContextFunction<Context, Key>));
  (context as Record<Key, ContextFunction<Context, Key>>)[key] = stableFunction;
}

type MaybeCallable = (...args: any[]) => any;

export type ContextFunctionKeys<Context> = {
  [Key in keyof Context]-?: Extract<Context[Key], MaybeCallable> extends never ? never : Key;
}[keyof Context];

export type ContextFunction<Context, Key extends keyof Context> = Extract<
  Context[Key],
  MaybeCallable
>;
