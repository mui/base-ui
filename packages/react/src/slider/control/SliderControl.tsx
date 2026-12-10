'use client';
import * as React from 'react';
import { isElement } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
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
import { getMidpoint } from '../utils/getMidpoint';
import { roundValueToStep } from '../utils/roundValueToStep';
import { validateMinimumDistance } from '../utils/validateMinimumDistance';
import { resolveThumbCollision } from '../utils/resolveThumbCollision';
import type { ResolveThumbCollisionResult } from '../utils/resolveThumbCollision';

const INTENTIONAL_DRAG_COUNT_THRESHOLD = 2;

// The border plus padding on one side of the control, or 0 where it can't be read.
function getControlOffset(
  styles: CSSStyleDeclaration | null,
  side: 'InlineStart' | 'InlineEnd' | 'Top' | 'Bottom',
) {
  return styles
    ? (parseFloat(styles[`border${side}Width`]) || 0) + (parseFloat(styles[`padding${side}`]) || 0)
    : 0;
}

function getFingerCoords(event: TouchEvent | PointerEvent, touchId: number | null): Coords | null {
  // The event is TouchEvent
  if (touchId != null && (event as TouchEvent).changedTouches) {
    const touchEvent = event as TouchEvent;
    for (let i = 0; i < touchEvent.changedTouches.length; i += 1) {
      const touch = touchEvent.changedTouches[i];
      if (touch.identifier === touchId) {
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
    inset,
    isArrayValue,
    onValueCommitted,
    registerFieldControlRef,
    renderBeforeHydration,
    setActive,
    setDragging,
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

  // The press in progress. Control is the only writer: a press starts it, and every way a
  // press can finish (release, cancel, disable, unmount) goes through `finishGesture`.
  const gestureRef = React.useRef<SliderGesture | null>(null);

  function getThumbInput(el: Element | null | undefined) {
    return el?.querySelector<HTMLInputElement>('input[type="range"]');
  }

  function isTargetDisabledThumb(target: EventTarget | null) {
    return (
      isElement(target) &&
      thumbRefs.current.some(
        (thumbEl) => contains(thumbEl, target) && getThumbInput(thumbEl)?.disabled === true,
      )
    );
  }

  function getFingerState(
    gesture: SliderGesture,
    fingerCoords: Coords,
  ): ResolveThumbCollisionResult | null {
    const control = controlRef.current;
    const thumbIndex = gesture.thumbIndex;

    if (!control || thumbIndex < 0 || thumbIndex >= values.length) {
      return null;
    }

    const { width, height, bottom, left, right } = control.getBoundingClientRect();

    const styles = stylesRef.current;
    const offsetStart = getControlOffset(styles, vertical ? 'Top' : 'InlineStart');
    const offsetEnd = getControlOffset(styles, vertical ? 'Bottom' : 'InlineEnd');
    const insetThumbOffset = gesture.insetThumbOffset;
    const controlSize =
      (vertical ? height : width) - offsetStart - offsetEnd - insetThumbOffset * 2;
    const fingerPosition = fingerCoords[vertical ? 'y' : 'x'] - (gesture.thumbCenterOffset ?? 0);

    const valueSize = vertical
      ? bottom - fingerPosition - offsetEnd
      : (direction === 'rtl' ? right - fingerPosition : fingerPosition - left) - offsetStart;
    // the value at the finger origin scaled down to fit the range [0, 1]
    const valueRescaled = clamp((valueSize - insetThumbOffset) / controlSize, 0, 1);

    const roundedValue = roundValueToStep((max - min) * valueRescaled + min, step, min);
    const newValue = clamp(roundedValue, min, max);

    if (!range) {
      return { value: isArrayValue ? [newValue] : newValue, thumbIndex, didSwap: false };
    }

    // Until React renders the applied value, `values` still holds the previous one. Once it has
    // rendered, `values` wins so a controlled parent that adjusts the value is respected.
    const latestValues = values === gesture.valuesWhenApplied ? gesture.appliedValues : values;

    return resolveThumbCollision(
      thumbCollisionBehavior,
      values,
      latestValues,
      gesture.pressedValues,
      thumbIndex,
      newValue,
      min,
      max,
      step,
      minStepsBetweenValues,
    );
  }

  // Creates the gesture for a press. `pressedThumbIndex` is the thumb under the pointer, or -1
  // when the track was pressed, in which case the closest enabled thumb is used.
  function createGesture(
    fingerCoords: Coords,
    pressedThumbIndex: number,
    thumbCenterOffset: number | null,
    startedByTouchLikePointer: boolean,
  ): SliderGesture {
    let thumbIndex = pressedThumbIndex;

    if (pressedThumbIndex > -1 && pressedThumbIndex < values.length) {
      // `values` is sorted and clamped, so a previous thumb at `max` means this one is too.
      while (thumbIndex > 0 && values[thumbIndex - 1] === max) {
        thumbIndex -= 1;
      }
    } else {
      // pressed on control
      const axis = !vertical ? 'x' : 'y';
      let minDistance: number | undefined;

      thumbIndex = -1;

      for (let i = 0; i < thumbRefs.current.length; i += 1) {
        const thumbEl = thumbRefs.current[i];
        if (isElement(thumbEl) && !getThumbInput(thumbEl)?.disabled) {
          const distance = Math.abs(fingerCoords[axis] - getMidpoint(thumbEl, vertical));

          if (minDistance === undefined || distance <= minDistance) {
            thumbIndex = i;
            minDistance = distance;
          }
        }
      }
    }

    const thumbEl = thumbRefs.current[thumbIndex];
    const insetThumbOffset =
      inset && isElement(thumbEl)
        ? thumbEl.getBoundingClientRect()[vertical ? 'height' : 'width'] / 2
        : 0;

    return {
      thumbIndex,
      // The offset belongs to the pressed thumb, so it no longer applies if that thumb is gone.
      thumbCenterOffset: thumbEl ? thumbCenterOffset : null,
      insetThumbOffset,
      pressedValues: range ? values.slice() : null,
      appliedValues: values,
      valuesWhenApplied: values,
      appliedValue: null,
      appliedReason: REASONS.none,
      touchId: null,
      startedByTouchLikePointer,
      moveCount: 0,
      cleanups: [],
    };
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
    gesture: SliderGesture,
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

    if (!applied) {
      return;
    }

    // Only track the swapped thumb once the change is actually applied so a canceled swap
    // doesn't leak the new index into subsequent moves.
    const thumbIndex = finger.didSwap ? finger.thumbIndex : gesture.thumbIndex;
    const thumbExists = thumbRefs.current[thumbIndex] != null;

    gestureRef.current = {
      ...gesture,
      thumbIndex,
      thumbCenterOffset: thumbExists ? gesture.thumbCenterOffset : null,
      appliedValue: finger.value,
      appliedReason: reason,
      appliedValues: Array.isArray(finger.value) ? finger.value : [finger.value],
      valuesWhenApplied: values,
    };

    if (finger.didSwap) {
      focusThumb(finger.thumbIndex);
    }
  }

  // Ends the gesture and removes its listeners. A release commits the applied value; a gesture
  // that is abandoned (the slider is disabled or unmounted) does not.
  const finishGesture = useStableCallback((nativeEvent: TouchEvent | PointerEvent | null) => {
    const gesture = gestureRef.current;
    if (!gesture) {
      return;
    }

    gestureRef.current = null;
    gesture.cleanups.forEach((cleanup) => cleanup());

    if (!nativeEvent) {
      return;
    }

    setActive(-1);
    setDragging(false);

    // If the value array shrank or grew mid-drag, the applied value no longer matches the
    // current thumbs, so skipping it keeps a stale or malformed array from being committed.
    const appliedValue = gesture.appliedValue;
    const appliedValueMatchesThumbs =
      !Array.isArray(appliedValue) || appliedValue.length === values.length;
    if (appliedValue != null && appliedValueMatchesThumbs) {
      const commitDetails = createGenericEventDetails(gesture.appliedReason, nativeEvent);
      onValueCommitted(appliedValue, commitDetails);
    }

    const control = controlRef.current;
    const capturedPointer =
      control != null &&
      'pointerType' in nativeEvent &&
      control.hasPointerCapture(nativeEvent.pointerId);
    if (capturedPointer) {
      control.releasePointerCapture(nativeEvent.pointerId);
    }
  });

  const handleMove = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
    const trackedGesture = gestureRef.current;
    const fingerCoords = trackedGesture && getFingerCoords(nativeEvent, trackedGesture.touchId);

    if (!trackedGesture || fingerCoords == null) {
      return;
    }

    const gesture = { ...trackedGesture, moveCount: trackedGesture.moveCount + 1 };
    gestureRef.current = gesture;

    // End the gesture in case some other element consumed a pointerup event and it was not fired.
    const releasedWithoutPointerUp =
      nativeEvent.type === 'pointermove' && (nativeEvent as PointerEvent).buttons === 0;
    if (releasedWithoutPointerUp) {
      finishGesture(nativeEvent);
      return;
    }

    const finger = getFingerState(gesture, fingerCoords);

    if (finger == null) {
      return;
    }

    if (validateMinimumDistance(finger.value, step, minStepsBetweenValues)) {
      if (!dragging && gesture.moveCount > INTENTIONAL_DRAG_COUNT_THRESHOLD) {
        setDragging(true);
      }

      setValueFromPointer(gesture, finger, REASONS.drag, nativeEvent);
    }
  });

  const handleEnd = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || getFingerCoords(nativeEvent, gesture.touchId) == null) {
      return;
    }

    finishGesture(nativeEvent);
  });

  const handlePointerCancel = useStableCallback((nativeEvent: PointerEvent) => {
    // The browser cancels a touch pointer once it starts panning, but the touch listeners keep
    // tracking the finger until `touchend` or `touchcancel`.
    if (gestureRef.current?.touchId != null) {
      return;
    }

    finishGesture(nativeEvent);
  });

  // Tracks `touchId` with touch listeners until the gesture finishes.
  function listenForTouch(gesture: SliderGesture, touchId: number): SliderGesture {
    const doc = ownerDocument(controlRef.current);
    const removeTouchMove = addEventListener(doc, 'touchmove', handleMove, { passive: true });
    const removeTouchEnd = addEventListener(doc, 'touchend', handleEnd, { passive: true });
    const removeTouchCancel = addEventListener(doc, 'touchcancel', handleEnd, { passive: true });

    return {
      ...gesture,
      touchId,
      cleanups: [...gesture.cleanups, removeTouchMove, removeTouchEnd, removeTouchCancel],
    };
  }

  const handleTouchStart = useStableCallback((nativeEvent: TouchEvent) => {
    const touch = nativeEvent.changedTouches[0];
    if (disabled || touch == null) {
      return;
    }

    const activeGesture = gestureRef.current;
    const joinsPointerGesture =
      activeGesture?.startedByTouchLikePointer === true && activeGesture.touchId == null;
    if (joinsPointerGesture) {
      // A touch or pen `pointerdown` already started this gesture. Only add the touch listeners,
      // which keep tracking the finger if the browser cancels the pointer.
      gestureRef.current = listenForTouch(activeGesture, touch.identifier);
      return;
    }

    if (isTargetDisabledThumb(getTarget(nativeEvent))) {
      return;
    }

    const fingerCoords = { x: touch.clientX, y: touch.clientY };
    const pressedGesture = createGesture(fingerCoords, -1, null, false);
    const finger = getFingerState(pressedGesture, fingerCoords);

    if (finger == null) {
      return;
    }

    // A press that starts while another is still tracked replaces it.
    finishGesture(null);
    const gesture = listenForTouch(pressedGesture, touch.identifier);
    gestureRef.current = gesture;
    focusThumb(finger.thumbIndex);
    setValueFromPointer(gesture, finger, REASONS.trackPress, nativeEvent);
  });

  const focusFrame = useAnimationFrame();

  function startPointerGesture(event: React.PointerEvent<HTMLDivElement>) {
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

    const pressedThumbIndex = thumbRefs.current.findIndex((thumbEl) => contains(thumbEl, target));
    const pressedThumb = thumbRefs.current[pressedThumbIndex];
    const pressedThumbInput = getThumbInput(pressedThumb);

    if (pressedThumbInput?.disabled) {
      return;
    }

    const fingerCoords = { x: event.clientX, y: event.clientY };
    const pressedThumbMidpoint = pressedThumb ? getMidpoint(pressedThumb, vertical) : null;
    const thumbCenterOffset =
      pressedThumbMidpoint == null
        ? null
        : fingerCoords[vertical ? 'y' : 'x'] - pressedThumbMidpoint;
    // Touch and pen presses can be followed by a compatibility `touchstart` (Apple Pencil).
    const touchLikePointer = isTouchLikePointerType(event.pointerType);
    const pressedGesture = createGesture(
      fingerCoords,
      pressedThumbIndex,
      thumbCenterOffset,
      touchLikePointer,
    );
    const finger = getFingerState(pressedGesture, fingerCoords);

    if (finger == null) {
      return;
    }

    // A press that starts while another is still tracked replaces it.
    finishGesture(null);

    const doc = ownerDocument(control);
    const removePointerMove = addEventListener(doc, 'pointermove', handleMove, { passive: true });
    const removePointerUp = addEventListener(doc, 'pointerup', handleEnd);
    const removePointerCancel = addEventListener(doc, 'pointercancel', handlePointerCancel);
    const gesture = {
      ...pressedGesture,
      cleanups: [removePointerMove, removePointerUp, removePointerCancel],
    };
    gestureRef.current = gesture;

    const focusedElement = activeElement(ownerDocument(control));
    const pressedOnFocusedThumb = contains(thumbRefs.current[finger.thumbIndex], focusedElement);

    if (pressedOnFocusedThumb) {
      event.preventDefault();
    } else {
      focusFrame.request(() => {
        focusThumb(finger.thumbIndex);
      });
    }

    setDragging(true);

    // Pressing on a thumb keeps its value until the pointer moves.
    if (gesture.thumbCenterOffset == null) {
      setValueFromPointer(gesture, finger, REASONS.trackPress, event.nativeEvent);
    }

    if (event.nativeEvent.pointerId) {
      control.setPointerCapture(event.nativeEvent.pointerId);
    }
  }

  React.useEffect(() => {
    const control = controlRef.current;
    const unsubscribeTouchStart =
      control && addEventListener(control, 'touchstart', handleTouchStart, { passive: true });

    return () => {
      unsubscribeTouchStart?.();
      finishGesture(null);
    };
  }, [finishGesture, handleTouchStart]);

  // `disabled` is a prop the app changes without an event, so an effect abandons the press.
  React.useEffect(() => {
    if (disabled) {
      finishGesture(null);
    }
  }, [disabled, finishGesture]);

  return useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, registerFieldControlRef, controlRef, setStylesRef],
    props: [
      {
        ['data-base-ui-slider-control' as string]: renderBeforeHydration ? '' : undefined,
        onPointerDown: startPointerGesture,
      },
      elementProps,
    ],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

interface SliderGesture {
  // The thumb the gesture moves. It changes when thumbs swap.
  readonly thumbIndex: number;
  // The px distance between the pointer and the center of a pressed thumb, or `null` when the
  // track was pressed.
  readonly thumbCenterOffset: number | null;
  // Half the thumb size for inset sliders, so values map to the thumb's travel distance.
  readonly insetThumbOffset: number;
  // The values when the gesture started.
  readonly pressedValues: readonly number[] | null;
  // The values after the latest applied change, and the rendered `values` at that time.
  readonly appliedValues: readonly number[];
  readonly valuesWhenApplied: readonly number[];
  // The latest value applied by this gesture, committed when it ends.
  readonly appliedValue: number | number[] | null;
  readonly appliedReason: typeof REASONS.trackPress | typeof REASONS.drag | typeof REASONS.none;
  // The finger tracked by touch listeners, or `null` while only pointer listeners track it.
  readonly touchId: number | null;
  // Whether a touch or pen `pointerdown` started the gesture, so the `touchstart` that follows
  // it joins this gesture instead of starting another.
  readonly startedByTouchLikePointer: boolean;
  // The number of touch/pointermove events that have fired.
  readonly moveCount: number;
  // Removes the document listeners added for this gesture.
  readonly cleanups: ReadonlyArray<() => void>;
}

export interface SliderControlState extends SliderRootState {}

export interface SliderControlProps extends BaseUIComponentProps<'div', SliderControlState> {}

export namespace SliderControl {
  export type State = SliderControlState;
  export type Props = SliderControlProps;
}
