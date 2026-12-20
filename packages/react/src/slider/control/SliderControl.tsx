'use client';
import * as React from 'react';
import { isElement } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { areArraysEqual } from '@base-ui/utils/areArraysEqual';
import { clamp } from '@base-ui/utils/clamp';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import type { Coords } from '@floating-ui/react-dom';
import type { BaseUIComponentProps } from '../../internals/types';
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useRenderElement } from '../../internals/useRenderElement';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { useSliderRootContext } from '../root/SliderRootContext';
import { sliderStateAttributesMapping } from '../root/stateAttributesMapping';
import type { SliderRootState } from '../root/SliderRoot';
import { isTouchLikePointerType } from '../../internals/usePressAndHold';
import { getDraggedRange } from '../utils/getDraggedRange';
import { getMidpoint } from '../utils/getMidpoint';
import { roundValueToStep } from '../utils/roundValueToStep';
import { validateMinimumDistance } from '../utils/validateMinimumDistance';
import { resolveThumbCollision } from '../utils/resolveThumbCollision';
import type { ResolveThumbCollisionResult } from '../utils/resolveThumbCollision';

const INTENTIONAL_DRAG_COUNT_THRESHOLD = 2;
// A press between the thumbs that moves less than this along the axis is a tap.
const RANGE_DRAG_THRESHOLD_PX = 4;

interface RangeDrag {
  // The unsnapped value at the press. Moves are measured from it, so snapping can't build up.
  startValue: number;
  startRange: [number, number];
  // The last range sent to `onValueChange`. A controlled parent may not have applied it yet.
  lastRange: readonly number[];
  // The press position. Null once the pointer moves past the tap threshold.
  tapCoords: Coords | null;
}

// Whether a press lands on a thumb, for deciding between a thumb press and a range drag.
// Uses each thumb's own box, so the thumb's styled size decides what grabs it. A larger touch
// area drawn outside the box, like a pseudo-element, doesn't count, so short ranges stay draggable.
function isOnThumb(thumbElements: readonly (HTMLElement | null)[], fingerCoords: Coords) {
  return thumbElements.some((thumbEl) => {
    if (!isElement(thumbEl)) {
      return false;
    }

    const { left, right, top, bottom } = thumbEl.getBoundingClientRect();

    return (
      fingerCoords.x >= left &&
      fingerCoords.x <= right &&
      fingerCoords.y >= top &&
      fingerCoords.y <= bottom
    );
  });
}

// The border plus padding on one side of the control, or 0 where it can't be read.
function getControlOffset(
  styles: CSSStyleDeclaration | null,
  side: 'InlineStart' | 'InlineEnd' | 'Top' | 'Bottom',
) {
  return styles
    ? (parseFloat(styles[`border${side}Width`]) || 0) + (parseFloat(styles[`padding${side}`]) || 0)
    : 0;
}

function getFingerCoords(
  event: TouchEvent | PointerEvent | React.PointerEvent,
  touchIdRef: React.RefObject<number | null>,
): Coords | null {
  // The event is TouchEvent
  if (touchIdRef.current != null && (event as TouchEvent).changedTouches) {
    const touchEvent = event as TouchEvent;
    for (let i = 0; i < touchEvent.changedTouches.length; i += 1) {
      const touch = touchEvent.changedTouches[i];
      if (touch.identifier === touchIdRef.current) {
        return { x: touch.clientX, y: touch.clientY };
      }
    }

    return null;
  }

  // The event is PointerEvent
  return { x: (event as PointerEvent).clientX, y: (event as PointerEvent).clientY };
}

/**
 * The clickable, interactive part of the slider.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Slider](https://base-ui.com/react/components/slider)
 */
export const SliderControl = React.forwardRef(function SliderControl(
  componentProps: SliderControl.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render: renderProp, className, style, ...elementProps } = componentProps;

  const {
    draggableRange,
    inset,
    isArrayValue,
    lastChangeReasonRef,
    onValueCommitted,
    pressedThumbCenterOffsetRef,
    pressedThumbIndexRef,
    registerFieldControlRef,
    renderBeforeHydration,
    setActive,
    setDragging,
    setRangeDragging,
    setValue,
    state,
    thumbCollisionBehavior,
    thumbRefs,
  } = useSliderRootContext();
  const { disabled, dragging, max, min, minStepsBetweenValues, orientation, step, values } = state;

  const direction = useDirection();
  const range = values.length > 1;
  const vertical = orientation === 'vertical';

  const controlRef = React.useRef<HTMLElement>(null);
  const stylesRef = React.useRef<CSSStyleDeclaration>(null);
  const setStylesRef = useStableCallback((element: HTMLElement | null) => {
    if (element && stylesRef.current == null) {
      stylesRef.current = ownerWindow(element).getComputedStyle(element);
    }
  });

  // A number that uniquely identifies the current finger in the touch session.
  const touchIdRef = React.useRef<number>(null);
  // The number of touch/pointermove events that have fired.
  const moveCountRef = React.useRef(0);
  // The offset amount to each side of the control for inset sliders.
  // This value should be equal to the radius or half the width/height of the thumb.
  const insetThumbOffsetRef = React.useRef(0);
  const currentInteractionValueRef = React.useRef<number | number[] | null>(null);
  // The values when the current drag interaction started.
  const pressedValuesRef = React.useRef<readonly number[] | null>(null);
  // Whether `pointerdown` started the current gesture, so the `touchstart` that follows it
  // doesn't restart it.
  const pointerGestureRef = React.useRef(false);
  const latestValuesRef = useValueAsRef(values);
  // The range drag that the current press started, if any.
  const rangeDragRef = React.useRef<RangeDrag | null>(null);

  function getThumbInput(el: Element | null | undefined) {
    return el?.querySelector<HTMLInputElement>('input[type="range"]');
  }

  function updatePressedThumb(nextIndex: number) {
    pressedThumbIndexRef.current = nextIndex;
    if (!thumbRefs.current[nextIndex]) {
      pressedThumbCenterOffsetRef.current = null;
    }
  }

  function resetPressedThumb() {
    pressedThumbIndexRef.current = -1;
    pressedThumbCenterOffsetRef.current = null;
  }

  function isTargetDisabledThumb(target: EventTarget | null) {
    return (
      isElement(target) &&
      thumbRefs.current.some(
        (thumbEl) => contains(thumbEl, target) && getThumbInput(thumbEl)?.disabled === true,
      )
    );
  }

  // The value at a position on the slider's axis, before clamping and snapping,
  // so it can be beyond `min` or `max`.
  function getRawValueAtFinger(fingerPosition: number) {
    const control = controlRef.current;

    if (!control) {
      return null;
    }

    const { width, height, bottom, left, right } = control.getBoundingClientRect();

    const styles = stylesRef.current;
    const offsetStart = getControlOffset(styles, vertical ? 'Top' : 'InlineStart');
    const offsetEnd = getControlOffset(styles, vertical ? 'Bottom' : 'InlineEnd');
    const insetThumbOffset = insetThumbOffsetRef.current;
    const controlSize =
      (vertical ? height : width) - offsetStart - offsetEnd - insetThumbOffset * 2;

    const valueSize = vertical
      ? bottom - fingerPosition - offsetEnd
      : (direction === 'rtl' ? right - fingerPosition : fingerPosition - left) - offsetStart;
    // the value at the finger origin scaled down to the range [0, 1] of the control
    const valueRescaled = (valueSize - insetThumbOffset) / controlSize;

    return (max - min) * valueRescaled + min;
  }

  function getFingerState(fingerCoords: Coords): ResolveThumbCollisionResult | null {
    const thumbIndex = pressedThumbIndexRef.current;

    if (thumbIndex < 0 || thumbIndex >= values.length) {
      if (thumbIndex >= values.length) {
        currentInteractionValueRef.current = null;
      }
      return null;
    }

    const rawValue = getRawValueAtFinger(
      fingerCoords[vertical ? 'y' : 'x'] - (pressedThumbCenterOffsetRef.current ?? 0),
    );

    if (rawValue == null) {
      return null;
    }

    const roundedValue = roundValueToStep(clamp(rawValue, min, max), step, min);
    const newValue = clamp(roundedValue, min, max);

    if (!range) {
      return { value: isArrayValue ? [newValue] : newValue, thumbIndex, didSwap: false };
    }

    return resolveThumbCollision(
      thumbCollisionBehavior,
      values,
      latestValuesRef.current,
      pressedValuesRef.current,
      thumbIndex,
      newValue,
      min,
      max,
      step,
      minStepsBetweenValues,
    );
  }

  // Edge-aligned thumbs are inset by half their size at each end of the control.
  // Measures the given thumb to keep the offset that `getRawValueAtFinger` subtracts up to date.
  function updateInsetThumbOffset(thumbIndex: number) {
    if (inset) {
      const thumbEl = thumbRefs.current[thumbIndex];
      if (isElement(thumbEl)) {
        insetThumbOffsetRef.current =
          thumbEl.getBoundingClientRect()[vertical ? 'height' : 'width'] / 2;
      }
    }
  }

  // Resolves the thumb the press targets, then returns the finger state for it.
  function startPressing(fingerCoords: Coords) {
    pressedValuesRef.current = range ? values.slice() : null;
    currentInteractionValueRef.current = null;
    latestValuesRef.current = values;

    const pressedThumbIndex = pressedThumbIndexRef.current;
    let closestThumbIndex = pressedThumbIndex;

    if (pressedThumbIndex > -1 && pressedThumbIndex < values.length) {
      // `values` is sorted and clamped, so a previous thumb at `max` means this one is too.
      while (closestThumbIndex > 0 && values[closestThumbIndex - 1] === max) {
        closestThumbIndex -= 1;
      }
    } else {
      // pressed on control
      const axis = !vertical ? 'x' : 'y';
      let minDistance: number | undefined;

      closestThumbIndex = -1;

      for (let i = 0; i < thumbRefs.current.length; i += 1) {
        const thumbEl = thumbRefs.current[i];
        if (isElement(thumbEl) && !getThumbInput(thumbEl)?.disabled) {
          const distance = Math.abs(fingerCoords[axis] - getMidpoint(thumbEl, vertical));

          if (minDistance === undefined || distance <= minDistance) {
            closestThumbIndex = i;
            minDistance = distance;
          }
        }
      }
    }

    if (closestThumbIndex > -1 && closestThumbIndex !== pressedThumbIndex) {
      updatePressedThumb(closestThumbIndex);
    }

    updateInsetThumbOffset(closestThumbIndex);

    return getFingerState(fingerCoords);
  }

  // Starts a range drag if `draggableRange` applies, no thumb is disabled, and the press lands
  // between the thumbs but not on one. Saves the press value, range and position, and returns
  // whether it started. The value doesn't change until the pointer moves or is released.
  function startRangeDrag(fingerCoords: Coords) {
    // A previous gesture may have ended without a release event.
    rangeDragRef.current = null;

    if (!draggableRange || thumbRefs.current.some((thumbEl) => getThumbInput(thumbEl)?.disabled)) {
      return false;
    }

    updateInsetThumbOffset(0);

    // The unsnapped value makes the draggable area end at the thumbs, even with coarse steps.
    const rawValue = getRawValueAtFinger(fingerCoords[vertical ? 'y' : 'x']);

    if (
      rawValue == null ||
      rawValue <= values[0] ||
      rawValue >= values[1] ||
      isOnThumb(thumbRefs.current, fingerCoords)
    ) {
      return false;
    }

    // The pressed thumb's own `pointerdown` may have set these.
    resetPressedThumb();
    pressedValuesRef.current = null;
    currentInteractionValueRef.current = null;
    const startRange: [number, number] = [values[0], values[1]];
    rangeDragRef.current = {
      startValue: rawValue,
      startRange,
      lastRange: startRange,
      tapCoords: fingerCoords,
    };

    return true;
  }

  // Whether the range drag can still end as a tap: the pointer has stayed within the threshold
  // of the press along the slider's axis since it started.
  function isPendingTap(
    rangeDrag: RangeDrag,
    fingerCoords: Coords,
  ): rangeDrag is RangeDrag & { tapCoords: Coords } {
    const axis = vertical ? 'y' : 'x';
    return (
      rangeDrag.tapCoords != null &&
      Math.abs(fingerCoords[axis] - rangeDrag.tapCoords[axis]) <= RANGE_DRAG_THRESHOLD_PX
    );
  }

  // Moves the range by the distance from the press, snapped to steps and kept within bounds,
  // once the pointer has passed the tap threshold. Reports both thumbs as active (index -1).
  function moveRange(
    rangeDrag: RangeDrag,
    fingerCoords: Coords,
    nativeEvent: TouchEvent | PointerEvent,
  ) {
    if (isPendingTap(rangeDrag, fingerCoords)) {
      return;
    }

    if (rangeDrag.tapCoords != null) {
      // No longer a tap, even if snapping keeps the range in place, so show drag feedback now.
      rangeDrag.tapCoords = null;
      setDragging(true);
      setRangeDragging(true);
    }

    const rawValue = getRawValueAtFinger(fingerCoords[vertical ? 'y' : 'x']);

    if (rawValue == null) {
      return;
    }

    const nextRange = getDraggedRange(
      rangeDrag.startRange,
      rawValue - rangeDrag.startValue,
      min,
      max,
      step,
    );

    // Report each range once, even if a controlled parent hasn't applied the last one yet.
    if (areArraysEqual(nextRange, rangeDrag.lastRange)) {
      return;
    }

    rangeDrag.lastRange = nextRange;

    const applied = setValue(
      nextRange,
      createChangeEventDetails(REASONS.drag, nativeEvent, undefined, { activeThumbIndex: -1 }),
    );

    if (applied) {
      currentInteractionValueRef.current = nextRange;
    }
  }

  function focusThumb(thumbIndex: number) {
    getThumbInput(thumbRefs.current[thumbIndex])?.focus({
      preventScroll: true,
      // Prevent pointer-driven focus rings in browsers that support this option.
      // Supported in Chrome from 144+.
      focusVisible: false,
    });
  }

  function setValueFromPointer(
    finger: ResolveThumbCollisionResult,
    reason: typeof REASONS.trackPress | typeof REASONS.drag,
    nativeEvent: TouchEvent | PointerEvent,
  ) {
    const applied = setValue(
      finger.value,
      createChangeEventDetails(reason, nativeEvent, undefined, {
        activeThumbIndex: finger.thumbIndex,
      }),
    );

    if (applied) {
      currentInteractionValueRef.current = finger.value;
      latestValuesRef.current = Array.isArray(finger.value) ? finger.value : [finger.value];

      // Only track and focus the swapped thumb once the change is actually applied so a
      // canceled swap doesn't leak the new index into subsequent moves.
      if (finger.didSwap) {
        updatePressedThumb(finger.thumbIndex);
        focusThumb(finger.thumbIndex);
      }
    }
  }

  const handleTouchMove = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
    const fingerCoords = getFingerCoords(nativeEvent, touchIdRef);

    if (fingerCoords == null) {
      return;
    }

    moveCountRef.current += 1;

    // Cancel move in case some other element consumed a pointerup event and it was not fired.
    if (nativeEvent.type === 'pointermove' && (nativeEvent as PointerEvent).buttons === 0) {
      // eslint-disable-next-line @typescript-eslint/no-use-before-define
      handleTouchEnd(nativeEvent);
      return;
    }

    if (rangeDragRef.current) {
      moveRange(rangeDragRef.current, fingerCoords, nativeEvent);
      return;
    }

    const finger = getFingerState(fingerCoords);

    if (finger == null) {
      return;
    }

    if (validateMinimumDistance(finger.value, step, minStepsBetweenValues)) {
      if (!dragging && moveCountRef.current > INTENTIONAL_DRAG_COUNT_THRESHOLD) {
        setDragging(true);
      }

      setValueFromPointer(finger, REASONS.drag, nativeEvent);
    }
  });

  const handleTouchEnd = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
    const fingerCoords = getFingerCoords(nativeEvent, touchIdRef);

    if (fingerCoords == null) {
      return;
    }

    const rangeDrag = rangeDragRef.current;
    // Only a real release resolves a tap or moves the range one last time. A cancel, or a
    // `pointermove` after a missed `pointerup`, ends the gesture where it is.
    const released = nativeEvent.type === 'pointerup' || nativeEvent.type === 'touchend';
    if (rangeDrag != null && released) {
      if (isPendingTap(rangeDrag, fingerCoords)) {
        // A tap moves the closest thumb to the press, like a press outside the range.
        // It's resolved on release, against the values at that point.
        const finger = startPressing(rangeDrag.tapCoords);

        if (finger != null) {
          // Focus before `setActive(-1)` below, as a press outside the range does.
          focusThumb(finger.thumbIndex);
          setValueFromPointer(finger, REASONS.trackPress, nativeEvent);
        }
      } else {
        // The release can be the first event past the tap threshold, like in a flick.
        moveRange(rangeDrag, fingerCoords, nativeEvent);
      }
    }

    setActive(-1);
    setDragging(false);

    pressedThumbCenterOffsetRef.current = null;

    // If the value array shrank or grew mid-drag, the cached interaction value no longer
    // matches the current thumbs (the pressed index can still be in range), so skipping it
    // keeps a stale or malformed array from being committed on release.
    const interactionValue = currentInteractionValueRef.current;
    if (
      interactionValue != null &&
      (!Array.isArray(interactionValue) || interactionValue.length === values.length)
    ) {
      onValueCommitted(
        interactionValue,
        createGenericEventDetails(lastChangeReasonRef.current, nativeEvent),
      );
    }

    if (
      'pointerType' in nativeEvent &&
      controlRef.current?.hasPointerCapture(nativeEvent.pointerId)
    ) {
      controlRef.current?.releasePointerCapture(nativeEvent.pointerId);
    }

    pressedThumbIndexRef.current = -1;
    // eslint-disable-next-line @typescript-eslint/no-use-before-define
    stopListening();
  });

  const handlePointerCancel = useStableCallback((nativeEvent: PointerEvent) => {
    // The browser cancels a touch pointer once it starts panning, but the touch listeners keep
    // tracking the finger until `touchend` or `touchcancel`.
    if (touchIdRef.current != null) {
      return;
    }

    handleTouchEnd(nativeEvent);
  });

  const handleTouchStart = useStableCallback((nativeEvent: TouchEvent) => {
    // Only the `touchstart` right after `pointerdown` belongs to the pointer gesture, so consume
    // the flag here where it can't outlive a cancelled gesture.
    const startedByPointer = pointerGestureRef.current;
    pointerGestureRef.current = false;

    if (disabled) {
      return;
    }

    if (isTargetDisabledThumb(getTarget(nativeEvent))) {
      resetPressedThumb();
      return;
    }

    const touch = nativeEvent.changedTouches[0];
    if (touch == null) {
      return;
    }

    touchIdRef.current = touch.identifier;

    // The pointer handlers already started this gesture. Keep its state and only add the touch
    // listeners, which continue tracking the finger if the browser cancels the pointer.
    if (!startedByPointer) {
      const fingerCoords = { x: touch.clientX, y: touch.clientY };

      if (!startRangeDrag(fingerCoords)) {
        const finger = startPressing(fingerCoords);

        if (finger == null) {
          return;
        }

        focusThumb(finger.thumbIndex);
        setValueFromPointer(finger, REASONS.trackPress, nativeEvent);
      }

      moveCountRef.current = 0;
    }

    const doc = ownerDocument(controlRef.current);
    doc.addEventListener('touchmove', handleTouchMove, { passive: true });
    doc.addEventListener('touchend', handleTouchEnd, { passive: true });
    doc.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  });

  const stopListening = useStableCallback(() => {
    const doc = ownerDocument(controlRef.current);
    doc.removeEventListener('pointermove', handleTouchMove);
    doc.removeEventListener('pointerup', handleTouchEnd);
    doc.removeEventListener('pointercancel', handlePointerCancel);
    doc.removeEventListener('touchmove', handleTouchMove);
    doc.removeEventListener('touchend', handleTouchEnd);
    doc.removeEventListener('touchcancel', handleTouchEnd);
    touchIdRef.current = null;
    pressedValuesRef.current = null;
    currentInteractionValueRef.current = null;
    pointerGestureRef.current = false;
    rangeDragRef.current = null;
    setRangeDragging(false);
  });

  const focusFrame = useAnimationFrame();

  React.useEffect(() => {
    const control = controlRef.current;
    const unsubscribeTouchStart =
      control && addEventListener(control, 'touchstart', handleTouchStart, { passive: true });

    return () => {
      unsubscribeTouchStart?.();
      stopListening();
    };
  }, [stopListening, handleTouchStart, controlRef]);

  React.useEffect(() => {
    if (disabled) {
      stopListening();
    }
  }, [disabled, stopListening]);

  // End a range drag that no longer applies, such as after the number of thumbs changed,
  // so its two-value range never replaces the current values.
  React.useEffect(() => {
    if (!draggableRange && rangeDragRef.current) {
      rangeDragRef.current = null;
      setRangeDragging(false);
    }
  }, [draggableRange, setRangeDragging]);

  return useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, registerFieldControlRef, controlRef, setStylesRef],
    props: [
      {
        ['data-base-ui-slider-control' as string]: renderBeforeHydration ? '' : undefined,
        onPointerDown(event) {
          // Replace a flag left by a cancelled gesture that had no `touchstart` to consume it.
          pointerGestureRef.current = false;
          const control = controlRef.current;
          const target = getTarget(event.nativeEvent);

          if (
            !control ||
            disabled ||
            event.defaultPrevented ||
            !isElement(target) ||
            // Only handle left clicks
            event.button !== 0
          ) {
            return;
          }

          if (isTargetDisabledThumb(target)) {
            resetPressedThumb();
            return;
          }

          const fingerCoords = { x: event.clientX, y: event.clientY };

          if (startRangeDrag(fingerCoords)) {
            // Keep focus where it is.
            event.preventDefault();
            focusFrame.cancel();
          } else {
            const finger = startPressing(fingerCoords);

            if (finger == null) {
              return;
            }

            const pressedOnFocusedThumb = contains(
              thumbRefs.current[finger.thumbIndex],
              activeElement(ownerDocument(control)),
            );

            if (pressedOnFocusedThumb) {
              event.preventDefault();
            } else {
              focusFrame.request(() => {
                focusThumb(finger.thumbIndex);
              });
            }

            setDragging(true);

            // Pressing on a thumb keeps its value until the pointer moves.
            if (pressedThumbCenterOffsetRef.current == null) {
              setValueFromPointer(finger, REASONS.trackPress, event.nativeEvent);
            }
          }

          if (event.nativeEvent.pointerId) {
            control.setPointerCapture(event.nativeEvent.pointerId);
          }

          moveCountRef.current = 0;
          // Touch and pen presses can be followed by a compatibility `touchstart` (Apple Pencil).
          pointerGestureRef.current = isTouchLikePointerType(event.pointerType);
          const doc = ownerDocument(control);
          doc.addEventListener('pointermove', handleTouchMove, { passive: true });
          doc.addEventListener('pointerup', handleTouchEnd, { once: true });
          doc.addEventListener('pointercancel', handlePointerCancel, { once: true });
        },
      },
      elementProps,
    ],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

export interface SliderControlState extends SliderRootState {}

export interface SliderControlProps extends BaseUIComponentProps<'div', SliderControlState> {}

export namespace SliderControl {
  export type State = SliderControlState;
  export type Props = SliderControlProps;
}
