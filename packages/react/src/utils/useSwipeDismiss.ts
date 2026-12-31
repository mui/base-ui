'use client';
import * as React from 'react';
import { useForcedRerendering } from '@base-ui/utils/useForcedRerendering';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { closest, getTarget } from '@base-ui/utils/shadowDom';
import { findScrollableAncestor } from './scrollable';
import type { ScrollAxis } from './scrollable';
import { getMaxScrollOffset, SCROLL_EDGE_TOLERANCE_PX } from './scrollEdges';
import { getElementAtPoint } from './getElementAtPoint';
import { getElementTransform } from './getElementTransform';
import { BASE_UI_SWIPE_IGNORE_ATTRIBUTE } from '../internals/constants';

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

interface Point {
  x: number;
  y: number;
}

interface SwipeDismissNativeTouchMove {
  readonly touches: TouchList;
  readonly nativeEvent: TouchEvent;
  readonly timeStamp: number;
}

type SwipeDismissStartEvent = React.PointerEvent | React.TouchEvent;
type SwipeDismissMoveEvent = React.PointerEvent | React.TouchEvent | SwipeDismissNativeTouchMove;
type SwipeDismissEndEvent = React.PointerEvent | React.TouchEvent;
type SwipeProgressDetailsInternal = {
  deltaX: number;
  deltaY: number;
  direction: SwipeDirection | undefined;
};

const DEFAULT_SWIPE_THRESHOLD = 40;
const REVERSE_CANCEL_THRESHOLD = 10;
const MIN_VELOCITY_DURATION_MS = 50;
// Under one frame at 240 Hz, so it only damps near-simultaneous samples.
const MIN_RELEASE_VELOCITY_DURATION_MS = 4;
const MAX_RELEASE_VELOCITY_AGE_MS = 80;
const MIN_VELOCITY_SAMPLE_DISTANCE = 1;
const DEFAULT_IGNORE_SELECTOR = 'button,a,input,select,textarea,label,[role="button"]';
const AXIS_LOCK_SLOP = 6;
const AXIS_LOCK_BIAS = 2;
export const AXIS_SWIPE_IGNORE_SELECTORS: Record<ScrollAxis, string> = {
  horizontal: `[${BASE_UI_SWIPE_IGNORE_ATTRIBUTE}="x"]`,
  vertical: `[${BASE_UI_SWIPE_IGNORE_ATTRIBUTE}="y"]`,
};

export function getDisplacement(direction: SwipeDirection, deltaX: number, deltaY: number) {
  switch (direction) {
    case 'up':
      return -deltaY;
    case 'down':
      return deltaY;
    case 'left':
      return -deltaX;
    case 'right':
      return deltaX;
    default:
      return 0;
  }
}

export function applyDirectionalDamping(
  deltaX: number,
  deltaY: number,
  directions: readonly SwipeDirection[],
) {
  const dampAxis = (delta: number, negative: SwipeDirection, positive: SwipeDirection) =>
    (delta < 0 && !directions.includes(negative)) || (delta > 0 && !directions.includes(positive))
      ? Math.sign(delta) * Math.abs(delta) ** 0.5
      : delta;

  return {
    x: dampAxis(deltaX, 'left', 'right'),
    y: dampAxis(deltaY, 'up', 'down'),
  };
}

export function updateSwipeCancelBaseline(
  baseline: { x: number; y: number },
  position: { x: number; y: number },
  movement: { x: number; y: number },
) {
  const clampAxis = (pos: number, base: number, move: number) =>
    (move < 0 && pos > base) || (move > 0 && pos < base) ? pos : base;

  return {
    x: clampAxis(position.x, baseline.x, movement.x),
    y: clampAxis(position.y, baseline.y, movement.y),
  };
}

export function shouldCancelReverseSwipe(
  directions: readonly SwipeDirection[],
  maxDisplacement: number,
  currentDisplacement: number,
) {
  return (
    !(directions.includes('left') && directions.includes('right')) &&
    !(directions.includes('up') && directions.includes('down')) &&
    maxDisplacement - currentDisplacement >= REVERSE_CANCEL_THRESHOLD
  );
}

export function getDismissDirection(
  directions: readonly SwipeDirection[],
  deltaX: number,
  deltaY: number,
  threshold: number,
): SwipeDirection | undefined {
  return directions.find((direction) => getDisplacement(direction, deltaX, deltaY) > threshold);
}

function getValidTimeStamp(timeStamp: number): number | null {
  return Number.isFinite(timeStamp) && timeStamp > 0 ? timeStamp : null;
}

function safelyChangePointerCapture(
  element: HTMLElement,
  pointerId: number,
  method: 'setPointerCapture' | 'releasePointerCapture',
) {
  const pointerCaptureMethod = element[method];
  if (typeof pointerCaptureMethod !== 'function') {
    return;
  }

  try {
    pointerCaptureMethod.call(element, pointerId);
  } catch (error) {
    if (error && typeof error === 'object' && 'name' in error && error.name === 'NotFoundError') {
      return;
    }
    throw error;
  }
}

export function useSwipeDismiss(options: UseSwipeDismissOptions): UseSwipeDismissReturnValue {
  const { enabled, movementCssVars } = options;

  const [swiping, setSwiping] = React.useState(false);
  const rerender = useForcedRerendering();
  const getOptions = useStableCallback(() => options);
  const [gesture] = React.useState(() => createSwipeGesture(getOptions, setSwiping, rerender));

  return {
    swiping,
    pointerProps: enabled ? gesture.pointerProps : {},
    touchProps: enabled ? gesture.touchProps : {},
    moveNative: gesture.moveNative,
    // Not memoized: its new identity is what re-renders the popup through the viewport context.
    getDragStyles: () => gesture.getDragStyles(movementCssVars),
    reset: gesture.reset,
  };
}

/**
 * Creates the state machine for one swipeable element. It outlives renders, reads the latest
 * options through `getOptions`, and keeps pointer movement out of React state.
 */
function createSwipeGesture(
  getOptions: () => UseSwipeDismissOptions,
  setSwipingState: (swiping: boolean) => void,
  rerender: () => void,
) {
  let isSwiping = false;

  // Movement of the current or last drag relative to the transform the element started from.
  let delta: Point = { x: 0, y: 0 };
  let initialTransform = { x: 0, y: 0, scale: 1 };
  let elementSize = { width: 0, height: 0 };
  let dragStartPos: Point = { x: 0, y: 0 };
  let lastMovePos: Point | null = null;
  let isFirstMove = false;
  let sawPrimaryButton = false;

  // The press position and time. The position is non-null while the press waits to activate the
  // swipe on a later move.
  let pendingStartPos: Point | null = null;
  let pendingStartTime: number | null = null;

  let intendedDirection: SwipeDirection | undefined;
  let maxDisplacement = 0;
  let cancelBaseline: Point = dragStartPos;
  let isCancelled = false;
  // The option as the swipe started, and what it resolved to. A function resolves again once the
  // direction is known, as the element can resize in between.
  let swipeThreshold: UseSwipeDismissOptions['swipeThreshold'];
  let threshold = DEFAULT_SWIPE_THRESHOLD;

  let startTime: number | null = null;
  let lastSample: (Point & { time: number }) | null = null;
  let hasStationarySample = false;
  let releaseVelocity: Point = { x: 0, y: 0 };

  let lastProgress = 0;
  let lastProgressDetails: SwipeProgressDetailsInternal | null = null;
  let styleSnapshot: [transition: string, transform: string] | null = null;

  // Whether the swipe or native scrolling owns a touch, decided per gesture and null outside one.
  // A press over a cross-axis gesture target stays `pending` until one axis wins, and a press over
  // a scroll container also waits for its scroll edge.
  let touchAxisOwner: 'pending' | 'swipe' | 'native' | null = null;
  let touchStartPos: Point = dragStartPos;
  let lastTouchPos: Point = dragStartPos;
  let touchScrollTarget: HTMLElement | null = null;
  let isPastScrollEdge = false;

  function setSwiping(nextSwiping: boolean) {
    if (isSwiping !== nextSwiping) {
      isSwiping = nextSwiping;
      setSwipingState(nextSwiping);
      getOptions().onSwipingChange?.(nextSwiping);
    }
  }

  function getPrimaryDirection() {
    const { directions } = getOptions();
    return directions.length === 1 ? directions[0] : undefined;
  }

  // Consumers only pass directions on a single axis.
  function getScrollAxis(): ScrollAxis {
    return getOptions().directions.some(isHorizontal) ? 'horizontal' : 'vertical';
  }

  function resolveThreshold(direction: SwipeDirection | undefined) {
    const element = getOptions().elementRef.current;
    if (direction && element && typeof swipeThreshold === 'function') {
      threshold = Math.max(0, swipeThreshold({ element, direction }));
    }
  }

  function updateProgress(nextProgress: number, details?: SwipeProgressDetailsInternal) {
    const progressChanged = nextProgress !== lastProgress;
    const detailsChanged =
      details &&
      (lastProgressDetails?.deltaX !== details.deltaX ||
        lastProgressDetails.deltaY !== details.deltaY ||
        lastProgressDetails.direction !== details.direction);

    if (!progressChanged && !detailsChanged) {
      return;
    }

    lastProgress = nextProgress;
    lastProgressDetails = details ?? null;
    getOptions().onProgress?.(nextProgress, details);
  }

  function getProgressDetails(): SwipeProgressDetailsInternal {
    return { deltaX: delta.x, deltaY: delta.y, direction: intendedDirection };
  }

  function getDragTransform() {
    return `translate3d(${initialTransform.x + delta.x}px,${initialTransform.y + delta.y}px,0) scale(${initialTransform.scale})`;
  }

  function syncDragStyles() {
    const { elementRef, trackDrag = true, movementCssVars } = getOptions();
    const style = elementRef.current?.style;
    if (!trackDrag || !style) {
      if (!isSwiping) {
        styleSnapshot = null;
      }
      return;
    }

    if (isSwiping) {
      styleSnapshot ??= [style.transition, style.transform];
      style.transition = 'none';
      style.transform = getDragTransform();
    } else if (styleSnapshot) {
      [style.transition, style.transform] = styleSnapshot;
      styleSnapshot = null;
    }

    style.setProperty(movementCssVars.x, `${delta.x}px`);
    style.setProperty(movementCssVars.y, `${delta.y}px`);
  }

  function recordDragSample(time: number | null) {
    if (time === null) {
      return;
    }

    if (lastSample && time > lastSample.time) {
      const x = delta.x - lastSample.x;
      const y = delta.y - lastSample.y;

      // Some Android devices emit one effectively stationary move immediately before release.
      // Keep the last moving sample and its timestamp. Repeated stationary moves still clear
      // the velocity, and a release after a hold still expires the last moving sample.
      const stationary =
        Math.abs(x) < MIN_VELOCITY_SAMPLE_DISTANCE && Math.abs(y) < MIN_VELOCITY_SAMPLE_DISTANCE;
      const skipSample = stationary && !hasStationarySample;
      hasStationarySample = stationary;
      if (skipSample) {
        return;
      }

      const durationMs = Math.max(time - lastSample.time, MIN_RELEASE_VELOCITY_DURATION_MS);
      releaseVelocity = { x: x / durationMs, y: y / durationMs };
    }

    lastSample = { ...delta, time };
  }

  function resetPendingState() {
    pendingStartPos = null;
    touchAxisOwner = null;
    touchScrollTarget = null;
    lastMovePos = null;
  }

  function reset() {
    // A controlled drawer can reject dismissal a frame after swiping ended. Clearing the
    // released offset then needs a render of its own to restore the popup's render props.
    const wasReleased = !isSwiping && (delta.x !== 0 || delta.y !== 0);
    setSwiping(false);
    updateProgress(0);
    resetPendingState();
    lastProgressDetails = null;
    intendedDirection = undefined;
    sawPrimaryButton = false;
    delta = { x: 0, y: 0 };
    syncDragStyles();
    if (wasReleased) {
      rerender();
    }
  }

  function isAllowedToStart(
    position: Point,
    event: SwipeDismissStartEvent | SwipeDismissMoveEvent,
  ) {
    // A touch over a scroll container waits for its edge, any other touch for its axis.
    const isTouchBlocked =
      touchAxisOwner && (touchScrollTarget ? !isPastScrollEdge : touchAxisOwner !== 'swipe');

    return (
      !isTouchBlocked &&
      (getOptions().canStart?.(position, {
        nativeEvent: event.nativeEvent,
        direction: getPrimaryDirection(),
      }) ??
        true)
    );
  }

  function getTargetAtPoint(position: Point, nativeEvent: Event) {
    const root = getOptions().elementRef.current?.getRootNode();
    return (getElementAtPoint(root, position.x, position.y) ??
      getTarget(nativeEvent)) as HTMLElement | null;
  }

  function startSwipe(event: SwipeDismissStartEvent | SwipeDismissMoveEvent, position: Point) {
    const {
      elementRef,
      ignoreScrollableAncestors,
      ignoreSelectorWhenTouch = true,
      onSwipeStart,
    } = getOptions();
    const element = elementRef.current;
    const isTouch = 'touches' in event;
    const target = getTargetAtPoint(position, event.nativeEvent);

    if ((!isTouch || ignoreSelectorWhenTouch) && closest(target, DEFAULT_IGNORE_SELECTOR)) {
      return false;
    }

    // Touch gestures over scroll containers are arbitrated per move instead.
    if (
      ignoreScrollableAncestors &&
      !isTouch &&
      element &&
      findScrollableAncestor(target, element, getScrollAxis())
    ) {
      return false;
    }

    isCancelled = false;
    intendedDirection = undefined;
    maxDisplacement = 0;
    dragStartPos = position;
    cancelBaseline = position;
    lastMovePos = position;
    startTime = getValidTimeStamp(event.timeStamp);
    lastSample = null;
    hasStationarySample = false;
    releaseVelocity = { x: 0, y: 0 };
    swipeThreshold = getOptions().swipeThreshold;
    threshold =
      typeof swipeThreshold === 'number' ? Math.max(0, swipeThreshold) : DEFAULT_SWIPE_THRESHOLD;
    delta = { x: 0, y: 0 };

    if (element) {
      elementSize = { width: element.offsetWidth, height: element.offsetHeight };
      resolveThreshold(getPrimaryDirection());
      initialTransform = getElementTransform(element);
      recordDragSample(startTime);

      if (!isTouch) {
        safelyChangePointerCapture(element, event.pointerId, 'setPointerCapture');
      }
    }

    onSwipeStart?.(event.nativeEvent);

    setSwiping(true);
    isFirstMove = true;
    updateProgress(0);
    syncDragStyles();

    return true;
  }

  // Ends an active swipe, leaving the drag styles to the caller.
  function stopSwipe(event: SwipeDismissEndEvent) {
    setSwiping(false);
    resetPendingState();
    sawPrimaryButton = false;

    const element = getOptions().elementRef.current;
    if (element && !('touches' in event)) {
      safelyChangePointerCapture(element, event.pointerId, 'releasePointerCapture');
    }
  }

  function startTouch(event: SwipeDismissStartEvent, position: Point) {
    touchAxisOwner = null;
    if (!('touches' in event)) {
      return;
    }

    const { nativeEvent } = event;
    const scrollAxis = getScrollAxis();
    const crossScrollAxis = scrollAxis === 'vertical' ? 'horizontal' : 'vertical';
    const pageRoot = ownerDocument(getOptions().elementRef.current).documentElement;
    // Scroll containers are found from the element the touch landed on, which the browser scrolls,
    // rather than the element under the point. The search stops before `body`, so the page
    // scroller never gates the gesture: the swiped element is positioned relative to the viewport,
    // and a reset like `html, body { height: 100%; overflow: auto }` makes `body` a real scroll
    // container.
    const eventTarget = getTarget(nativeEvent);

    touchStartPos = position;
    lastTouchPos = position;
    touchScrollTarget = findScrollableAncestor(eventTarget, pageRoot, scrollAxis);
    isPastScrollEdge = false;
    // `x`/`y` hand touch drags along that axis to the element, so a cross-axis value is
    // arbitrated like a native cross-axis scroller.
    touchAxisOwner =
      findScrollableAncestor(eventTarget, pageRoot, crossScrollAxis) ||
      closest(getTargetAtPoint(position, nativeEvent), AXIS_SWIPE_IGNORE_SELECTORS[crossScrollAxis])
        ? 'pending'
        : 'swipe';
  }

  /**
   * Attributes a touch over a cross-axis gesture target (a native scroll, or an element marked with
   * the cross-axis `data-base-ui-swipe-ignore` value) to the swipe axis or the cross axis.
   * Stays `pending` while neither axis has passed the slop.
   */
  function attributeTouchAxis(committedToNativeScroll: boolean) {
    // Claiming a gesture the browser has already committed to a native scroll would drag the
    // element alongside the scrolling content.
    if (committedToNativeScroll) {
      return 'native';
    }

    const deltaX = Math.abs(lastTouchPos.x - touchStartPos.x);
    const deltaY = Math.abs(lastTouchPos.y - touchStartPos.y);
    const [swipeAxisDelta, crossAxisDelta] =
      getScrollAxis() === 'vertical' ? [deltaY, deltaX] : [deltaX, deltaY];

    if (crossAxisDelta >= AXIS_LOCK_SLOP && crossAxisDelta > swipeAxisDelta + AXIS_LOCK_BIAS) {
      return 'native';
    }

    // Until either axis passes the slop, the move is left alone: on iOS, `preventDefault()` on the
    // first cancelable touchmove cancels native scrolling for the entire gesture, which would lock
    // a cross-axis scroll that only passes the slop on a later move.
    return swipeAxisDelta >= AXIS_LOCK_SLOP ? 'swipe' : 'pending';
  }

  // Feeds a touchmove into the swipe pipeline. `claimsNativeEvent` is set for moves from a
  // consumer's non-passive capture-phase listener, which can cancel the native scroll. React's
  // delegated touch listeners are passive.
  function feedTouchMove(nativeEvent: TouchEvent, claimsNativeEvent: boolean) {
    const touch = nativeEvent.touches[0];
    if (!touchAxisOwner || !touch) {
      return;
    }

    const moveX = touch.clientX - lastTouchPos.x;
    const moveY = touch.clientY - lastTouchPos.y;
    lastTouchPos = { x: touch.clientX, y: touch.clientY };

    // Leave pinch zoom and text selection adjustments on iOS Safari to the browser.
    if (nativeEvent.touches.length === 2) {
      return;
    }

    // Only a listener that can cancel the move learns from `cancelable` that the browser has
    // already committed it to a native scroll. React's passive listeners never cancel moves.
    const committedToNativeScroll = claimsNativeEvent && !nativeEvent.cancelable;

    // Attribution happens once per gesture. Re-arbitrating after the swipe axis has won would let
    // the slop checks fire mid-drag (the slop is measured from the touch origin, which is never
    // re-baselined), freezing the element and dropping `preventDefault()`.
    if (touchAxisOwner === 'pending') {
      touchAxisOwner = attributeTouchAxis(committedToNativeScroll);
    }

    if (touchAxisOwner !== 'swipe') {
      return;
    }

    const scrollTarget = touchScrollTarget;
    if (scrollTarget && !isPastScrollEdge) {
      const { directions, scrollEdgeDirections = directions } = getOptions();
      // A move committed to a native scroll can't be taken over by the swipe.
      isPastScrollEdge =
        !committedToNativeScroll &&
        scrollEdgeDirections.some(
          (direction) =>
            getDisplacement(direction, moveX, moveY) > 0 &&
            isAtSwipeStartEdge(scrollTarget, direction),
        );
    }

    const canScroll = scrollTarget && getMaxScroll(scrollTarget, getScrollAxis()) > 0;
    if (canScroll && !isPastScrollEdge) {
      return;
    }

    if (claimsNativeEvent) {
      if (nativeEvent.cancelable) {
        nativeEvent.preventDefault();
      }
      // Claim the gesture before React's delegated touch handlers see it; dispatching the move
      // through React re-rasterizes the swiped content on every frame.
      nativeEvent.stopPropagation();
    }

    // A move over a scroll container that can't scroll on the swipe axis is only blocked, so the
    // page doesn't scroll instead.
    if (!scrollTarget || canScroll) {
      handleMove({ touches: nativeEvent.touches, nativeEvent, timeStamp: nativeEvent.timeStamp });
    }
  }

  function handleStart(event: SwipeDismissStartEvent) {
    if (
      !getOptions().enabled ||
      event.defaultPrevented ||
      event.nativeEvent.defaultPrevented ||
      (!('touches' in event) && event.button !== 0)
    ) {
      return;
    }

    const position = getPrimaryPointerPosition(event);
    if (!position) {
      return;
    }

    pendingStartPos = position;
    pendingStartTime = getValidTimeStamp(event.timeStamp);
    sawPrimaryButton = !('touches' in event);
    startTouch(event, position);

    if (isAllowedToStart(position, event) && startSwipe(event, position)) {
      pendingStartPos = null;
    }
  }

  function handleMove(event: SwipeDismissMoveEvent) {
    const position = getPrimaryPointerPosition(event);
    if (!position) {
      return;
    }

    let endAfterMove = false;

    if (!('touches' in event)) {
      const hasPrimaryButton = event.buttons % 2 === 1;
      if (hasPrimaryButton) {
        sawPrimaryButton = true;
      }

      // Cancel the swipe if a non-primary button takes over the interaction.
      // This handles cases where a right-click interrupts dragging.
      if (event.buttons !== 0 && !hasPrimaryButton) {
        if (isSwiping) {
          stopSwipe(event);
          delta = { x: 0, y: 0 };
          syncDragStyles();
          updateProgress(0, { deltaX: 0, deltaY: 0, direction: undefined });
          getOptions().onCancel?.(event.nativeEvent);
        } else {
          resetPendingState();
        }
        return;
      }

      // A `buttons: 0` pointermove means the primary button was already released, so the gesture is
      // over even if no pointerup reached us. On fast trackpad flicks this trailing move is
      // dispatched just before pointerup; treat it as the release (mirroring touchend) instead of
      // cancelling and snapping the element back.
      if (event.buttons === 0 && sawPrimaryButton) {
        if (!isSwiping) {
          // The gesture never activated — discard it.
          handleEnd(event);
          return;
        }
        // This release move can itself carry the threshold-crossing displacement (and the peak
        // release velocity), so let it update the drag offset / velocity sample below, then commit
        // the release afterwards.
        endAfterMove = true;
      }
    }

    if (!isSwiping && pendingStartPos) {
      if (!('touches' in event) && (event.defaultPrevented || event.nativeEvent.defaultPrevented)) {
        resetPendingState();
        return;
      }

      if (isAllowedToStart(position, event) && startSwipe(event, position)) {
        // By default the swipe starts from the current in-bounds position without dropping
        // follow-up move displacement; this avoids jumps when entering from outside the
        // element while keeping swipe tracking responsive on the next move.
        // A swipe released by a scroll edge keeps the travel since the press so quick flicks
        // can dismiss. Without a dragged element there is nothing to jump, so a touch swipe that
        // starts on a move (for example after cross-axis attribution) keeps it too.
        const tracksDrag = getOptions().trackDrag !== false;
        if (touchAxisOwner && (touchScrollTarget || !tracksDrag)) {
          dragStartPos = pendingStartPos;
          cancelBaseline = pendingStartPos;
          lastMovePos = pendingStartPos;
          isFirstMove = false;
          // Without a dragged element only the release velocity matters, so the travel since the
          // press also keeps its duration. A dragged element decides on average velocity, which a
          // pause before the flick would dilute.
          if (!tracksDrag && pendingStartTime !== null && startTime !== null) {
            startTime = pendingStartTime;
            lastSample = { ...delta, time: pendingStartTime };
          }
        }
        pendingStartPos = null;
      }
    }

    const previousPos = lastMovePos ?? position;
    lastMovePos = position;

    if (getOptions().enabled && isSwiping) {
      dragTo(event, position, {
        x: position.x - previousPos.x,
        y: position.y - previousPos.y,
      });
    }

    // `endAfterMove` is only set in the non-touch branch above; the `'touches'` guard re-narrows the
    // event type.
    if (endAfterMove && !('touches' in event)) {
      handleEnd(event);
    }
  }

  function dragTo(event: SwipeDismissMoveEvent, position: Point, movement: Point) {
    const { directions, trackDrag = true } = getOptions();
    const time = getValidTimeStamp(event.timeStamp);

    if (!('touches' in event)) {
      // Prevent text selection on Safari
      event.preventDefault();
    }

    // Reset the drag origin to the first move's position to absorb the gap between the press and
    // the first move event — notably on iOS touch, where the first `touchmove` arrives already
    // offset from the `touchstart` — which would otherwise make the dragged element jump. This
    // only matters when an element follows the pointer; when `trackDrag` is false (e.g. the
    // swipe-area, which only opens the drawer) keep the original press position so a quick flick
    // still registers: on a low-refresh-rate display the whole travel can land in this single
    // first move, and discarding it would drop the gesture.
    if (isFirstMove && trackDrag) {
      dragStartPos = position;
      startTime = time ?? startTime;
      lastSample = null;
      hasStationarySample = false;
    }
    isFirstMove = false;

    cancelBaseline = updateSwipeCancelBaseline(cancelBaseline, position, movement);

    const deltaX = position.x - dragStartPos.x;
    const deltaY = position.y - dragStartPos.y;

    if (!intendedDirection) {
      let candidate: SwipeDirection;
      if (Math.abs(deltaX) >= Math.abs(deltaY)) {
        candidate = deltaX > 0 ? 'right' : 'left';
      } else {
        candidate = deltaY > 0 ? 'down' : 'up';
      }
      if (directions.includes(candidate)) {
        intendedDirection = candidate;
        maxDisplacement = getDisplacement(candidate, deltaX, deltaY);
        resolveThreshold(candidate);
      }
    } else {
      const displacement = getDisplacement(
        intendedDirection,
        position.x - cancelBaseline.x,
        position.y - cancelBaseline.y,
      );
      if (displacement > threshold) {
        isCancelled = false;
      } else if (shouldCancelReverseSwipe(directions, maxDisplacement, displacement)) {
        // Mark that a change-of-mind has occurred
        isCancelled = true;
      }
    }

    const damped = applyDirectionalDamping(deltaX, deltaY, directions);
    const previousDelta = delta;
    delta = {
      x: directions.some(isHorizontal) ? damped.x : 0,
      y: directions.every(isHorizontal) ? 0 : damped.y,
    };

    // Only rewrite drag styles when the drag offset actually changed. `syncDragStyles` writes the
    // raw (undamped) frozen transform and movement vars, relying on the consumer's `onProgress`
    // to overwrite them with damped styles — but `updateProgress` dedupes unchanged
    // deltas and skips `onProgress`. A move that doesn't change the offset (e.g. the cursor
    // pinned at a screen edge during an off-screen drag, jittering only on the ignored axis)
    // would otherwise reinstate the raw styles with no correction, jumping the element to the
    // undamped position.
    if (delta.x !== previousDelta.x || delta.y !== previousDelta.y) {
      syncDragStyles();
    }
    recordDragSample(time);

    let progress = 0;
    const progressDirection = getPrimaryDirection() ?? intendedDirection;
    if (progressDirection) {
      const size =
        elementSize[isHorizontal(progressDirection) ? 'width' : 'height'] *
        (initialTransform.scale || 1);
      const displacement = getDisplacement(progressDirection, delta.x, delta.y);
      if (size > 0 && displacement > 0) {
        progress = Math.min(displacement / size, 1);
      }
    }

    updateProgress(progress, getProgressDetails());
  }

  function handleEnd(event: SwipeDismissEndEvent) {
    const { enabled, directions, onRelease, onDismiss } = getOptions();
    if (!enabled) {
      return;
    }

    const progressDetails = getProgressDetails();

    if (!isSwiping) {
      resetPendingState();
      updateProgress(0, progressDetails);
      return;
    }

    stopSwipe(event);

    const { deltaX, deltaY, direction } = progressDetails;
    const endTime = getValidTimeStamp(event.timeStamp);
    const durationMs =
      startTime !== null && endTime !== null && endTime > startTime
        ? Math.max(endTime - startTime, MIN_VELOCITY_DURATION_MS)
        : Infinity;

    // The last sample already holds the released offset, so only its age matters here.
    if (lastSample && endTime !== null && endTime - lastSample.time > MAX_RELEASE_VELOCITY_AGE_MS) {
      releaseVelocity = { x: 0, y: 0 };
    }

    let dismissDirection = onRelease?.({
      event: event.nativeEvent,
      direction,
      deltaX,
      deltaY,
      velocityX: deltaX / durationMs,
      velocityY: deltaY / durationMs,
      releaseVelocityX: releaseVelocity.x,
      releaseVelocityY: releaseVelocity.y,
    });
    if (dismissDirection === undefined && !isCancelled) {
      dismissDirection = getDismissDirection(directions, deltaX, deltaY, threshold);
    }

    if (dismissDirection) {
      syncDragStyles();
      onDismiss?.(event.nativeEvent, { direction: dismissDirection });
    } else {
      delta = { x: 0, y: 0 };
      syncDragStyles();
      updateProgress(0, progressDetails);
    }
  }

  return {
    reset,
    pointerProps: {
      onPointerDown: ignoreTouchPointer(handleStart),
      onPointerMove: ignoreTouchPointer(handleMove),
      onPointerUp: ignoreTouchPointer(handleEnd),
      onPointerCancel: ignoreTouchPointer(handleEnd),
    },
    touchProps: {
      onTouchStart: handleStart,
      onTouchMove(event: React.TouchEvent) {
        feedTouchMove(event.nativeEvent, false);
      },
      onTouchEnd: handleEnd,
      onTouchCancel: handleEnd,
    },

    // Feeds a native touchmove into the swipe pipeline. Used by consumers that claim the gesture
    // in a capture-phase listener and stop it from reaching React's delegated touch handlers.
    moveNative(nativeEvent: TouchEvent) {
      feedTouchMove(nativeEvent, true);
    },

    // Reads the live gesture rather than the lagging `swiping` state, to match the imperative
    // writer. Otherwise a render that commits before the state flushes strips the transform it just
    // wrote, flashing the popup to its resting position for a frame.
    getDragStyles(movementCssVars: UseSwipeDismissOptions['movementCssVars']) {
      return {
        // Left out at rest, so they don't override the styles a consumer spreads these over.
        ...((isSwiping || delta.x !== 0 || delta.y !== 0) && {
          transition: isSwiping ? 'none' : undefined,
          // While swiping, freeze the element at its current visual transform so it doesn't snap to
          // the end position.
          transform: isSwiping ? getDragTransform() : undefined,
        }),
        [movementCssVars.x]: `${delta.x}px`,
        [movementCssVars.y]: `${delta.y}px`,
      } as React.CSSProperties;
    },
  };
}

function isHorizontal(direction: SwipeDirection) {
  return direction === 'left' || direction === 'right';
}

// Touch input is handled through touch events instead.
function ignoreTouchPointer(handler: (event: React.PointerEvent) => void) {
  return (event: React.PointerEvent) => {
    if (event.pointerType !== 'touch') {
      handler(event);
    }
  };
}

function getPrimaryPointerPosition(event: SwipeDismissStartEvent | SwipeDismissMoveEvent) {
  const point = 'touches' in event ? event.touches[0] : event;
  return point ? { x: point.clientX, y: point.clientY } : null;
}

export interface UseSwipeDismissState {}

export interface UseSwipeDismissDetails {
  nativeEvent: PointerEvent | TouchEvent;
  direction: SwipeDirection | undefined;
}

export type UseSwipeDismissProgressDetails = SwipeProgressDetailsInternal;

export interface UseSwipeDismissOptions {
  enabled: boolean;
  directions: SwipeDirection[];
  elementRef: React.RefObject<HTMLElement | null>;
  movementCssVars: { x: string; y: string };
  /**
   * The minimum distance (in pixels) the pointer must travel from the initial swipe point
   * before the gesture is considered a dismiss.
   * @default 40
   */
  swipeThreshold?:
    number | ((details: { element: HTMLElement; direction: SwipeDirection }) => number) | undefined;
  /**
   * If provided, swiping will only begin once this returns true.
   * The predicate is evaluated on start and on subsequent move events while the pointer is down.
   */
  canStart?:
    ((position: { x: number; y: number }, details: UseSwipeDismissDetails) => boolean) | undefined;
  /**
   * If true, a mouse or pen swipe won't start when the gesture begins within a scrollable element.
   * Touch gestures over scroll containers are always arbitrated per gesture (see
   * `scrollEdgeDirections`).
   * @default false
   */
  ignoreScrollableAncestors?: boolean | undefined;
  /**
   * If false, touch interactions can start swiping on interactive elements
   * that are ignored during pointer swipes.
   * @default true
   */
  ignoreSelectorWhenTouch?: boolean | undefined;
  /**
   * Whether to apply drag transform and movement styles to the element imperatively during a swipe.
   * Disable for event-only usage where the consumer drives styling itself.
   * @default true
   */
  trackDrag?: boolean | undefined;
  /**
   * The directions a touch swipe may take over from a scroll container once it reaches the
   * matching scroll edge. Other directions leave touches over scroll containers to native scrolling.
   * @default directions
   */
  scrollEdgeDirections?: SwipeDirection[] | undefined;
  onSwipeStart?: ((event: PointerEvent | TouchEvent) => void) | undefined;
  onProgress?: ((progress: number, details?: UseSwipeDismissProgressDetails) => void) | undefined;
  onCancel?: ((event: PointerEvent | TouchEvent) => void) | undefined;
  /**
   * Called when the swipe interaction starts or ends.
   */
  onSwipingChange?: ((swiping: boolean) => void) | undefined;
  /**
   * Called when the swipe interaction ends. Returning a direction dismisses in that direction and
   * `false` settles the element back; both override the default dismissal behavior. Returning
   * `undefined` dismisses when the swipe passes `swipeThreshold`.
   */
  onRelease?:
    | ((details: {
        event: PointerEvent | TouchEvent;
        direction: SwipeDirection | undefined;
        deltaX: number;
        deltaY: number;
        velocityX: number;
        velocityY: number;
        releaseVelocityX: number;
        releaseVelocityY: number;
      }) => SwipeDirection | false | undefined)
    | undefined;
  onDismiss?:
    | ((event: PointerEvent | TouchEvent, details: { direction: SwipeDirection }) => void)
    | undefined;
}

export interface UseSwipeDismissReturnValue {
  swiping: boolean;
  pointerProps: {
    onPointerDown?: ((event: React.PointerEvent) => void) | undefined;
    onPointerMove?: ((event: React.PointerEvent) => void) | undefined;
    onPointerUp?: ((event: React.PointerEvent) => void) | undefined;
    onPointerCancel?: ((event: React.PointerEvent) => void) | undefined;
  };
  touchProps: {
    onTouchStart?: ((event: React.TouchEvent) => void) | undefined;
    onTouchMove?: ((event: React.TouchEvent) => void) | undefined;
    onTouchEnd?: ((event: React.TouchEvent) => void) | undefined;
    onTouchCancel?: ((event: React.TouchEvent) => void) | undefined;
  };
  moveNative: (nativeEvent: TouchEvent) => void;
  getDragStyles: () => React.CSSProperties;
  reset: () => void;
}

function getMaxScroll(scrollTarget: HTMLElement, axis: ScrollAxis) {
  return axis === 'vertical'
    ? getMaxScrollOffset(scrollTarget.scrollHeight, scrollTarget.clientHeight)
    : getMaxScrollOffset(scrollTarget.scrollWidth, scrollTarget.clientWidth);
}

// A swipe toward `down`/`right` leaves a scroll container from its start edge, `up`/`left` from its
// end edge.
function isAtSwipeStartEdge(scrollTarget: HTMLElement, direction: SwipeDirection): boolean {
  if (direction === 'down' || direction === 'up') {
    return direction === 'down'
      ? scrollTarget.scrollTop <= 0
      : scrollTarget.scrollTop >= getMaxScroll(scrollTarget, 'vertical');
  }

  const { scrollLeft } = scrollTarget;
  const max = getMaxScroll(scrollTarget, 'horizontal');
  const style = ownerWindow(scrollTarget).getComputedStyle(scrollTarget);
  const reversed = style.flexDirection === 'row-reverse' && style.display.includes('flex');
  const originOnRight = (style.direction === 'rtl') !== reversed;
  const offset = originOnRight ? -scrollLeft : scrollLeft;
  // At fractional zoom, the far edge can fall just under 2px short of the rounded range.
  // Round up before allowing 1px of error, but never count the origin as the far edge.
  return direction === (originOnRight ? 'left' : 'right')
    ? offset <= 0
    : offset > 0 && max - Math.ceil(offset) <= SCROLL_EDGE_TOLERANCE_PX;
}
