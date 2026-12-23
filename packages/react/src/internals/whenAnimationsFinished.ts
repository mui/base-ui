import * as ReactDOM from 'react-dom';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { NOOP } from '@base-ui/utils/empty';
import { isFiniteAnimation } from '../utils/getFiniteAnimations';
import * as TransitionStatusDataAttributes from './TransitionStatusDataAttributes';

export type AnimationsLookup = (
  element: Element,
  callback: (animations: Animation[]) => void,
) => void;

export type AnimationsFlush = (callback: () => void) => void;

/**
 * Executes a function once all animations have finished on the provided element, or immediately if
 * animations can't be observed. Does nothing without an element.
 * If an animation is canceled, waits for any replacement animations before executing.
 *
 * Use `useAnimationsFinished` or `useOpenChangeComplete` instead in components that can have many
 * instances finishing at once, as they share animation lookups between elements.
 *
 * @param element - The element to watch for animations.
 * @param fnToExecute - A function to execute once all animations have finished.
 * @param signal - Aborts `fnToExecute` before all the animations have finished.
 * @param waitForStartingStyleRemoved - Whether to wait for [data-starting-style] to be removed before checking for animations.
 * @param lookup - Passes the element's animations to a callback.
 * @param flush - Commits the React updates of `fnToExecute`.
 * @param frame - Schedules the first lookup.
 */
export function whenAnimationsFinished(
  element: Element | null | undefined,
  fnToExecute: () => void,
  signal?: AbortSignal | null,
  waitForStartingStyleRemoved?: boolean,
  lookup: AnimationsLookup = lookupInMicrotask,
  // Synchronously flush the unmounting of the component so that the browser doesn't
  // paint: https://github.com/mui/base-ui/issues/979
  // Each callback gets its own commit so that later completions observe the React
  // updates caused by earlier ones.
  flush: AnimationsFlush = ReactDOM.flushSync,
  frame: { request(fn: () => void): void } = AnimationFrame,
) {
  if (element == null) {
    return;
  }

  if (typeof element.getAnimations !== 'function' || globalThis.BASE_UI_ANIMATIONS_DISABLED) {
    fnToExecute();
    return;
  }

  function exec() {
    if (!signal?.aborted) {
      lookup(element!, waitForAnimations);
    }
  }

  function waitForAnimations(animations: Animation[]) {
    // Discard fulfilled Animation values so unfinished animations cannot retain their targets.
    Promise.all(
      animations.filter(isFiniteAnimation).map((animation) => animation.finished.then(NOOP)),
    ).then(
      () => {
        if (!signal?.aborted) {
          flush(() => {
            // Re-check at flush time: the signal may abort between queueing and the flush.
            if (!signal?.aborted) {
              fnToExecute();
            }
          });
        }
      },
      // Sometimes animations can be aborted because a property they depend on changes while
      // the animation plays. Wait for the element's current animations, which include any
      // replacement.
      exec,
    );
  }

  const startingStyleAttribute = TransitionStatusDataAttributes.startingStyle;

  // If `[data-starting-style]` isn't present, fall back to waiting one more frame
  // to give "open" animations a chance to be registered.
  if (!waitForStartingStyleRemoved || !element.hasAttribute(startingStyleAttribute)) {
    frame.request(exec);
    return;
  }

  // Wait for `[data-starting-style]` to have been removed.
  const attributeObserver = new MutationObserver(() => {
    if (!element.hasAttribute(startingStyleAttribute)) {
      attributeObserver.disconnect();
      exec();
    }
  });

  attributeObserver.observe(element, {
    attributes: true,
    attributeFilter: [startingStyleAttribute],
  });

  signal?.addEventListener('abort', () => attributeObserver.disconnect(), { once: true });
}

/**
 * Waits for a microtask so that styles changed by the other callbacks of the same animation frame
 * are taken into account.
 */
function lookupInMicrotask(element: Element, callback: (animations: Animation[]) => void) {
  queueMicrotask(() => callback(element.getAnimations()));
}
