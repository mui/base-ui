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

interface Rendered {
  value: unknown;
  getSnapshot: () => unknown;
}

// Same algorithm as the `use-sync-external-store` shim. React 17 renders synchronously, so a value
// can only go stale between a render and its effects, which check it again.
function useSyncExternalStoreReact17<Snapshot>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => Snapshot,
): Snapshot {
  // The React Compiler would cache the value for as long as `getSnapshot` stays the same.
  'use no memo';

  const value = getSnapshot();
  const forceRerender = useForcedRerendering();
  const renderedRef = React.useRef<Rendered>({ value, getSnapshot });

  useIsoLayoutEffect(() => {
    renderedRef.current = { value, getSnapshot };
    if (isStale(renderedRef.current)) {
      forceRerender();
    }
  }, [subscribe, value, getSnapshot, forceRerender]);

  React.useEffect(() => {
    function handleStoreChange() {
      if (isStale(renderedRef.current)) {
        forceRerender();
      }
    }
    handleStoreChange();
    return subscribe(handleStoreChange);
  }, [subscribe, forceRerender]);

  return value;
}

function isStale({ value, getSnapshot }: Rendered) {
  try {
    return !Object.is(value, getSnapshot());
  } catch {
    // Render again, where the error either is gone or reaches an error boundary.
    return true;
  }
}
