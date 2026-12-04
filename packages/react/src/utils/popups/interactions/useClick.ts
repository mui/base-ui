'use client';
import * as React from 'react';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { getTarget } from '@base-ui/utils/shadowDom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { isTypeableElement } from '../element';
import {
  guardPopupKey,
  isClickLikeEvent,
  isMouseLikePointerType,
  isVirtualPointerEvent,
} from '../event';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';

export interface UseClickProps {
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * The type of event to use to determine a “click” with mouse input.
   * Keyboard clicks work as normal.
   * @default 'click'
   */
  event?: 'click' | 'mousedown' | 'mousedown-only' | undefined;
  /**
   * Whether to toggle the open state with repeated clicks.
   * @default true
   */
  toggle?: boolean | undefined;
  /**
   * Whether to ignore the logic for mouse input (for example, if `useHover()`
   * is also being used).
   * @default false
   */
  ignoreMouse?: boolean | undefined;
  /**
   * If already open from another event such as the `useHover()` Hook,
   * determines whether to keep the floating element open when clicking the
   * reference element for the first time. A getter is read when the press is handled.
   * @default true
   */
  stickIfOpen?: boolean | (() => boolean) | undefined;
  /**
   * Touch-only delay (ms) before opening. Useful to allow mobile viewport/keyboard to settle.
   * @default 0
   */
  touchOpenDelay?: number | undefined;
  /**
   * The reason for the click.
   * @default REASONS.triggerPress
   */
  reason?: typeof REASONS.triggerPress | typeof REASONS.inputPress | undefined;
}

/**
 * Opens or closes the floating element when clicking the reference element.
 * @see https://floating-ui.com/docs/useClick
 */
export function useClick(store: PopupInteractionStore, props: UseClickProps = {}): ElementProps {
  const {
    enabled = true,
    event: eventOption = 'click',
    toggle = true,
    ignoreMouse = false,
    stickIfOpen = true,
    touchOpenDelay = 0,
    reason = REASONS.triggerPress,
  } = props;

  const pointerTypeRef = React.useRef<'mouse' | 'pen' | 'touch' | 'virtual'>(undefined);
  const keyOriginsRef = React.useRef({});
  const frame = useAnimationFrame();
  const touchOpenTimeout = useTimeout();

  const reference: ElementProps['reference'] = React.useMemo(() => {
    function handlePress(event: React.MouseEvent<Element>) {
      const pointerType = pointerTypeRef.current;
      const mouseDown = event.type === 'mousedown';
      if (mouseDown) {
        if (event.button !== 0 || eventOption === 'click') {
          return;
        }
      } else if (eventOption === 'mousedown-only') {
        return;
      } else if (eventOption === 'mousedown' && pointerType) {
        pointerTypeRef.current = undefined;
        return;
      }

      if (ignoreMouse && isMouseLikePointerType(pointerType, true)) {
        return;
      }

      const open = store.select('open');
      const openEvent = store.context.openEvent;
      const currentTarget = event.currentTarget as HTMLElement;
      const nativeEvent = event.nativeEvent;
      // An inactive trigger opens its own popup. A hover- or focus-opened popup can also
      // stay open on the first press of its active trigger.
      const nextOpen =
        !open ||
        !toggle ||
        store.select('anchorElement') !== currentTarget ||
        Boolean(
          openEvent &&
          (typeof stickIfOpen === 'function' ? stickIfOpen() : stickIfOpen) &&
          !isClickLikeEvent(openEvent, !mouseDown),
        );

      let pressedElement = currentTarget;
      function commit() {
        const details = createChangeEventDetails(reason, nativeEvent, pressedElement);
        const setOpen = () => store.setOpen(nextOpen, details);
        if (nextOpen && pointerType === 'touch' && touchOpenDelay > 0) {
          touchOpenTimeout.start(touchOpenDelay, setOpen);
        } else {
          setOpen();
        }
      }

      if (mouseDown) {
        const target = getTarget(nativeEvent);
        if (isTypeableElement(target)) {
          pressedElement = target as HTMLElement;
        } else if (pointerType !== 'virtual') {
          // Let the browser focus the trigger before opening, preserving :focus-visible.
          frame.request(commit);
          return;
        } else if (!open && !event.defaultPrevented) {
          // Screen reader presses need focus on the trigger before opening synchronously.
          currentTarget.focus({ preventScroll: true });
        }
      }
      commit();
    }

    function handleKeyCapture(event: React.KeyboardEvent) {
      guardPopupKey(event.nativeEvent, event.currentTarget, keyOriginsRef.current);
    }

    return {
      onPointerDown(event) {
        // Screen reader activations (Android TalkBack, desktop screen readers) report a
        // mouse-like `pointerType`, but `ignoreMouse` must not drop them: hover logic cannot
        // open for a virtual press since there is no real pointer movement to wait for.
        // Virtual `touch` presses (iOS VoiceOver) keep their type so `touchOpenDelay` applies.
        pointerTypeRef.current =
          isMouseLikePointerType(event.pointerType, true) &&
          isVirtualPointerEvent(event.nativeEvent)
            ? 'virtual'
            : event.pointerType;
      },
      onMouseDown: handlePress,
      onClick: handlePress,
      onKeyDown() {
        pointerTypeRef.current = undefined;
      },
      onKeyDownCapture: handleKeyCapture,
      onKeyUpCapture: handleKeyCapture,
      onFocus() {
        keyOriginsRef.current = {};
      },
    };
  }, [
    eventOption,
    ignoreMouse,
    reason,
    store,
    stickIfOpen,
    toggle,
    frame,
    touchOpenTimeout,
    touchOpenDelay,
  ]);

  return React.useMemo(() => (enabled ? { reference } : EMPTY_OBJECT), [enabled, reference]);
}
