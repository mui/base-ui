'use client';
import * as React from 'react';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import type { TransitionStatus } from '../../internals/useTransitionStatus';

/**
 * `useTransitionStatus` for a panel that animates its measured size: it rests in `'idle'` while
 * open, and enters `'ending'` a frame after closing so the panel can be measured first.
 */
export function useCollapsibleTransitionStatus(open: boolean) {
  const [transitionStatus, setTransitionStatus] = React.useState<TransitionStatus>(
    open ? 'idle' : undefined,
  );
  const [mounted, setMounted] = React.useState(open);

  if (open && !mounted) {
    setMounted(true);
    setTransitionStatus('starting');
  }

  if (!open && !mounted && transitionStatus === 'ending') {
    setTransitionStatus(undefined);
  }

  useIsoLayoutEffect(() => {
    if (!open && (!mounted || transitionStatus === 'ending')) {
      return undefined;
    }

    if (open && mounted && transitionStatus !== 'idle') {
      setTransitionStatus('starting');
    }

    const frame = AnimationFrame.request(() => {
      setTransitionStatus(open ? 'idle' : 'ending');
    });

    return () => {
      AnimationFrame.cancel(frame);
    };
  }, [open, mounted, transitionStatus]);

  return {
    mounted,
    setMounted,
    transitionStatus,
  };
}
