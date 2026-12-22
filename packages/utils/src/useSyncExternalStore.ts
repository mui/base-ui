'use client';
import * as React from 'react';
import { SafeReact } from './safeReact';
import { useForcedRerendering } from './useForcedRerendering';
import { useIsoLayoutEffect } from './useIsoLayoutEffect';

/**
 * `React.useSyncExternalStore`, with a fallback for React 17.
 */
// Not `typeof React.useSyncExternalStore`, which React 17's types don't have.
export const useSyncExternalStore: <Snapshot>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => Snapshot,
  getServerSnapshot?: () => Snapshot,
) => Snapshot = SafeReact.useSyncExternalStore ?? useSyncExternalStoreReact17;

function useSyncExternalStoreReact17<Snapshot>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => Snapshot,
): Snapshot {
  const value = getSnapshot();
  const forceRerender = useForcedRerendering();
  const checkRef = React.useRef<() => void>(undefined as any);

  useIsoLayoutEffect(() => {
    checkRef.current = () => {
      try {
        if (Object.is(value, getSnapshot())) {
          return;
        }
      } catch {
        // Render again, where the error either is gone or reaches an error boundary.
      }
      forceRerender();
    };
    // The store may have changed between the render and its commit.
    checkRef.current();
  });

  React.useEffect(() => {
    // The store may have changed before the subscription.
    checkRef.current();
    return subscribe(() => checkRef.current());
  }, [subscribe]);

  return value;
}
