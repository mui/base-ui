'use client';
import * as React from 'react';
import { SafeReact } from './safeReact';
import { useIsoLayoutEffect } from './useIsoLayoutEffect';

type UseSyncExternalStore = <Snapshot>(
  subscribe: (onStoreChange: () => void) => () => void,
  getSnapshot: () => Snapshot,
  getServerSnapshot?: () => Snapshot,
) => Snapshot;

interface Instance {
  value: unknown;
  getSnapshot: () => unknown;
}

function didSnapshotChange(instance: Instance) {
  try {
    return !Object.is(instance.value, instance.getSnapshot());
  } catch {
    // Rerender so the error is thrown during render, where an error boundary can catch it.
    return true;
  }
}

/**
 * React 17 path, ported from `use-sync-external-store/shim`. Like the shim, it ignores
 * `getServerSnapshot`, because React 17 cannot tell hydration from a client-only mount.
 */
const useSyncExternalStoreLegacy: UseSyncExternalStore = (subscribe, getSnapshot) => {
  const value = getSnapshot();
  // The instance is mutated in place, so each `forceUpdate` wraps it in a new object to rerender.
  const [{ instance }, forceUpdate] = React.useState<{ instance: Instance }>({
    instance: { value, getSnapshot },
  });

  useIsoLayoutEffect(() => {
    instance.value = value;
    instance.getSnapshot = getSnapshot;

    // The store may have changed between render and commit.
    if (didSnapshotChange(instance)) {
      forceUpdate({ instance });
    }
  }, [instance, subscribe, value, getSnapshot]);

  React.useEffect(() => {
    function handleStoreChange() {
      if (didSnapshotChange(instance)) {
        forceUpdate({ instance });
      }
    }

    // The store may have changed between commit and subscription.
    handleStoreChange();
    return subscribe(handleStoreChange);
  }, [instance, subscribe]);

  React.useDebugValue(value);
  return value;
};

/**
 * `React.useSyncExternalStore` with a fallback for React 17.
 *
 * Use this instead of `use-sync-external-store`, which only ships CommonJS. A dev server that
 * doesn't pre-bundle it, such as Vite with `optimizeDeps.exclude`, can't provide its named exports.
 */
export const useSyncExternalStore: UseSyncExternalStore =
  SafeReact.useSyncExternalStore ?? useSyncExternalStoreLegacy;
