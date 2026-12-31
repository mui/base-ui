'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerDocument } from '@base-ui/utils/owner';
import { inertValue } from '@base-ui/utils/inertValue';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import type { ToastObject as ToastObjectType } from '../useToastManager';
import { ToastRootContext } from './ToastRootContext';
import { transitionStatusMapping } from '../../internals/stateAttributesMapping';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { useToastProviderContext } from '../provider/ToastProviderContext';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { getRenderElementProps, useRenderElement } from '../../internals/useRenderElement';
import { resolveRenderedAriaLabel } from '../../internals/resolveRenderedAriaLabel';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import {
  BASE_UI_SWIPE_IGNORE_SELECTOR,
  LEGACY_SWIPE_IGNORE_SELECTOR,
} from '../../internals/constants';
import {
  applyDirectionalDamping,
  getDismissDirection,
  getDisplacement,
  shouldCancelReverseSwipe,
  updateSwipeCancelBaseline,
} from '../../utils/useSwipeDismiss';
import type { SwipeDirection } from '../../utils/useSwipeDismiss';
import { getElementTransform } from '../../utils/getElementTransform';
import * as ToastRootCssVars from './ToastRootCssVars';
import * as ToastRootDataAttributes from './ToastRootDataAttributes';

export const toastRootStateAttributesMapping: StateAttributesMapping<ToastRootState> = {
  ...transitionStatusMapping,
  swipeDirection(value) {
    return value ? { [ToastRootDataAttributes.swipeDirection]: value } : null;
  },
};

interface ToastGesture {
  readonly pointerId: number;
  readonly abortController: AbortController;
  /** Null until the first move, which sets it. */
  start: Point | null;
  /** The axis the swipe is locked to when both are swipeable. */
  lockedAxis: 'horizontal' | 'vertical' | null;
  hasMoved: boolean;
  direction: SwipeDirection | undefined;
  maxDisplacement: number;
  cancelBaseline: Point;
  cancelled: boolean;
}

interface Point {
  x: number;
  y: number;
}

const RESTING_TRANSFORM = { x: 0, y: 0, scale: 1 };
const RESTING_MOVEMENT = { x: 0, y: 0 };
const SWIPE_THRESHOLD = 40;
const MIN_DRAG_THRESHOLD = 1;
const TOAST_SWIPE_IGNORE_SELECTOR = `${BASE_UI_SWIPE_IGNORE_SELECTOR},${LEGACY_SWIPE_IGNORE_SELECTOR}`;

/**
 * Groups all parts of an individual toast.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Toast](https://base-ui.com/react/components/toast)
 */
export const ToastRoot = React.forwardRef(function ToastRoot(
  componentProps: ToastRoot.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { toast, swipeDirection = ['down', 'right'], ...elementProps } = componentProps;

  const isAnchored = toast.positionerProps?.anchor !== undefined;

  let swipeDirections: SwipeDirection[] = [];
  if (!isAnchored) {
    swipeDirections = Array.isArray(swipeDirection) ? swipeDirection : [swipeDirection];
  }

  const swipeEnabled = swipeDirections.length > 0;

  const store = useToastProviderContext();

  const [currentSwipeDirection, setCurrentSwipeDirection] = React.useState<
    SwipeDirection | undefined
  >(undefined);
  const [isSwiping, setIsSwiping] = React.useState(false);
  // Swipe movement relative to the transform the toast had when the swipe started.
  const [movement, setMovement] = React.useState<Point>(RESTING_MOVEMENT);
  const [initialTransform, setInitialTransform] = React.useState(RESTING_TRANSFORM);
  const [titleId, setTitleId] = React.useState<string | undefined>();
  const [descriptionId, setDescriptionId] = React.useState<string | undefined>();

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const lastToastIdRef = React.useRef<string | undefined>(undefined);
  const gestureRef = React.useRef<ToastGesture | null>(null);
  const movementRef = React.useRef(movement);

  const domIndex = store.useState('toastIndex', toast.id);
  const visibleIndex = store.useState('toastVisibleIndex', toast.id);
  const offsetY = store.useState('toastOffsetY', toast.id);
  const focused = store.useField('focused');
  const expanded = store.useState('expanded');

  useOpenChangeComplete({
    open: toast.transitionStatus !== 'ending',
    ref: rootRef,
    onComplete() {
      if (toast.transitionStatus === 'ending') {
        store.removeToast(toast.id);
      }
    },
  });

  // Recalculates the natural height of the toast and updates it in the toast manager.
  // `flushSync` avoids visual flickers when called from observer callbacks.
  // The store ignores this write while the toast is transitioning out.
  const recalculateHeight = useStableCallback((flushSync: boolean = false) => {
    const element = rootRef.current;
    if (!element) {
      return;
    }

    const previousHeight = element.style.height;
    element.style.height = 'auto';

    const height = element.offsetHeight;

    element.style.height = previousHeight;

    // Observers also fire when they start observing, before anything changed.
    if (toast.ref === rootRef && toast.height === height && toast.transitionStatus === undefined) {
      return;
    }

    function update() {
      store.updateToastInternal(toast.id, {
        ref: rootRef,
        height,
        transitionStatus: undefined,
      });
    }

    if (flushSync) {
      ReactDOM.flushSync(update);
    } else {
      update();
    }
  });

  // Initialize the toast on mount, and reinitialize when it begins a new lifecycle:
  // re-adding an ending toast retains the same root instance (`key={toast.id}`), and
  // index-keyed lists can hand an existing instance a different toast.
  useIsoLayoutEffect(() => {
    const previousToastId = lastToastIdRef.current;
    // `recalculateHeight` clears the `starting` status itself, so bail out on the
    // resulting re-run and on the later `ending` one, which the store discards anyway.
    if (toast.transitionStatus !== 'starting' && previousToastId === toast.id) {
      return;
    }

    if (previousToastId !== undefined) {
      // A retained root keeps component-local swipe state from its previous lifecycle;
      // clear it so the toast doesn't stay offset or exit in the swiped direction.
      setCurrentSwipeDirection(undefined);
      setInitialTransform(RESTING_TRANSFORM);
      setResolvedMovement(RESTING_MOVEMENT);
    }

    lastToastIdRef.current = toast.id;
    recalculateHeight();
  }, [recalculateHeight, toast.id, toast.transitionStatus]);

  function setResolvedMovement(nextMovement: Point) {
    movementRef.current = nextMovement;
    setMovement(nextMovement);
  }

  useIsoLayoutEffect(() => {
    return () => {
      gestureRef.current?.abortController.abort();
    };
  }, []);

  const handleSwipeEnd = useStableCallback((event: React.PointerEvent | PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.pointerId) {
      return;
    }

    gestureRef.current = null;
    gesture.abortController.abort();
    setIsSwiping(false);

    const { x, y } = movementRef.current;
    const dismissDirection =
      event.type === 'pointercancel' || gesture.cancelled
        ? undefined
        : getDismissDirection(swipeDirections, x, y, SWIPE_THRESHOLD);

    setCurrentSwipeDirection(dismissDirection);
    if (dismissDirection) {
      store.closeToast(toast.id);
    } else {
      setResolvedMovement(RESTING_MOVEMENT);
    }
  });

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) {
      return;
    }

    if (event.pointerType === 'touch') {
      store.pauseTimers();
    }

    const target = getTarget(event.nativeEvent) as HTMLElement | null;

    const isInteractiveElement = closest(
      target,
      `button,a,input,textarea,[role="button"],${TOAST_SWIPE_IGNORE_SELECTOR}`,
    );

    if (isInteractiveElement) {
      return;
    }

    const element = event.currentTarget;
    const { pointerId } = event;

    gestureRef.current?.abortController.abort();
    const abortController = new AbortController();
    gestureRef.current = {
      pointerId,
      abortController,
      start: null,
      lockedAxis: null,
      hasMoved: false,
      direction: undefined,
      maxDisplacement: 0,
      cancelBaseline: { x: event.clientX, y: event.clientY },
      cancelled: false,
    };

    setInitialTransform(getElementTransform(element));
    setResolvedMovement(RESTING_MOVEMENT);
    store.set('hovering', true);
    setIsSwiping(true);

    const doc = ownerDocument(element);
    doc.addEventListener('pointerup', handleSwipeEnd, { signal: abortController.signal });
    doc.addEventListener('pointercancel', handleSwipeEnd, { signal: abortController.signal });

    element.setPointerCapture?.(pointerId);
  }

  function handlePointerMove(event: React.PointerEvent) {
    const gesture = gestureRef.current;
    if (!gesture || event.pointerId !== gesture.pointerId) {
      return;
    }

    // Prevent text selection on Safari
    event.preventDefault();

    const position = { x: event.clientX, y: event.clientY };
    // Adjust the starting position to the current position on the first move
    // to account for the delay between pointerdown and the first pointermove on iOS.
    gesture.start ??= position;
    gesture.cancelBaseline = updateSwipeCancelBaseline(gesture.cancelBaseline, position, {
      x: event.movementX,
      y: event.movementY,
    });

    const deltaX = position.x - gesture.start.x;
    const deltaY = position.y - gesture.start.y;

    const hasHorizontal = swipeDirections.includes('left') || swipeDirections.includes('right');
    const hasVertical = swipeDirections.includes('up') || swipeDirections.includes('down');

    if (!gesture.hasMoved && Math.hypot(deltaX, deltaY) >= MIN_DRAG_THRESHOLD) {
      gesture.hasMoved = true;
      // Locking is only meaningful when both axes are swipeable; otherwise the single axis
      // already constrains the gesture.
      if (hasHorizontal && hasVertical) {
        gesture.lockedAxis = Math.abs(deltaX) > Math.abs(deltaY) ? 'horizontal' : 'vertical';
      }
    }

    const { direction, lockedAxis } = gesture;

    if (!direction) {
      const isHorizontal = lockedAxis
        ? lockedAxis === 'horizontal'
        : Math.abs(deltaX) >= Math.abs(deltaY);
      let candidate: SwipeDirection;
      if (isHorizontal) {
        candidate = deltaX > 0 ? 'right' : 'left';
      } else {
        candidate = deltaY > 0 ? 'down' : 'up';
      }

      // A locked axis without movement on it doesn't tell the direction yet.
      const isResolved = !lockedAxis || (isHorizontal ? deltaX : deltaY) !== 0;
      if (isResolved && swipeDirections.includes(candidate)) {
        gesture.direction = candidate;
        gesture.maxDisplacement = getDisplacement(candidate, deltaX, deltaY);
        setCurrentSwipeDirection(candidate);
      }
    } else {
      const displacement = getDisplacement(
        direction,
        position.x - gesture.cancelBaseline.x,
        position.y - gesture.cancelBaseline.y,
      );

      if (displacement > SWIPE_THRESHOLD) {
        gesture.cancelled = false;
      } else if (shouldCancelReverseSwipe(swipeDirections, gesture.maxDisplacement, displacement)) {
        // Mark that a change-of-mind has occurred
        gesture.cancelled = true;
      }
    }

    const damped = applyDirectionalDamping(deltaX, deltaY, swipeDirections);

    setResolvedMovement({
      x: hasHorizontal && lockedAxis !== 'vertical' ? damped.x : 0,
      y: hasVertical && lockedAxis !== 'horizontal' ? damped.y : 0,
    });
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    // `contains` is `false` while the root is detached.
    if (
      event.key === 'Escape' &&
      contains(rootRef.current, activeElement(ownerDocument(rootRef.current)))
    ) {
      store.closeToast(toast.id);
    }
  }

  React.useEffect(() => {
    const element = rootRef.current;
    if (!swipeEnabled || !element) {
      return undefined;
    }

    function preventDefaultTouchStart(event: TouchEvent) {
      if (!gestureRef.current || !contains(element, getTarget(event) as HTMLElement | null)) {
        return;
      }

      // React's pointermove preventDefault is not enough on iOS; this
      // non-passive touchmove listener blocks native scrolling while dragging.
      event.preventDefault();
    }

    return addEventListener(element, 'touchmove', preventDefaultTouchStart, { passive: false });
  }, [swipeEnabled]);

  const isHighPriority = toast.priority === 'high';
  const renderProps = getRenderElementProps(elementProps.render);
  const explicitAriaLabel = resolveRenderedAriaLabel(elementProps);
  const explicitAriaLabelledBy = (
    renderProps && 'aria-labelledby' in renderProps ? renderProps : elementProps
  )['aria-labelledby'];
  const hasExplicitLabel = Boolean(
    (typeof explicitAriaLabel === 'string' && explicitAriaLabel.trim().length > 0) ||
    (typeof explicitAriaLabelledBy === 'string' && explicitAriaLabelledBy.trim().length > 0),
  );
  const useDescriptionAsLabel = !titleId && !hasExplicitLabel;

  const defaultProps: HTMLProps = {
    role: isHighPriority ? 'alertdialog' : 'dialog',
    tabIndex: 0,
    'aria-modal': false,
    'aria-labelledby': titleId ?? (useDescriptionAsLabel ? descriptionId : undefined),
    'aria-describedby': useDescriptionAsLabel ? undefined : descriptionId,
    'aria-hidden': isHighPriority && !focused ? true : undefined,
    onPointerDown: swipeEnabled ? handlePointerDown : undefined,
    onPointerMove: swipeEnabled ? handlePointerMove : undefined,
    onPointerUp: swipeEnabled ? handleSwipeEnd : undefined,
    onPointerCancel: swipeEnabled ? handleSwipeEnd : undefined,
    onKeyDown: handleKeyDown,
    inert: inertValue(toast.limited),
    style: {
      transition: isSwiping ? 'none' : undefined,
      // While swiping, freeze the element at its current visual transform so it doesn't snap to the
      // end position.
      transform: isSwiping
        ? `translateX(${initialTransform.x + movement.x}px) translateY(${initialTransform.y + movement.y}px) scale(${initialTransform.scale})`
        : undefined,
      [ToastRootCssVars.swipeMovementX as string]: `${movement.x}px`,
      [ToastRootCssVars.swipeMovementY as string]: `${movement.y}px`,
      [ToastRootCssVars.index as string]:
        toast.transitionStatus === 'ending' ? domIndex : visibleIndex,
      [ToastRootCssVars.offsetY as string]: `${offsetY}px`,
      [ToastRootCssVars.height as string]: toast.height ? `${toast.height}px` : undefined,
    },
  };

  const toastRoot: ToastRootContext = React.useMemo(
    () => ({
      toast,
      setTitleId,
      setDescriptionId,
      recalculateHeight,
      visibleIndex,
      expanded,
    }),
    [toast, recalculateHeight, visibleIndex, expanded],
  );

  const state: ToastRootState = {
    transitionStatus: toast.transitionStatus,
    expanded,
    limited: toast.limited || false,
    type: toast.type,
    swiping: isSwiping,
    swipeDirection: currentSwipeDirection,
  };

  const element = useRenderElement('div', elementProps, {
    ref: [forwardedRef, rootRef],
    state,
    stateAttributesMapping: toastRootStateAttributesMapping,
    props: [defaultProps, elementProps],
  });

  return <ToastRootContext.Provider value={toastRoot}>{element}</ToastRootContext.Provider>;
});

export type ToastRootToastObject<Data extends object = any> = ToastObjectType<Data>;

export interface ToastRootState {
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
  /**
   * Whether the toasts in the viewport are expanded.
   */
  expanded: boolean;
  /**
   * Whether the toast was limited because the toast limit was exceeded.
   */
  limited: boolean;
  /**
   * The type of the toast.
   */
  type: string | undefined;
  /**
   * Whether the toast is being swiped.
   */
  swiping: boolean;
  /**
   * The direction the toast is being swiped.
   */
  swipeDirection: 'up' | 'down' | 'left' | 'right' | undefined;
}

export interface ToastRootProps extends BaseUIComponentProps<'div', ToastRootState> {
  /**
   * The toast to render.
   */
  toast: ToastRootToastObject<any>;
  /**
   * Direction(s) in which the toast can be swiped to dismiss.
   * @default ['down', 'right']
   */
  swipeDirection?:
    'up' | 'down' | 'left' | 'right' | ('up' | 'down' | 'left' | 'right')[] | undefined;
}

export namespace ToastRoot {
  export type ToastObject<Data extends object = any> = ToastRootToastObject<Data>;
  export type State = ToastRootState;
  export type Props = ToastRootProps;
}
