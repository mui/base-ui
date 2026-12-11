import { NOOP } from '@base-ui/utils/empty';
import type { FocusableElement } from './tabbable';

interface Options {
  preventScroll?: boolean | undefined;
  sync?: boolean | undefined;
  // Called when the frame runs to decide whether focus should still be applied.
  shouldFocus?: (() => boolean) | undefined;
}

let rafId = 0;
export function enqueueFocus(el: FocusableElement | null, options: Options) {
  const { preventScroll, sync, shouldFocus } = options;

  cancelAnimationFrame(rafId);

  function exec() {
    if (shouldFocus && !shouldFocus()) {
      return;
    }
    el?.focus({ preventScroll });
  }

  if (sync) {
    exec();
    return NOOP;
  }

  rafId = requestAnimationFrame(exec);
  // The caller keeps the cancellation function after the frame runs. Capture only its id.
  return cancelFocus.bind(null, rafId);
}

function cancelFocus(id: number) {
  if (rafId === id) {
    cancelAnimationFrame(id);
    rafId = 0;
  }
}
