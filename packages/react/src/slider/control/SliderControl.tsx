'use client';
import * as React from 'react';
import { isElement } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { clamp } from '@base-ui/utils/clamp';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { script as prehydrationScript } from '#prehydration/slider/thumb';
import type { Coords } from '@floating-ui/react-dom';
import type { BaseUIComponentProps } from '../../internals/types';
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useRenderElement } from '../../internals/useRenderElement';
import { useDirection } from '../../internals/direction-context/DirectionContext';
import { PrehydrationScript } from '../../internals/PrehydrationScript';
import { INITIAL_THUMB_MAP, useSliderRootContext } from '../root/SliderRootContext';
import * as SliderThumbDataAttributes from '../thumb/SliderThumbDataAttributes';
import { sliderStateAttributesMapping } from '../root/stateAttributesMapping';
import type { SliderRootState } from '../root/SliderRoot';
import { isTouchLikePointerType } from '../../internals/usePressAndHold';
import { roundValueToStep } from '../utils/roundValueToStep';
import { validateMinimumDistance } from '../utils/validateMinimumDistance';
import { resolveThumbCollision } from '../utils/resolveThumbCollision';
import type { ResolveThumbCollisionResult } from '../utils/resolveThumbCollision';

const INTENTIONAL_DRAG_COUNT_THRESHOLD = 2;

// The border plus padding on one side of an element, or 0 where it can't be read.
function getBoxOffset(
  styles: CSSStyleDeclaration | null,
  side: 'InlineStart' | 'InlineEnd' | 'Top' | 'Bottom',
) {
  return styles
    ? (parseFloat(styles[`border${side}Width`]) || 0) + (parseFloat(styles[`padding${side}`]) || 0)
    : 0;
}

// `offsetWidth` rounds fractional sizes, and a bounding rect includes transforms.
function getThumbSize(thumb: HTMLElement, vertical: boolean): number {
  const styles = ownerWindow(thumb).getComputedStyle(thumb);
  const size = parseFloat(vertical ? styles.height : styles.width) || 0;
  return styles.boxSizing === 'border-box'
    ? size
    : size +
        getBoxOffset(styles, vertical ? 'Top' : 'InlineStart') +
        getBoxOffset(styles, vertical ? 'Bottom' : 'InlineEnd');
}

function getMidpoint(element: HTMLElement, vertical: boolean): number {
  const rect = element.getBoundingClientRect();
  return vertical ? (rect.top + rect.bottom) / 2 : (rect.left + rect.right) / 2;
}

function getFingerCoords(
  event: TouchEvent | PointerEvent | React.PointerEvent,
  touchId: number | null,
): Coords | null {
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
  const { render: renderProp, className, style, children, ...elementProps } = componentProps;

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
    thumbMap,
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
  // The values after the latest applied change. Every commit resets it to the rendered `values`,
  // so a controlled parent that adjusts or rejects the change is respected.
  const latestValuesRef = useValueAsRef(values);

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

    // The pointer and bounding rect are in viewport pixels. Padding, borders and
    // the stored thumb inset are in the control's layout pixels.
    const size = vertical ? height : width;
    const layoutSize = inset && (vertical ? control.offsetHeight : control.offsetWidth);
    const scale = layoutSize ? size / layoutSize : 1;
    const styles = stylesRef.current;
    const offsetStart = getBoxOffset(styles, vertical ? 'Top' : 'InlineStart') * scale;
    const offsetEnd = getBoxOffset(styles, vertical ? 'Bottom' : 'InlineEnd') * scale;
    const insetThumbOffset = gesture.insetThumbOffset * scale;
    const controlSize = size - offsetStart - offsetEnd - insetThumbOffset * 2;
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

    return resolveThumbCollision(
      thumbCollisionBehavior,
      values,
      latestValuesRef.current,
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
        if (isElement(thumbEl) && !thumbMap.get(thumbEl)?.disabled) {
          const distance = Math.abs(fingerCoords[axis] - getMidpoint(thumbEl, vertical));

          if (minDistance === undefined || distance <= minDistance) {
            closestThumbIndex = i;
            minDistance = distance;
          }
        }
      }
    }

    latestValuesRef.current = values;

    const control = controlRef.current;
    const thumbEl = thumbRefs.current[closestThumbIndex];
    let insetThumbOffset = 0;
    if (inset && control && thumbEl) {
      insetThumbOffset = getThumbSize(thumbEl, vertical) / 2;
    }

    return {
      thumbIndex: closestThumbIndex,
      // The offset belongs to the pressed thumb, so it no longer applies if that thumb is gone.
      thumbCenterOffset: thumbEl ? thumbCenterOffset : null,
      insetThumbOffset,
      pressedValues: range ? values.slice() : null,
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

  // Returns the gesture with the applied change, or the gesture unchanged when the change
  // wasn't applied.
  function setValueFromPointer(
    gesture: SliderGesture,
    finger: ResolveThumbCollisionResult,
    reason: typeof REASONS.trackPress | typeof REASONS.drag,
    nativeEvent: TouchEvent | PointerEvent,
  ): SliderGesture {
    const applied = setValue(
      finger.value,
      createChangeEventDetails(reason, nativeEvent, undefined, {
        activeThumbIndex: finger.thumbIndex,
      }),
    );

    if (applied) {
      // Only track and focus the swapped thumb once the change is actually applied so a
      // canceled swap doesn't leak the new index into subsequent moves.
      if (finger.didSwap) {
        focusThumb(finger.thumbIndex);
      }

      latestValuesRef.current = Array.isArray(finger.value) ? finger.value : [finger.value];

      const thumbIndex = finger.didSwap ? finger.thumbIndex : gesture.thumbIndex;

      return {
        ...gesture,
        thumbIndex,
        thumbCenterOffset: thumbRefs.current[thumbIndex] ? gesture.thumbCenterOffset : null,
        appliedValue: finger.value,
        appliedReason: reason,
      };
    }

    return gesture;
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

    // If the value array shrank or grew mid-drag, the cached interaction value no longer
    // matches the current thumbs (the pressed index can still be in range), so skipping it
    // keeps a stale or malformed array from being committed on release.
    const interactionValue = gesture.appliedValue;
    if (
      interactionValue != null &&
      (!Array.isArray(interactionValue) || interactionValue.length === values.length)
    ) {
      onValueCommitted(
        interactionValue,
        createGenericEventDetails(gesture.appliedReason, nativeEvent),
      );
    }

    if (
      'pointerType' in nativeEvent &&
      controlRef.current?.hasPointerCapture(nativeEvent.pointerId)
    ) {
      controlRef.current?.releasePointerCapture(nativeEvent.pointerId);
    }
  });

  // Every press starts here. The press being tracked finishes before the new one adds its
  // listeners: the handlers are stable, so the browser would merge a duplicate listener and the
  // old press's cleanup would then remove the new press's listener.
  function startGesture(
    gesture: SliderGesture,
    addListeners: () => Array<() => void>,
  ): SliderGesture {
    finishGesture(null);
    const started = { ...gesture, cleanups: addListeners() };
    gestureRef.current = started;
    return started;
  }

  const handleTouchMove = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
    const gesture = gestureRef.current;
    const fingerCoords = gesture && getFingerCoords(nativeEvent, gesture.touchId);

    if (!gesture || fingerCoords == null) {
      return;
    }

    gesture.moveCount += 1;

    // Cancel move in case some other element consumed a pointerup event and it was not fired.
    if (nativeEvent.type === 'pointermove' && (nativeEvent as PointerEvent).buttons === 0) {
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

      gestureRef.current = setValueFromPointer(gesture, finger, REASONS.drag, nativeEvent);
    }
  });

  const handleTouchEnd = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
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

  // Adds the touch listeners that track a finger until the gesture finishes.
  function listenForTouch() {
    const doc = ownerDocument(controlRef.current);
    return [
      addEventListener(doc, 'touchmove', handleTouchMove, { passive: true }),
      addEventListener(doc, 'touchend', handleTouchEnd, { passive: true }),
      addEventListener(doc, 'touchcancel', handleTouchEnd, { passive: true }),
    ];
  }

  const handleTouchStart = useStableCallback((nativeEvent: TouchEvent) => {
    if (disabled) {
      return;
    }

    if (isTargetDisabledThumb(getTarget(nativeEvent))) {
      return;
    }

    const touch = nativeEvent.changedTouches[0];
    if (touch == null) {
      return;
    }

    const activeGesture = gestureRef.current;
    const joinsPointerGesture =
      activeGesture?.startedByTouchLikePointer === true && activeGesture.touchId == null;
    if (joinsPointerGesture) {
      // A touch or pen `pointerdown` already started this gesture. Only add the touch listeners,
      // which keep tracking the finger if the browser cancels the pointer.
      gestureRef.current = {
        ...activeGesture,
        touchId: touch.identifier,
        cleanups: [...activeGesture.cleanups, ...listenForTouch()],
      };
      return;
    }

    const fingerCoords = { x: touch.clientX, y: touch.clientY };
    const pressedGesture = createGesture(fingerCoords, -1, null, false);
    const finger = getFingerState(pressedGesture, fingerCoords);

    if (finger == null) {
      return;
    }

    const gesture = startGesture({ ...pressedGesture, touchId: touch.identifier }, listenForTouch);
    focusThumb(finger.thumbIndex);
    gestureRef.current = setValueFromPointer(gesture, finger, REASONS.trackPress, nativeEvent);
  });

  const focusFrame = useAnimationFrame();

  React.useEffect(() => {
    const control = controlRef.current;
    const unsubscribeTouchStart =
      control && addEventListener(control, 'touchstart', handleTouchStart, { passive: true });

    return () => {
      unsubscribeTouchStart?.();
      finishGesture(null);
    };
  }, [finishGesture, handleTouchStart, controlRef]);

  // `disabled` is a prop the app changes without an event, so an effect abandons the press.
  React.useEffect(() => {
    if (disabled) {
      finishGesture(null);
    }
  }, [disabled, finishGesture]);

  // Edge-aligned thumbs and the indicator are positioned in CSS from the thumb sizes.
  useIsoLayoutEffect(() => {
    const control = controlRef.current;
    if (!inset || !control || thumbMap === INITIAL_THUMB_MAP) {
      return undefined;
    }

    // The composite list skips thumbs in a portal that's not connected yet.
    const thumbs = thumbRefs.current.length
      ? thumbRefs.current
      : Array.from(control.querySelectorAll<HTMLElement>('[data-base-ui-slider-thumb]'));
    let previousSizes: (number | null)[] = [];

    const updateThumbSizes = () => {
      // Read all sizes before writing styles. The observer also reports initial
      // sizes, which usually match the synchronous measurements below.
      const sizes = thumbs.map((thumb) => thumb && getThumbSize(thumb, vertical));
      thumbs.forEach((thumb, i) => {
        if (!thumb || sizes[i] === previousSizes[i]) {
          return;
        }

        const size = `${sizes[i]}px`;
        const index = Number(thumb.getAttribute(SliderThumbDataAttributes.index));
        thumb.style.setProperty('--base-ui-slider-thumb-size', size);
        if (index === 0) {
          control.style.setProperty('--base-ui-slider-start-thumb-size', size);
        }
        if (index === thumbs.length - 1) {
          control.style.setProperty('--base-ui-slider-end-thumb-size', size);
        }
      });
      previousSizes = sizes;
    };

    updateThumbSizes();

    const ResizeObserverCtor = ownerWindow(control).ResizeObserver;
    if (typeof ResizeObserverCtor !== 'function') {
      return undefined;
    }

    const resizeObserver = new ResizeObserverCtor(updateThumbSizes);
    thumbs.forEach((thumb) => {
      if (thumb) {
        resizeObserver.observe(thumb, { box: 'border-box' });
      }
    });

    return () => {
      resizeObserver.disconnect();
    };
    // `thumbMap` changes when a thumb mounts, unmounts, or renders a different element.
  }, [inset, thumbMap, thumbRefs, vertical]);

  return useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, registerFieldControlRef, controlRef, setStylesRef],
    props: [
      {
        ['data-base-ui-slider-control' as string]: renderBeforeHydration ? '' : undefined,
        // The prehydration script writes the edge thumb sizes to this element's style.
        suppressHydrationWarning: renderBeforeHydration || undefined,
        children: (
          <React.Fragment>
            {children}
            {/* The last value index can render first, so this follows every thumb. */}
            {renderBeforeHydration && <PrehydrationScript script={prehydrationScript} />}
          </React.Fragment>
        ),
        onPointerDown(event) {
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

          const pressedThumbPosition = thumbRefs.current.findIndex((thumbEl) =>
            contains(thumbEl, target),
          );
          const pressedThumb = thumbRefs.current[pressedThumbPosition];
          const pressedThumbMetadata = pressedThumb && thumbMap.get(pressedThumb);

          if (pressedThumbMetadata?.disabled) {
            return;
          }

          const fingerCoords = { x: event.clientX, y: event.clientY };
          const thumbCenterOffset = pressedThumb
            ? fingerCoords[vertical ? 'y' : 'x'] - getMidpoint(pressedThumb, vertical)
            : null;
          // Touch and pen presses can be followed by a compatibility `touchstart` (Apple Pencil).
          const pressedGesture = createGesture(
            fingerCoords,
            // An explicit `index` names the value, which can differ from the DOM position.
            pressedThumbMetadata?.valueIndex ?? pressedThumbPosition,
            thumbCenterOffset,
            isTouchLikePointerType(event.pointerType),
          );
          const finger = getFingerState(pressedGesture, fingerCoords);

          if (finger == null) {
            return;
          }

          const doc = ownerDocument(control);
          const gesture = startGesture(pressedGesture, () => [
            addEventListener(doc, 'pointermove', handleTouchMove, { passive: true }),
            addEventListener(doc, 'pointerup', handleTouchEnd),
            addEventListener(doc, 'pointercancel', handlePointerCancel),
          ]);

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
          if (gesture.thumbCenterOffset == null) {
            gestureRef.current = setValueFromPointer(
              gesture,
              finger,
              REASONS.trackPress,
              event.nativeEvent,
            );
          }

          if (event.nativeEvent.pointerId) {
            control.setPointerCapture(event.nativeEvent.pointerId);
          }
        },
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
  // The latest value applied by this gesture, committed when it ends.
  readonly appliedValue: number | number[] | null;
  readonly appliedReason: typeof REASONS.trackPress | typeof REASONS.drag | typeof REASONS.none;
  // The finger tracked by touch listeners, or `null` while only pointer listeners track it.
  readonly touchId: number | null;
  // Whether a touch or pen `pointerdown` started the gesture, so the `touchstart` that follows
  // it joins this gesture instead of starting another.
  readonly startedByTouchLikePointer: boolean;
  // The number of touch/pointermove events that have fired.
  moveCount: number;
  // Removes the document listeners added for this gesture.
  readonly cleanups: ReadonlyArray<() => void>;
}

export interface SliderControlState extends SliderRootState {}

export interface SliderControlProps extends BaseUIComponentProps<'div', SliderControlState> {}

export namespace SliderControl {
  export type State = SliderControlState;
  export type Props = SliderControlProps;
}
