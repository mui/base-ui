'use client';
import * as ReactDOM from 'react-dom';
import { getPendingViewTransitionReady } from './getPendingViewTransitionReady';

/**
 * Creates a queue that runs callbacks in a synchronous flush before the browser paints, so that
 * the browser doesn't paint an intermediate frame: https://github.com/mui/base-ui/issues/979
 * Callbacks that become ready within the same microtask checkpoint are batched into a single
 * commit: https://github.com/mui/base-ui/issues/5481
 * A callback runs before the React updates of earlier callbacks in its batch commit, so callers
 * that read DOM or state another caller can change need their own queue.
 * While a view transition prepares, the flush waits until it is ready, since React skips a view
 * transition that `flushSync` interrupts. Pass the element a callback updates so a transition in
 * its document is found too.
 */
export function createFlushBeforePaint() {
  type PendingCallback = { callback: () => void; element: Element | undefined };
  let pendingCallbacks: PendingCallback[] | null = null;

  return function flushBeforePaint(fn: () => void, element?: Element) {
    if (!pendingCallbacks) {
      const callbacks: PendingCallback[] = [];
      pendingCallbacks = callbacks;
      queueMicrotask(() => {
        pendingCallbacks = null;
        const flush = () => {
          ReactDOM.flushSync(() => {
            for (const { callback } of callbacks) {
              callback();
            }
          });
        };

        const pendingReady = callbacks
          .map(({ element: callbackElement }) => getPendingViewTransitionReady(callbackElement))
          .filter((promise) => promise != null);
        if (pendingReady.length > 0) {
          Promise.all(pendingReady).then(flush);
        } else {
          flush();
        }
      });
    }
    pendingCallbacks.push({ callback: fn, element });
  };
}
