'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { ownerDocument } from '@base-ui/utils/owner';
import { clamp } from '@base-ui/utils/clamp';
import { useDialogRootContext } from '../../dialog/root/DialogRootContext';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import type { StateAttributesMapping } from '../../internals/getStateAttributesProps';
import { NOOP } from '../../internals/noop';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { getDisplacement, useSwipeDismiss } from '../../utils/useSwipeDismiss';
import type { SwipeDirection } from '../../utils/useSwipeDismiss';
import { getElementTransform } from '../../utils/getElementTransform';
import * as DrawerPopupCssVars from '../popup/DrawerPopupCssVars';
import * as DrawerPopupDataAttributes from '../popup/DrawerPopupDataAttributes';
import { setSwipeProgressStyles } from '../utils/setSwipeProgressStyles';
import { useDrawerRootContext } from '../root/DrawerRootContext';
import type { DrawerSwipeDirection } from '../root/DrawerRootContext';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { useTriggerRegistration } from '../../utils/popups/popupStoreUtils';
import { useDrawerProviderContext } from '../provider/DrawerProviderContext';
import { isVirtualClick } from '../../utils/popups/event';
import { popupStateMapping } from '../../utils/popups/popupStateMapping';
import * as DrawerSwipeAreaDataAttributes from './DrawerSwipeAreaDataAttributes';

const DEFAULT_SWIPE_OPEN_RATIO = 0.5;
const MIN_SWIPE_START_DISTANCE = 1;
const VELOCITY_THRESHOLD = 0.1;
const FALLBACK_SWIPE_OPEN_THRESHOLD = 40;

const stateAttributesMapping: StateAttributesMapping<DrawerSwipeAreaState> = {
  open: popupStateMapping.open,
  swipeDirection(value) {
    return { [DrawerSwipeAreaDataAttributes.swipeDirection]: value };
  },
};

const oppositeSwipeDirection: Record<DrawerSwipeDirection, DrawerSwipeDirection> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

/**
 * An invisible area that listens for swipe gestures to open the drawer.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Drawer](https://base-ui.com/react/components/drawer)
 */
export const DrawerSwipeArea = React.forwardRef(function DrawerSwipeArea(
  componentProps: DrawerSwipeArea.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render,
    className,
    style,
    disabled = false,
    swipeDirection: swipeDirectionProp,
    ...elementProps
  } = componentProps;

  const store = useDialogRootContext();
  const { swipeDirection, frontmostHeight, swipeAreaActiveRef } = useDrawerRootContext();
  const providerContext = useDrawerProviderContext();

  const [swipeActive, setSwipeActive] = React.useState(false);

  const swipeAreaRef = React.useRef<HTMLDivElement>(null);
  const swipeStartEventRef = React.useRef<PointerEvent | TouchEvent | null>(null);
  const openedBySwipeRef = React.useRef(false);
  // Kept on both axes, as `swipeDirection` can change during the swipe.
  const dragDeltaRef = React.useRef({ deltaX: 0, deltaY: 0 });
  const closedOffsetRef = React.useRef(0);
  // Non-null while the swipe movement styles are applied.
  const swipePopupElementRef = React.useRef<HTMLElement | null>(null);
  const swipeBackdropElementRef = React.useRef<HTMLElement | null>(null);
  const popupTransitionRef = React.useRef('');
  const releaseGuardCleanupRef = React.useRef<() => void>(NOOP);

  const swipeAreaId = useBaseUiId(componentProps.id);
  const registerTrigger = useTriggerRegistration(swipeAreaId, store);

  // `registerTrigger` is stable, so the ref does not re-fire when the id changes: re-register the
  // rendered element here instead. On React 17 the id also starts out `undefined`, so this is what
  // registers the swipe area at all.
  useIsoLayoutEffect(() => {
    registerTrigger(swipeAreaRef.current);
    return () => registerTrigger(null);
  }, [registerTrigger, swipeAreaId, store]);

  const open = store.useState('open');

  const resolvedSwipeDirection = swipeDirectionProp ?? oppositeSwipeDirection[swipeDirection];
  const dismissDirection = oppositeSwipeDirection[resolvedSwipeDirection];
  // The open and dismiss directions share an axis.
  const isHorizontal = dismissDirection === 'left' || dismissDirection === 'right';
  const enabled = !disabled && (!open || swipeActive);

  function enableDismissAfterRelease() {
    releaseGuardCleanupRef.current();

    const doc = ownerDocument(swipeAreaRef.current);

    function restore(event?: MouseEvent) {
      // The gesture's trailing release click is the one physical click with no `pointerdown` of
      // its own. Ignore it and keep waiting, so it cannot dismiss the drawer it just opened,
      // while a click-only activation (keyboard or assistive tech) still re-enables in time.
      if (event?.type === 'click' && event.detail !== 0 && !isVirtualClick(event)) {
        return;
      }

      releaseGuardCleanupRef.current = NOOP;
      doc.removeEventListener('pointerdown', restore, true);
      doc.removeEventListener('click', restore, true);
      store.context.outsidePressEnabledRef.current = true;
    }

    // The pointerup that ends a swipe-open gesture synthesizes a `click`. When the drag released
    // outside the popup (e.g. it was dragged past the popup's size), that click would be treated as
    // an outside press and immediately dismiss the drawer that was just opened. Keep outside-press
    // dismissal disabled until the next interaction that isn't that release click: a deliberate
    // outside press starts with a `pointerdown`, and a click-only activation (keyboard or
    // assistive tech) is distinguishable from a physical release. This is deterministic, unlike
    // re-enabling on a timer that can race the synthesized click and dismiss at random.
    //
    // `restore` runs in document capture, ahead of floating-ui's own outside-press check (which
    // happens on the event target, after capture), so the triggering press still dismisses.
    releaseGuardCleanupRef.current = restore;
    doc.addEventListener('pointerdown', restore, true);
    doc.addEventListener('click', restore, true);
  }

  function getPopupSize() {
    const popupElement = store.context.popupRef.current;
    return popupElement?.[isHorizontal ? 'offsetWidth' : 'offsetHeight'] ?? 0;
  }

  function resolveClosedOffset(popupElement: HTMLElement) {
    const size = getPopupSize();
    const transform = getElementTransform(popupElement);
    const transformOffset = Math.abs(isHorizontal ? transform.x : transform.y);
    return transformOffset > 0.5 ? Math.min(size, transformOffset) : size;
  }

  function applySwipeMovement() {
    const popupElement = store.context.popupRef.current;
    if (!popupElement || !store.select('open') || !store.state.mounted) {
      return;
    }

    closedOffsetRef.current ||= resolveClosedOffset(popupElement);
    const closedOffset = closedOffsetRef.current;
    if (!closedOffset) {
      return;
    }

    const { deltaX, deltaY } = dragDeltaRef.current;
    const displacement = Math.max(0, getDisplacement(resolvedSwipeDirection, deltaX, deltaY));
    const dampedDisplacement =
      displacement > closedOffset
        ? closedOffset + Math.sqrt(displacement - closedOffset)
        : displacement;
    const remaining = closedOffset - dampedDisplacement;
    const movement =
      dismissDirection === 'left' || dismissDirection === 'up' ? -remaining : remaining;
    const openProgress = clamp(displacement / closedOffset, 0, 1);
    const height = openProgress > 0 ? frontmostHeight : 0;

    if (swipePopupElementRef.current !== popupElement) {
      swipePopupElementRef.current = popupElement;
      popupTransitionRef.current = popupElement.style.transition;
    }
    popupElement.style.setProperty(
      DrawerPopupCssVars.swipeMovementX,
      `${isHorizontal ? movement : 0}px`,
    );
    popupElement.style.setProperty(
      DrawerPopupCssVars.swipeMovementY,
      `${isHorizontal ? 0 : movement}px`,
    );
    popupElement.setAttribute(DrawerPopupDataAttributes.swiping, '');
    popupElement.style.transition = 'none';

    const backdropElement = store.context.backdropRef.current;
    swipeBackdropElementRef.current = backdropElement;
    backdropElement?.setAttribute(DrawerPopupDataAttributes.swiping, '');
    // `openProgress` is within [0, 1], so its complement is too.
    setSwipeProgressStyles(backdropElement, 1 - openProgress, height);

    providerContext?.visualStateStore.set({
      swipeProgress: openProgress,
      frontmostHeight: height,
    });
    swipeAreaActiveRef.current = true;
  }

  function clearSwipeStyles() {
    providerContext?.visualStateStore.set({ swipeProgress: 0, frontmostHeight: 0 });
    swipeAreaActiveRef.current = false;

    const popupElement = swipePopupElementRef.current;
    if (!popupElement) {
      return;
    }

    popupElement.style.removeProperty(DrawerPopupCssVars.swipeMovementX);
    popupElement.style.removeProperty(DrawerPopupCssVars.swipeMovementY);
    popupElement.style.transition = popupTransitionRef.current;
    popupElement.removeAttribute(DrawerPopupDataAttributes.swiping);

    const backdropElement = swipeBackdropElementRef.current;
    backdropElement?.removeAttribute(DrawerPopupDataAttributes.swiping);
    setSwipeProgressStyles(backdropElement, 0, 0);

    swipePopupElementRef.current = null;
    swipeBackdropElementRef.current = null;
  }

  function setDrawerOpen(nextOpen: boolean, event: PointerEvent | TouchEvent) {
    store.setOpen(nextOpen, createChangeEventDetails(REASONS.swipe, event, swipeAreaRef.current!));
  }

  const resetSwipeInteraction = useStableCallback((hadSwipe: boolean) => {
    swipeStartEventRef.current = null;
    openedBySwipeRef.current = false;
    closedOffsetRef.current = 0;
    setSwipeActive(false);
    if (hadSwipe) {
      enableDismissAfterRelease();
    }
    clearSwipeStyles();
  });

  const swipe = useSwipeDismiss({
    enabled,
    directions: [resolvedSwipeDirection],
    elementRef: swipeAreaRef,
    trackDrag: false,
    movementCssVars: {
      x: DrawerPopupCssVars.swipeMovementX,
      y: DrawerPopupCssVars.swipeMovementY,
    },
    onSwipeStart(event) {
      releaseGuardCleanupRef.current();
      store.context.outsidePressEnabledRef.current = false;
      swipeStartEventRef.current = event;
      openedBySwipeRef.current = false;
      setSwipeActive(true);
    },
    onProgress(_progress, details) {
      const swipeStartEvent = swipeStartEventRef.current;
      if (!details || !swipeStartEvent) {
        return;
      }

      dragDeltaRef.current = details;

      if (details.direction !== resolvedSwipeDirection) {
        return;
      }

      if (!openedBySwipeRef.current) {
        const displacement = getDisplacement(
          resolvedSwipeDirection,
          details.deltaX,
          details.deltaY,
        );
        if (displacement < MIN_SWIPE_START_DISTANCE) {
          return;
        }

        if (!store.select('open')) {
          openedBySwipeRef.current = true;
          setDrawerOpen(true, swipeStartEvent);
        }
      }

      applySwipeMovement();
    },
    onRelease({ event, direction, deltaX, deltaY, releaseVelocityX, releaseVelocityY }) {
      const displacement = getDisplacement(resolvedSwipeDirection, deltaX, deltaY);
      const releaseVelocity = getDisplacement(
        resolvedSwipeDirection,
        releaseVelocityX,
        releaseVelocityY,
      );
      const threshold = getPopupSize() * DEFAULT_SWIPE_OPEN_RATIO || FALLBACK_SWIPE_OPEN_THRESHOLD;
      const shouldOpen =
        direction === resolvedSwipeDirection &&
        (displacement >= threshold || releaseVelocity >= VELOCITY_THRESHOLD) &&
        !disabled;

      // Opens a drawer that is still closed, or closes one this swipe opened.
      if (shouldOpen ? !store.select('open') : openedBySwipeRef.current && store.select('open')) {
        setDrawerOpen(shouldOpen, event);
      }

      resetSwipeInteraction(true);

      return false;
    },
    onCancel() {
      resetSwipeInteraction(true);
    },
  });

  const resetSwipe = swipe.reset;

  // The commit that opens the drawer re-renders the popup, resetting `--swipe-movement-*` to `0px`
  // (the viewport isn't swiping). Re-assert after the DOM mutation but before paint. No deps: must
  // run on every commit the swipe area participates in.
  useIsoLayoutEffect(() => {
    if (swipeActive && swipePopupElementRef.current) {
      applySwipeMovement();
    }
  });

  useIsoLayoutEffect(() => {
    if (!enabled) {
      resetSwipe();
      resetSwipeInteraction(swipeActive);
    }
  }, [enabled, resetSwipeInteraction, resetSwipe, swipeActive]);

  React.useEffect(() => {
    return () => {
      releaseGuardCleanupRef.current();
      store.context.outsidePressEnabledRef.current = true;
    };
  }, [store]);

  const state: DrawerSwipeAreaState = {
    open,
    swiping: swipe.swiping,
    swipeDirection: resolvedSwipeDirection,
    disabled,
  };

  return useRenderElement('div', componentProps, {
    state,
    ref: [forwardedRef, swipeAreaRef, registerTrigger],
    stateAttributesMapping,
    props: [
      {
        role: 'presentation',
        'aria-hidden': true,
        style: {
          pointerEvents: !enabled ? 'none' : undefined,
          touchAction: isHorizontal ? 'pan-y' : 'pan-x',
        },
        ...swipe.pointerProps,
        onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
          if (event.pointerType === 'touch') {
            return;
          }
          swipe.pointerProps.onPointerDown?.(event);

          // Prevent native text selection/drag gestures from competing with swipe-open dragging.
          if (event.cancelable) {
            event.preventDefault();
          }
        },
      },
      swipe.touchProps,
      swipeAreaId ? { id: swipeAreaId } : undefined,
      elementProps,
    ],
  });
});

export interface DrawerSwipeAreaProps extends BaseUIComponentProps<'div', DrawerSwipeAreaState> {
  /**
   * Whether the swipe area is disabled.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * The swipe direction that opens the drawer.
   * Defaults to the opposite of `Drawer.Root` `swipeDirection`.
   */
  swipeDirection?: DrawerSwipeDirection | undefined;
}

export interface DrawerSwipeAreaState {
  /**
   * Whether the drawer is currently open.
   */
  open: boolean;
  /**
   * Whether the swipe area is currently being swiped.
   */
  swiping: boolean;
  /**
   * The swipe direction that opens the drawer.
   */
  swipeDirection: SwipeDirection;
  /**
   * Whether the swipe area is disabled.
   */
  disabled: boolean;
}

export namespace DrawerSwipeArea {
  export type Props = DrawerSwipeAreaProps;
  export type State = DrawerSwipeAreaState;
}
