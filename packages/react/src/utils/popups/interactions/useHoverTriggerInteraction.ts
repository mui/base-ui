'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { contains } from '@base-ui/utils/shadowDom';
import { isElement } from '@floating-ui/utils/dom';
import { REASONS } from '../../../internals/reasons';
import type { FloatingUIOpenChangeDetails, HTMLProps } from '../../../internals/types';
import type { Delay, PopupInteractionStore } from '../types';
import { getHoverIntent } from './hoverIntent';
import type { HoverIntentTriggerOptions } from './hoverIntent';
import type { HandleClose, HandleCloseContextBase } from './useHoverShared';

export interface UseHoverTriggerInteractionProps {
  enabled?: boolean | undefined;
  handleClose?: HandleClose | null | undefined;
  restMs?: number | (() => number) | undefined;
  delay?: Delay | (() => Delay) | undefined;
  move?: boolean | undefined;
  mouseOnly?: boolean | undefined;
  /**
   * Whether the hook controls the active trigger. When false, the props are
   * returned under the `trigger` key so they can be applied to inactive
   * triggers via `getTriggerProps`.
   * @default true
   */
  isActiveTrigger?: boolean | undefined;
  triggerElementRef?: Readonly<React.RefObject<Element | null>> | undefined;
  getHandleCloseContext?: (() => HandleCloseContextBase | null) | undefined;
  /**
   * Called before each hover-driven open attempt (immediate, delayed, and rest-ms
   * paths). Return `false` to veto; any other return value permits the open.
   */
  shouldOpen?: (() => boolean) | undefined;
  /**
   * Regression workaround (#5152): also cancels a pending hover-open from the
   * trigger's `mouseout`, backing up a `mouseleave` that Chrome can drop during
   * a fast pointer sweep and leave a submenu stuck open.
   *
   * WARNING: only enable on single-trigger, hover-driven roots (e.g.
   * `Menu.SubmenuTrigger`). It skips the `isClickLikeOpenEvent()` and
   * `isTargetInsideEnabledTrigger()` checks `mouseleave` applies, so on a
   * multi-trigger or click-driven root it cancels legitimate opens/closes.
   * @default false
   */
  guardStaleOpen?: boolean | undefined;
}

const EMPTY_REF: Readonly<React.RefObject<Element | null>> = { current: null };

/**
 * Provides hover interactions that should be attached to trigger elements.
 */
export function useHoverTriggerInteraction(
  store: PopupInteractionStore,
  props: UseHoverTriggerInteractionProps = {},
): HTMLProps | undefined {
  const {
    enabled = true,
    delay = 0,
    handleClose = null,
    mouseOnly = false,
    restMs = 0,
    move = true,
    triggerElementRef = EMPTY_REF,
    isActiveTrigger = true,
    getHandleCloseContext,
    shouldOpen: shouldOpenProp,
    guardStaleOpen = false,
  } = props;

  const { events } = store.context;

  const intent = getHoverIntent(store);
  const isHoverCloseActiveRef = React.useRef(false);
  // Moves the native listeners to another element. Set while the listener effect is active.
  const moveListenersRef = React.useRef<((trigger: Element) => void) | null>(null);

  const handleCloseRef = useValueAsRef(handleClose);
  const delayRef = useValueAsRef(delay);
  const restMsRef = useValueAsRef(restMs);
  const enabledRef = useValueAsRef(enabled);
  const shouldOpenRef = useValueAsRef(shouldOpenProp);

  const checkShouldOpen = useStableCallback(() => {
    return shouldOpenRef.current?.() !== false;
  });

  if (isActiveTrigger) {
    // eslint-disable-next-line no-underscore-dangle
    intent.handleCloseOptions = handleClose?.__options;
  }

  // Clears the timers and the safe polygon when the trigger unmounts or moves to another store,
  // such as a detached trigger moving from its handle's fallback store to the Root's.
  React.useEffect(
    () => () => {
      intent.cancelPendingOpen();
      intent.stopSafePolygon();
    },
    [intent],
  );

  // When closing before opening, clear the delay timeouts to cancel it
  // from showing.
  React.useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    function onOpenChangeLocal(details: FloatingUIOpenChangeDetails) {
      if (!details.open) {
        isHoverCloseActiveRef.current = details.reason === REASONS.triggerHover;
        intent.cancel();
      } else {
        isHoverCloseActiveRef.current = false;
      }
    }

    events.on('openChange', onOpenChangeLocal);
    return () => {
      events.off('openChange', onOpenChangeLocal);
    };
  }, [enabled, events, intent]);

  // A ref change does not re-render, so after each commit move the listeners to the element the
  // trigger renders now (for example, after a `render` change). This schedules no render.
  useIsoLayoutEffect(() => {
    const trigger = triggerElementRef.current;
    if (trigger) {
      moveListenersRef.current?.(trigger);
    }
  });

  React.useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    const options: HoverIntentTriggerOptions = {
      delay: delayRef,
      restMs: restMsRef,
      handleClose: handleCloseRef,
      enabled: enabledRef,
      isHoverCloseActive: isHoverCloseActiveRef,
      triggerElementRef,
      mouseOnly,
      shouldOpen: checkShouldOpen,
      getHandleCloseContext,
    };

    function onMouseEnter(event: MouseEvent) {
      intent.onTriggerMouseEnter(event, options);
    }

    function onMouseLeave(event: MouseEvent) {
      intent.onTriggerMouseLeave(event, options);
    }

    function addListeners(trigger: Element) {
      // Backup cancellation for Chrome's dropped `mouseleave` — see `guardStaleOpen`.
      function onMouseOut(event: MouseEvent) {
        if (contains(trigger, event.relatedTarget as Element | null)) {
          return; // moved within the trigger's own subtree
        }
        intent.cancelPendingOpen();
      }

      return mergeCleanups(
        move && addEventListener(trigger, 'mousemove', onMouseEnter, { once: true }),
        addEventListener(trigger, 'mouseenter', onMouseEnter),
        addEventListener(trigger, 'mouseleave', onMouseLeave),
        guardStaleOpen && addEventListener(trigger, 'mouseout', onMouseOut),
      );
    }

    let listenerTarget =
      triggerElementRef.current ?? (isActiveTrigger ? store.select('anchorElement') : null);
    let removeListeners = isElement(listenerTarget) ? addListeners(listenerTarget) : undefined;

    moveListenersRef.current = (trigger) => {
      if (trigger === listenerTarget) {
        return;
      }
      if (removeListeners) {
        removeListeners();
        // A pending open from the replaced element would open from a detached trigger.
        intent.cancelPendingOpen();
      }
      listenerTarget = trigger;
      removeListeners = addListeners(trigger);
    };

    return () => {
      moveListenersRef.current = null;
      removeListeners?.();
    };
  }, [
    delayRef,
    store,
    enabled,
    handleCloseRef,
    intent,
    isActiveTrigger,
    mouseOnly,
    move,
    restMsRef,
    triggerElementRef,
    enabledRef,
    getHandleCloseContext,
    checkShouldOpen,
    guardStaleOpen,
  ]);

  return React.useMemo<HTMLProps | undefined>(() => {
    if (!enabled) {
      return undefined;
    }

    function setPointerRef(event: React.PointerEvent) {
      intent.pointerType = event.pointerType;
    }

    return {
      onPointerDown: setPointerRef,
      onPointerEnter: setPointerRef,
      onMouseMove(event) {
        intent.onTriggerMouseMove(event, {
          restMs: restMsRef,
          mouseOnly,
          shouldOpen: checkShouldOpen,
        });
      },
    };
  }, [enabled, intent, mouseOnly, restMsRef, checkShouldOpen]);
}
