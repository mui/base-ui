'use client';
import * as ReactDOM from 'react-dom';
import { isViewTransitionActive } from './isViewTransitionActive';

/**
 * Creates a queue that runs callbacks in a synchronous flush before the browser paints, so that
 * the browser doesn't paint an intermediate frame: https://github.com/mui/base-ui/issues/979
 * Callbacks that become ready within the same microtask checkpoint are batched into a single
 * commit: https://github.com/mui/base-ui/issues/5481
 * A callback runs before the React updates of earlier callbacks in its batch commit, so callers
 * that read DOM or state another caller can change need their own queue.
 */
export function createFlushBeforePaint() {
  type PendingCallback = { callback: () => void; doc: Document | undefined };
  let pendingCallbacks: PendingCallback[] | null = null;

  return function flushBeforePaint(fn: () => void, doc?: Document) {
    if (!pendingCallbacks) {
      const callbacks: PendingCallback[] = [];
      pendingCallbacks = callbacks;
      queueMicrotask(() => {
        pendingCallbacks = null;
        const runCallbacks = () => {
          for (const { callback } of callbacks) {
            callback();
          }
        };
        if (
          callbacks.some(
            ({ doc: callbackDoc }) => callbackDoc && isViewTransitionActive(callbackDoc),
          )
        ) {
          runCallbacks();
        } else {
          ReactDOM.flushSync(runCallbacks);
        }
      });
    }
    pendingCallbacks.push({ callback: fn, doc });
  };
}
