import type * as React from 'react';
import { useRefWithInit } from './useRefWithInit';

type Empty = null | undefined;
type InputRef<I> = React.Ref<I> | Empty;
type Result<I> = React.RefCallback<I> | null;
type Cleanup = () => void;

type ForkRef<I> = {
  callback: React.RefCallback<I> | null;
  cleanup: Cleanup | null;
  refs: InputRef<I>[];
};

/**
 * Merges refs into a single memoized callback ref or `null`.
 * This makes sure multiple refs are updated together and have the same value.
 *
 * This function accepts up to four refs. If you need to merge more, or have an unspecified number of refs to merge,
 * use `useMergedRefsN` instead.
 */
export function useMergedRefs<I>(a: InputRef<I>, b: InputRef<I>): Result<I>;
export function useMergedRefs<I>(a: InputRef<I>, b: InputRef<I>, c: InputRef<I>): Result<I>;
export function useMergedRefs<I>(
  a: InputRef<I>,
  b: InputRef<I>,
  c: InputRef<I>,
  d: InputRef<I>,
): Result<I>;
export function useMergedRefs<I>(
  a: InputRef<I>,
  b: InputRef<I>,
  c?: InputRef<I>,
  d?: InputRef<I>,
): Result<I> {
  return useMergedRefsN([a, b, c, d]);
}

/**
 * Merges an array of refs into a single memoized callback ref or `null`.
 */
export function useMergedRefsN<I>(refs: InputRef<I>[]): Result<I> {
  const forkRef = useRefWithInit(createForkRef<I>).current;
  if (
    forkRef.refs.length !== refs.length ||
    forkRef.refs.some((ref, index) => ref !== refs[index])
  ) {
    forkRef.refs = refs;
    forkRef.callback = refs.some(Boolean) ? createCallback(forkRef, refs) : null;
  }
  return forkRef.callback;
}

function createForkRef<I>(): ForkRef<I> {
  return {
    callback: null,
    cleanup: null,
    refs: [],
  };
}

function createCallback<I>(forkRef: ForkRef<I>, refs: InputRef<I>[]): React.RefCallback<I> {
  return (instance: I | null) => {
    forkRef.cleanup?.();
    forkRef.cleanup = null;

    if (instance != null) {
      const cleanups = refs.map((ref) => assignRef(ref, instance));

      forkRef.cleanup = () => {
        refs.forEach((ref, index) => {
          const cleanup = cleanups[index];
          if (typeof cleanup === 'function') {
            cleanup();
          } else {
            // A legacy ref detaches by getting `null`; React 19 cleanups are handled above.
            void assignRef(ref, null);
          }
        });
      };
    }
  };
}

function assignRef<I>(ref: InputRef<I>, instance: I | null) {
  if (typeof ref === 'function') {
    return ref(instance);
  }
  // React rejects a string ref itself, with an error that explains it.
  if (ref && typeof ref === 'object') {
    (ref as React.RefObject<I | null>).current = instance;
  }
  return undefined;
}
