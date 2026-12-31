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
import type { Coords } from '@floating-ui/utils';
import type { BaseUIComponentProps } from '../../internals/types';
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useRenderElement } from '../../internals/useRenderElement';
import { useDirection } from '../../internals/direction-context/DirectionContext';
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
function getLayoutSize(styles: CSSStyleDeclaration, vertical: boolean): number {
  const size = parseFloat(vertical ? styles.height : styles.width) || 0;
  return styles.boxSizing === 'border-box'
    ? size
    : size +
        getBoxOffset(styles, vertical ? 'Top' : 'InlineStart') +
        getBoxOffset(styles, vertical ? 'Bottom' : 'InlineEnd');
}

function getThumbSize(thumb: HTMLElement, control: HTMLElement, vertical: boolean): number {
  // A hidden thumb takes no space on a visible track. When the whole slider is hidden,
  // keep the layout size so an inset transition does not start from zero on reveal.
  return thumb.getClientRects().length || !control.getClientRects().length
    ? getLayoutSize(ownerWindow(thumb).getComputedStyle(thumb), vertical)
    : 0;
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
  const {
    controlRef,
    inset,
    isArrayValue,
    onValueCommitted,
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

  // Gestures track value indices, but the composite list stores elements in DOM order.
  const [disabledIndices, thumbPositions] = React.useMemo(() => {
    const indices = new Set<number>();
    const positions: number[] = [];
    thumbMap.forEach((thumb) => {
      const index = thumb.valueIndex ?? thumb.index;
      positions[index] = thumb.index;
      if (thumb.disabled) {
        indices.add(index);
      }
    });
    return [indices, positions] as const;
  }, [thumbMap]);

  function getThumb(index: number) {
    return thumbRefs.current[thumbPositions[index] ?? index];
  }

  const stylesRef = React.useRef<CSSStyleDeclaration>(null);
  // Computed styles are live. Reuse them until the underlying element changes.
  const setControlRef = useStableCallback((element: HTMLElement | null) => {
    if (element && element !== controlRef.current) {
      controlRef.current = element;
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

    if (
      !control ||
      thumbIndex < 0 ||
      thumbIndex >= values.length ||
      disabledIndices.has(thumbIndex)
    ) {
      return null;
    }

    const { width, height, bottom, left, right } = control.getBoundingClientRect();

    // The pointer and bounding rect are in viewport pixels. Padding, borders and
    // the stored thumb inset are in the control's layout pixels.
    const size = vertical ? height : width;
    const styles = stylesRef.current;
    const offsetStart =
      getBoxOffset(styles, vertical ? 'Top' : 'InlineStart') + gesture.insetThumbOffset;
    const offsetEnd =
      getBoxOffset(styles, vertical ? 'Bottom' : 'InlineEnd') + gesture.insetThumbOffset;
    const layoutSize = (offsetStart || offsetEnd) && styles && getLayoutSize(styles, vertical);
    const scale = layoutSize ? size / layoutSize : 1;
    const controlSize = size - (offsetStart + offsetEnd) * scale;
    // The control can be removed or hidden by Suspense mid-drag. Keep the last measurable value.
    // A press isn't in the ref yet, so it still starts on a control without a size.
    if (controlSize <= 0 && gestureRef.current === gesture) {
      return null;
    }

    const fingerPosition = fingerCoords[vertical ? 'y' : 'x'] - (gesture.thumbCenterOffset ?? 0);

    const valueSize = vertical
      ? bottom - fingerPosition - offsetEnd * scale
      : (direction === 'rtl' ? right - fingerPosition : fingerPosition - left) -
        offsetStart * scale;
    const valueRescaled = clamp(valueSize / controlSize, 0, 1);

    const roundedValue = roundValueToStep((max - min) * valueRescaled + min, step, min);
    let newValue = clamp(roundedValue, min, max);

    if (!range) {
      return { value: isArrayValue ? [newValue] : newValue, thumbIndex, didSwap: false };
    }

    // Disabled thumbs can't be pushed, so stop where the thumbs in between still fit.
    disabledIndices.forEach((i) => {
      const value = values[i];
      if (value !== undefined) {
        let distance = thumbIndex - i;
        // Swapping puts the dragged thumb one position closer.
        if (thumbCollisionBehavior === 'swap' && Math.abs(distance) > 1) {
          distance -= Math.sign(distance);
        }
        const bound = value + distance * step * minStepsBetweenValues;
        newValue = i < thumbIndex ? Math.max(newValue, bound) : Math.min(newValue, bound);
      }
    });

    const neighborIndex = thumbIndex + (newValue > latestValuesRef.current[thumbIndex] ? 1 : -1);

    const result = resolveThumbCollision(
      // Swapping would hand the drag over to the disabled thumb.
      disabledIndices.has(neighborIndex) ? 'none' : thumbCollisionBehavior,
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

    // A controlled range may already violate the minimum gap. Pushing must never
    // repair it by moving a disabled thumb.
    if (Array.isArray(result.value)) {
      for (const index of disabledIndices) {
        if (Math.abs(result.value[index] - values[index]) > 1e-7) {
          return null;
        }
        // Resolving the collision rounds every value.
        result.value[index] = values[index];
      }
    }
    return result;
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
      while (
        closestThumbIndex > 0 &&
        values[closestThumbIndex - 1] === max &&
        !disabledIndices.has(closestThumbIndex - 1)
      ) {
        closestThumbIndex -= 1;
      }
    } else {
      // pressed on control
      const axis = !vertical ? 'x' : 'y';
      let minDistance: number | undefined;

      closestThumbIndex = -1;

      for (let i = 0; i < thumbRefs.current.length; i += 1) {
        const thumbEl = thumbRefs.current[i];
        if (!thumbEl) {
          continue;
        }
        const thumb = thumbMap.get(thumbEl);
        if (thumb?.disabled) {
          continue;
        }

        const distance = Math.abs(fingerCoords[axis] - getMidpoint(thumbEl, vertical));
        if (minDistance === undefined || distance <= minDistance) {
          closestThumbIndex = thumb?.valueIndex ?? i;
          minDistance = distance;
        }
      }
    }

    latestValuesRef.current = values;

    const thumbEl = getThumb(closestThumbIndex);
    const control = controlRef.current;
    let insetThumbOffset = 0;
    if (inset && thumbEl && control) {
      // A zoomed track puts the thumb and control in different CSS pixel units.
      const zoom = thumbEl.currentCSSZoom / control.currentCSSZoom || 1;
      insetThumbOffset = (getThumbSize(thumbEl, control, vertical) * zoom) / 2;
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
    getThumbInput(getThumb(thumbIndex))?.focus({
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

    // Only track and focus the swapped thumb once the change is actually applied so a
    // canceled swap doesn't leak the new index into subsequent moves.
    if (finger.didSwap) {
      focusThumb(finger.thumbIndex);
    }

    latestValuesRef.current = Array.isArray(finger.value) ? finger.value : [finger.value];

    gesture.thumbIndex = finger.thumbIndex;
    gesture.appliedValue = finger.value;
    gesture.appliedReason = reason;

    if (!getThumb(finger.thumbIndex)) {
      gesture.thumbCenterOffset = null;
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
  function startGesture(gesture: SliderGesture, addListeners: () => Array<() => void>) {
    finishGesture(null);
    gesture.cleanups = addListeners();
    gestureRef.current = gesture;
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

      setValueFromPointer(gesture, finger, REASONS.drag, nativeEvent);
    }
  });

  const handleTouchEnd = useStableCallback((nativeEvent: TouchEvent | PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || getFingerCoords(nativeEvent, gesture.touchId) == null) {
      return;
    }

    // The browser cancels a touch pointer once it starts panning, but the touch listeners keep
    // tracking the finger until `touchend` or `touchcancel`.
    if (nativeEvent.type === 'pointercancel' && gesture.touchId != null) {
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
    if (activeGesture?.startedByTouchLikePointer && activeGesture.touchId == null) {
      // A touch or pen `pointerdown` already started this gesture. Only add the touch listeners,
      // which keep tracking the finger if the browser cancels the pointer.
      activeGesture.touchId = touch.identifier;
      activeGesture.cleanups.push(...listenForTouch());
      return;
    }

    const fingerCoords = { x: touch.clientX, y: touch.clientY };
    const gesture = createGesture(fingerCoords, -1, null, false);
    const finger = getFingerState(gesture, fingerCoords);

    if (finger == null) {
      return;
    }

    gesture.touchId = touch.identifier;
    startGesture(gesture, listenForTouch);
    focusThumb(finger.thumbIndex);
    setValueFromPointer(gesture, finger, REASONS.trackPress, nativeEvent);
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
      ? thumbRefs.current.filter((thumb) => thumb !== null)
      : Array.from(control.querySelectorAll<HTMLElement>('[data-base-ui-slider-thumb]'));

    const updateThumbSizes = () => {
      // Read all sizes before writing styles.
      const sizes = thumbs.map((thumb) => getThumbSize(thumb, control, vertical));
      thumbs.forEach((thumb, i) => {
        control.style.setProperty(
          `--base-ui-slider-thumb-size-${thumb.getAttribute(SliderThumbDataAttributes.index)}`,
          `${sizes[i]}px`,
        );
      });
    };

    updateThumbSizes();

    const ResizeObserverCtor = ownerWindow(control).ResizeObserver;
    if (typeof ResizeObserverCtor !== 'function') {
      return undefined;
    }

    const resizeObserver = new ResizeObserverCtor(updateThumbSizes);
    thumbs.forEach((thumb) => resizeObserver.observe(thumb, { box: 'border-box' }));

    return () => {
      resizeObserver.disconnect();
    };
    // `thumbMap` changes when a thumb mounts, unmounts, or renders a different element.
  }, [controlRef, inset, thumbMap, thumbRefs, vertical]);

  return useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, setControlRef],
    props: [
      {
        ['data-base-ui-slider-control' as string]: renderBeforeHydration
          ? values.length
          : undefined,
        // Streamed parts can paint before the thumb script runs.
        style:
          renderBeforeHydration && thumbMap === INITIAL_THUMB_MAP
            ? { ['--base-ui-slider-pending' as string]: 'hidden' }
            : undefined,
        // The prehydration script writes the edge thumb sizes to this element's style.
        suppressHydrationWarning: renderBeforeHydration || undefined,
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
          const gesture = createGesture(
            fingerCoords,
            // An explicit `index` names the value, which can differ from the DOM position.
            pressedThumbMetadata?.valueIndex ?? pressedThumbPosition,
            thumbCenterOffset,
            isTouchLikePointerType(event.pointerType),
          );
          const finger = getFingerState(gesture, fingerCoords);

          if (finger == null) {
            return;
          }

          const doc = ownerDocument(control);
          startGesture(gesture, () => [
            addEventListener(doc, 'pointermove', handleTouchMove, { passive: true }),
            addEventListener(doc, 'pointerup', handleTouchEnd),
            addEventListener(doc, 'pointercancel', handleTouchEnd),
          ]);

          const pressedOnFocusedThumb = contains(
            getThumb(finger.thumbIndex),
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
            setValueFromPointer(gesture, finger, REASONS.trackPress, event.nativeEvent);
          }

          if (event.nativeEvent.pointerId) {
            control.setPointerCapture(event.nativeEvent.pointerId);
          }
        },
      },
      componentProps,
    ],
    stateAttributesMapping: sliderStateAttributesMapping,
  });
});

interface SliderGesture {
  // The thumb the gesture moves. It changes when thumbs swap.
  thumbIndex: number;
  // The px distance between the pointer and the center of a pressed thumb, or `null` when the
  // track was pressed.
  thumbCenterOffset: number | null;
  // Half the thumb size for inset sliders, so values map to the thumb's travel distance.
  readonly insetThumbOffset: number;
  // The values when the gesture started.
  readonly pressedValues: readonly number[] | null;
  // The latest value applied by this gesture, committed when it ends.
  appliedValue: number | number[] | null;
  appliedReason: typeof REASONS.trackPress | typeof REASONS.drag | typeof REASONS.none;
  // The finger tracked by touch listeners, or `null` while only pointer listeners track it.
  touchId: number | null;
  // Whether a touch or pen `pointerdown` started the gesture, so the `touchstart` that follows
  // it joins this gesture instead of starting another.
  readonly startedByTouchLikePointer: boolean;
  // The number of touch/pointermove events that have fired.
  moveCount: number;
  // Removes the document listeners added for this gesture.
  cleanups: Array<() => void>;
}

export interface SliderControlState extends SliderRootState {}

export interface SliderControlProps extends BaseUIComponentProps<'div', SliderControlState> {}

export namespace SliderControl {
  export type State = SliderControlState;
  export type Props = SliderControlProps;
}
