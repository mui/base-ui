import * as ReactDOM from 'react-dom';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { NOOP } from '@base-ui/utils/empty';
import { isFiniteAnimation } from '../utils/getFiniteAnimations';
import * as TransitionStatusDataAttributes from './TransitionStatusDataAttributes';

type AnimationsCallback = (animations: Animation[]) => void;

/**
 * Executes a function once all animations have finished on the provided element, or immediately when
 * animations aren't supported or are disabled. Does nothing without an element.
 *
 * `useAnimationsFinished` wraps it for components that many instances of can animate at once. It
 * replaces the last three parameters.
 *
 * @param element The element to watch for animations.
 * @param onFinish A function to execute once all animations have finished.
 * @param signal Aborts `onFinish` before all the animations have finished.
 * @param waitForStartingStyleRemoved Whether to wait for [data-starting-style] to be removed before
 *   checking for animations.
 * @param requestFrame Schedules the first check for animations.
 * @param getAnimations Passes the animations of the element to a callback.
 * @param flush Commits what `onFinish` changes.
 */
export function whenAnimationsFinished(
  element: Element | null | undefined,
  onFinish: () => void,
  signal: AbortSignal | null | undefined,
  waitForStartingStyleRemoved?: boolean,
  requestFrame: (check: () => void) => void = AnimationFrame.request,
  getAnimations: (element: Element, callback: AnimationsCallback) => void = getElementAnimations,
  // Synchronously flush the unmounting of the component so that the browser doesn't
  // paint: https://github.com/mui/base-ui/issues/979
  // Each callback gets its own commit so that later completions observe the React
  // updates caused by earlier ones.
  flush: (callback: () => void) => void = ReactDOM.flushSync,
) {
  if (!element) {
    return;
  }

  if (typeof element.getAnimations !== 'function' || globalThis.BASE_UI_ANIMATIONS_DISABLED) {
    onFinish();
    return;
  }

  function check() {
    if (!signal?.aborted) {
      getAnimations(element!, waitForAnimations);
    }
  }

  function waitForAnimations(animations: Animation[]) {
    // Discard fulfilled Animation values so unfinished animations cannot retain their targets.
    Promise.all(
      animations.filter(isFiniteAnimation).map((animation) => animation.finished.then(NOOP)),
    ).then(
      () => {
        if (!signal?.aborted) {
          flush(onFinish);
        }
      },
      // Sometimes animations can be aborted because a property they depend on changes while
      // the animation plays. Wait for the element's current animations, which include any
      // replacement.
      check,
    );
  }

  const startingStyleAttribute = TransitionStatusDataAttributes.startingStyle;

  // If `[data-starting-style]` isn't present, wait one more frame to give "open" animations a
  // chance to be registered.
  if (!waitForStartingStyleRemoved || !element.hasAttribute(startingStyleAttribute)) {
    requestFrame(check);
    return;
  }

  // Wait for `[data-starting-style]` to have been removed.
  const attributeObserver = new MutationObserver(() => {
    if (!element.hasAttribute(startingStyleAttribute)) {
      attributeObserver.disconnect();
      check();
    }
  });

  attributeObserver.observe(element, {
    attributes: true,
    attributeFilter: [startingStyleAttribute],
  });

  signal?.addEventListener('abort', () => attributeObserver.disconnect(), { once: true });
}

function getElementAnimations(element: Element, callback: AnimationsCallback) {
  callback(element.getAnimations());
}
