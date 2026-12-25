'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useTransitionStatus } from './useTransitionStatus';
import { useOpenChangeComplete } from './useOpenChangeComplete';

export interface UseUnmountAfterCloseParameters {
  /**
   * Whether the popup is open.
   */
  open: boolean;
  /**
   * Ref to the element whose closing animations are awaited before unmounting.
   */
  ref: React.RefObject<HTMLElement | null>;
  /**
   * Whether the current close cycle asked to keep the popup mounted until the `unmount` action
   * is called. Ignored while `open`.
   */
  preventUnmountOnClose: boolean;
  /**
   * Writes `preventUnmountOnClose`. Opening starts a new close cycle, so the hook clears it
   * whenever `open` becomes `true`.
   */
  setPreventUnmountOnClose: (preventUnmountOnClose: boolean) => void;
  /**
   * Subscribes to updates that can attach the element behind `ref`, and returns the unsubscribe
   * function. A popup that closes before its element attaches waits for it, then for its closing
   * animations.
   */
  subscribeToAttach?: ((listener: () => void) => () => void) | undefined;
  /**
   * Runs once per unmount, whether it completed automatically or through `forceUnmount`.
   */
  onUnmount: () => void;
  /**
   * Whether a popup that mounts already open should still play its enter transition.
   * See `useTransitionStatus`.
   */
  animateInitialOpen?: boolean | undefined;
}

/**
 * Keeps a popup mounted through its closing animation and unmounts it once the animation
 * finishes, unless the close cycle opted out through `preventUnmountOnClose`.
 * Store-agnostic: hosts sync `mounted` and `transitionStatus` wherever they need them.
 *
 * @returns `forceUnmount` unmounts the popup immediately. It is a no-op once the popup is already
 *   unmounted, so calling it after the automatic unmount doesn't repeat the completion callback,
 *   and a call while the popup is open only takes effect if a close commits in the same batch.
 */
export function useUnmountAfterClose(parameters: UseUnmountAfterCloseParameters) {
  const {
    open,
    ref,
    preventUnmountOnClose,
    setPreventUnmountOnClose: setPreventUnmountOnCloseParam,
    onUnmount,
    animateInitialOpen,
    subscribeToAttach,
  } = parameters;
  const setPreventUnmountOnClose = useStableCallback(setPreventUnmountOnCloseParam);

  const { mounted, setMounted, transitionStatus } = useTransitionStatus(
    open,
    false,
    false,
    animateInitialOpen,
  );

  // Opening starts a new close cycle. Derive during render so the close-completion hook below
  // reads the value on the same pass, and clear the stored value so it doesn't leak into the next
  // close. The effect only runs when `open` changes, so an opt-out recorded while a controlled
  // close is still pending (for example in a transition) is not cleared by the render that still
  // sees `open`.
  const preventUnmountingOnClose = open ? false : preventUnmountOnClose;
  useIsoLayoutEffect(() => {
    if (open) {
      setPreventUnmountOnClose(false);
    }
  }, [open, setPreventUnmountOnClose]);

  // Mirrors `mounted` synchronously so repeated `forceUnmount()` calls in one batch complete
  // closing once. Resynced on every commit unless `unmount` already ran in it (see below):
  // `setMounted(false)` while open re-mounts on the next render without changing the committed
  // `mounted`, so a `[mounted]` dependency would leave the mirror stale and block every later
  // unmount.
  const mountedRef = React.useRef(mounted);
  // A `forceUnmount()` call while open is decided in the commit that renders its request. Other
  // renders in the same batch can commit first, such as a store update React 18 flushes
  // synchronously, before the batch's own state (a controlled `open` prop) has landed.
  const [unmountRequest, setUnmountRequest] = React.useState(0);
  const unmountRequestRef = React.useRef(0);
  const pendingUnmountRef = React.useRef<number | null>(null);

  // Set when `unmount` runs during this render's commit before the effect below, for example from
  // a descendant's layout effect. The committed `mounted` is stale then, and resyncing the mirror
  // to it would let the close completion unmount a second time.
  let unmountedInCommit = false;

  // Whether the element has attached since the popup mounted. Cleared in `unmount` rather than when
  // `mounted` turns false: React 18 can commit a render in between that still sees `mounted`.
  const attachedRef = React.useRef(false);

  const unmount = () => {
    unmountedInCommit = true;
    mountedRef.current = false;
    attachedRef.current = false;
    setMounted(false);
    onUnmount();
  };

  useIsoLayoutEffect(() => {
    if (!unmountedInCommit) {
      mountedRef.current = mounted;
    }
    if (pendingUnmountRef.current !== null && pendingUnmountRef.current <= unmountRequest) {
      pendingUnmountRef.current = null;
      if (!open && mountedRef.current) {
        unmount();
      }
    }
  });

  const forceUnmount = useStableCallback(() => {
    if (!mountedRef.current) {
      return;
    }
    if (open) {
      // The rendered `open` can't tell a stale exit-animation callback after a quick reopen from a
      // close batched with this call (`close(); unmount()`). Decide once the batch commits: unmount
      // if the popup closed, otherwise drop the call rather than run the host's unmount cleanup and
      // the close completion against a live popup.
      unmountRequestRef.current += 1;
      pendingUnmountRef.current = unmountRequestRef.current;
      setUnmountRequest(unmountRequestRef.current);
      return;
    }
    unmount();
  });

  const waitsForClose = mounted && !open && !preventUnmountingOnClose;

  // The portal renders the popup a few commits after it mounts. A close within that window starts
  // waiting before the element exists, so the wait restarts once it attaches. An element that had
  // attached and is gone was removed from the tree, so it has no closing animations to wait for.
  const [attachCount, setAttachCount] = React.useState(0);
  React.useEffect(() => {
    if (ref.current != null) {
      attachedRef.current = true;
      return undefined;
    }
    if (!mounted || !subscribeToAttach) {
      return undefined;
    }
    if (waitsForClose && attachedRef.current) {
      forceUnmount();
      return undefined;
    }
    const unsubscribe = subscribeToAttach(() => {
      if (ref.current != null) {
        unsubscribe();
        attachedRef.current = true;
        if (waitsForClose) {
          setAttachCount((count) => count + 1);
        }
      }
    });
    return unsubscribe;
  }, [mounted, waitsForClose, ref, subscribeToAttach, forceUnmount]);

  useOpenChangeComplete({
    enabled: waitsForClose,
    open,
    ref,
    restartKey: attachCount,
    onComplete() {
      if (!open) {
        forceUnmount();
      }
    },
  });

  return { mounted, transitionStatus, preventUnmountingOnClose, forceUnmount };
}
