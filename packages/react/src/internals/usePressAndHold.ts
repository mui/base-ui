'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { NOOP } from '@base-ui/utils/empty';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { Timeout } from '@base-ui/utils/useTimeout';
import { Interval } from '@base-ui/utils/useInterval';
import { useRefWithInit } from '@base-ui/utils/useRefWithInit';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ownerWindow } from '@base-ui/utils/owner';

const DEFAULT_TICK_DELAY = 60;
const DEFAULT_START_DELAY = 400;
const DEFAULT_SCROLL_DISTANCE = 8;
const TOUCH_TIMEOUT = 50;
const MAX_POINTER_MOVES_AFTER_TOUCH = 3;

// Treat pen as touch-like to avoid forcing the software keyboard on stylus taps.
// Linux Chrome may emit "pen" historically for mouse usage due to a bug, but the touch path
// still works with minor behavioral differences.
export function isTouchLikePointerType(pointerType: string) {
  return pointerType === 'touch' || pointerType === 'pen';
}

export interface UsePressAndHoldParameters {
  disabled: boolean;
  /**
   * Called on each tick during a hold. Return `false` to stop the auto-change sequence.
   */
  tick: (triggerEvent?: Event) => boolean;
  /**
   * Called when the hold ends via the global `pointerup` or `pointercancel` event.
   */
  onStop?: ((nativeEvent: PointerEvent) => void) | undefined;
  /**
   * Interval between ticks once the hold is active.
   * @default 60
   */
  tickDelay?: number | undefined;
  /**
   * Delay before the repeating ticks start after the initial hold.
   * @default 400
   */
  startDelay?: number | undefined;
  /**
   * Pointer movement distance (px) that cancels the hold and is treated as scrolling.
   * @default 8
   */
  scrollDistance?: number | undefined;
  /**
   * Ref to the anchor element used to resolve `ownerWindow`.
   */
  elementRef: React.RefObject<HTMLElement | null>;
}

export interface UsePressAndHoldReturnValue {
  pointerHandlers: {
    onTouchStart: React.TouchEventHandler<HTMLElement>;
    onTouchEnd: React.TouchEventHandler<HTMLElement>;
    onPointerDown: React.PointerEventHandler<HTMLElement>;
    onPointerUp: React.PointerEventHandler<HTMLElement>;
    onPointerCancel: React.PointerEventHandler<HTMLElement>;
    onPointerMove: React.PointerEventHandler<HTMLElement>;
    onMouseEnter: React.MouseEventHandler<HTMLElement>;
    onMouseLeave: React.MouseEventHandler<HTMLElement>;
    onMouseUp: React.MouseEventHandler<HTMLElement>;
  };
  /**
   * Returns `true` if the `onClick` handler should be skipped.
   * Use this in the element's `onClick` to prevent double-firing on mouse clicks
   * (already handled by `onPointerDown`) and to suppress the synthesized click
   * that browsers fire after a touch hold.
   */
  shouldSkipClick: (event: React.MouseEvent) => boolean;
}

function createPressAndHold(getParams: () => UsePressAndHoldParameters) {
  const startTickTimeout = new Timeout();
  const tickInterval = new Interval();
  const intentionalTouchCheckTimeout = new Timeout();

  let isPressed = false;
  let isTouchingButton = false;
  let ignoreClick = false;
  let pointerType = '';

  // Whether the element got a pointer press that can still end with a click.
  let isClickPending = false;
  // Whether the element got the `pointerup` of that press. The element's own handler sees it from
  // inside its root, unlike a window listener when the element is in a closed shadow root.
  let isReleasedOnElement = false;

  let movesAfterTouch = 0;
  let downX = 0;
  let downY = 0;

  let unsubscribeFromContextMenu = NOOP;
  let unsubscribeFromRelease = NOOP;

  function stop() {
    intentionalTouchCheckTimeout.clear();
    startTickTimeout.clear();
    tickInterval.clear();
    unsubscribeFromContextMenu();
    movesAfterTouch = 0;
  }

  function start(triggerEvent: Event) {
    stop();

    const {
      elementRef,
      tick,
      onStop,
      tickDelay = DEFAULT_TICK_DELAY,
      startDelay = DEFAULT_START_DELAY,
    } = getParams();

    const element = elementRef.current;
    if (!element) {
      return;
    }

    const win = ownerWindow(element);

    // The browser cancels the pointer instead of releasing it when it takes over a touch, such as
    // for a system gesture.
    function handleRelease(event: PointerEvent) {
      unsubscribeFromRelease();
      isPressed = false;
      // A press released out of the element has no click.
      if (!isReleasedOnElement) {
        isClickPending = false;
      }
      stop();
      onStop?.(event);
    }

    // A global context menu listener is necessary to prevent the context menu from
    // appearing when the touch is slightly outside of the element's hit area.
    unsubscribeFromContextMenu = addEventListener(win, 'contextmenu', (event) => {
      event.preventDefault();
    });

    // The release listeners stay registered through `stop` so a hold that auto-stops at
    // a boundary (a repeat tick returning `false`) still fires `onStop` on release. Replace any
    // existing ones first so a mouseleave/mouseenter cycle during a hold doesn't stack listeners
    // (which would otherwise fire `onStop` more than once on release).
    unsubscribeFromRelease();
    unsubscribeFromRelease = mergeCleanups(
      addEventListener(win, 'pointerup', handleRelease, { once: true }),
      addEventListener(win, 'pointercancel', handleRelease, { once: true }),
    );

    function tickOrStop() {
      const shouldContinue = tick(triggerEvent);

      if (!shouldContinue) {
        stop();
      }

      return shouldContinue;
    }

    if (tickOrStop()) {
      startTickTimeout.start(startDelay, () => tickInterval.start(tickDelay, tickOrStop));
    }
  }

  function stopUnlessTouching() {
    if (!isTouchingButton) {
      stop();
    }
  }

  // Ensure we mark the press as released for touch flows even if auto-change never started, so the
  // delayed auto-change check won't start after a quick tap or a canceled touch.
  function releaseTouch(event: React.PointerEvent) {
    if (isTouchLikePointerType(event.pointerType)) {
      isPressed = false;
    }
  }

  const pointerHandlers: UsePressAndHoldReturnValue['pointerHandlers'] = {
    onTouchStart() {
      isTouchingButton = true;
    },
    onTouchEnd() {
      isTouchingButton = false;
    },
    onPointerDown(event) {
      isClickPending = true;
      isReleasedOnElement = false;

      if (event.defaultPrevented || event.button || getParams().disabled) {
        return;
      }

      pointerType = event.pointerType;
      ignoreClick = false;
      isPressed = true;
      downX = event.clientX;
      downY = event.clientY;

      const { nativeEvent } = event;

      if (!isTouchLikePointerType(pointerType)) {
        event.preventDefault();
        start(nativeEvent);
        return;
      }

      // Check if the pointerdown was intentional and not the result of a scroll or
      // pinch-zoom. In that case, we don't want to start the auto-change sequence.
      intentionalTouchCheckTimeout.start(TOUCH_TIMEOUT, () => {
        // Only start auto-change if the touch is still pressed (prevents races
        // with pointerup occurring before the timeout fires on quick taps).
        if (isPressed && movesAfterTouch < MAX_POINTER_MOVES_AFTER_TOUCH) {
          start(nativeEvent);
          ignoreClick = true; // synthesized click after hold should be ignored
        } else {
          // No auto-change (simple tap or scroll gesture): `ignoreClick` is still `false`
          // from this pointerdown, so the click handler performs a single action.
          stop();
        }
      });
    },
    onPointerUp(event) {
      releaseTouch(event);
      isReleasedOnElement = true;
    },
    onPointerCancel(event) {
      releaseTouch(event);
      // A canceled press has no click.
      isClickPending = false;
    },
    onPointerMove(event) {
      const { disabled, scrollDistance = DEFAULT_SCROLL_DISTANCE } = getParams();

      if (disabled || !isTouchLikePointerType(event.pointerType) || !isPressed) {
        return;
      }

      movesAfterTouch += 1;

      if ((downX - event.clientX) ** 2 + (downY - event.clientY) ** 2 > scrollDistance ** 2) {
        stop();
      }
    },
    onMouseEnter(event) {
      if (
        !event.defaultPrevented &&
        !getParams().disabled &&
        isPressed &&
        !isTouchingButton &&
        !isTouchLikePointerType(pointerType)
      ) {
        start(event.nativeEvent);
      }
    },
    onMouseLeave: stopUnlessTouching,
    // Local fallback for the window `pointerup` listener, which an ancestor can stop from
    // reaching the window by calling `stopPropagation`.
    onMouseUp: stopUnlessTouching,
  };

  function shouldSkipClick(event: React.MouseEvent) {
    if (event.defaultPrevented) {
      return true;
    }

    const isPressClick = isClickPending;
    isClickPending = false;

    // The keyboard and assistive technology click without a press before, so `ignoreClick` can
    // still hold the result of the last touch.
    if (event.detail === 0) {
      return false;
    }

    // NVDA in Firefox also clicks without a press, but with the `detail` of a mouse. A label that
    // wraps the element forwards its own click the same way, except that the click keeps the type
    // of the pointer that pressed the label.
    if (!isPressClick) {
      return Boolean((event.nativeEvent as PointerEvent).pointerType);
    }

    return isTouchLikePointerType(pointerType) ? ignoreClick : true;
  }

  function reset() {
    isPressed = false;
    isTouchingButton = false;
    pointerType = '';
    stop();
  }

  function release() {
    stop();
    unsubscribeFromRelease();
  }

  return [{ pointerHandlers, shouldSkipClick }, reset, release] as const;
}

/**
 * Adds press-and-hold behavior to a button element.
 * On pointer down, performs one action immediately, then after a delay starts
 * continuous repeated actions at a fixed interval. Handles mouse, touch, and pen
 * inputs correctly, including Android-specific quirks.
 */
export function usePressAndHold(params: UsePressAndHoldParameters): UsePressAndHoldReturnValue {
  const { disabled } = params;

  const getParams = useStableCallback(() => params);
  const [pressAndHold, reset, release] = useRefWithInit(() =>
    createPressAndHold(getParams),
  ).current;

  React.useEffect(() => release, [release]);

  React.useEffect(() => {
    if (disabled) {
      reset();
    }
  }, [disabled, reset]);

  return pressAndHold;
}
