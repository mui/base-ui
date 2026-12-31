'use client';
import * as React from 'react';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { getTarget } from '@base-ui/utils/shadowDom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { isTypeableElement } from '../element';
import { isClickLikeEvent, isMouseLikePointerType, isVirtualPointerEvent } from '../event';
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
  const frame = useAnimationFrame();
  const touchOpenTimeout = useTimeout();

  const reference: ElementProps['reference'] = React.useMemo(() => {
    /**
     * Returns the callback that requests the open change of a press. Whether it opens or closes is
     * decided right away, even when the callback runs later.
     */
    function createPress(
      event: React.MouseEvent,
      isClickLike: (openEvent: Event) => boolean,
      trigger = event.currentTarget as HTMLElement,
    ) {
      const { nativeEvent } = event;
      const { openEvent } = store.context;
      const pointerType = pointerTypeRef.current;

      const nextOpen =
        !store.select('open') ||
        // Moving between triggers should always open the newly active one.
        store.select('anchorElement') !== event.currentTarget ||
        // Non-toggle mode never closes on a repeated trigger press.
        !toggle ||
        // Preserve hover/focus-opened popups until the matching click-like event closes them.
        (!!openEvent &&
          (typeof stickIfOpen === 'function' ? stickIfOpen() : stickIfOpen) &&
          !isClickLike(openEvent));

      return () => {
        const details = createChangeEventDetails(reason, nativeEvent, trigger);

        if (nextOpen && pointerType === 'touch' && touchOpenDelay > 0) {
          touchOpenTimeout.start(touchOpenDelay, () => store.setOpen(true, details));
        } else {
          store.setOpen(nextOpen, details);
        }
      };
    }

    function isIgnored() {
      return ignoreMouse && isMouseLikePointerType(pointerTypeRef.current, true);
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
      onMouseDown(event) {
        // Ignore all buttons except for the "main" button.
        // https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/button
        if (event.button !== 0 || eventOption === 'click' || isIgnored()) {
          return;
        }

        const target = getTarget(event.nativeEvent);
        const isTypeable = isTypeableElement(target);

        const press = createPress(
          event,
          (openEvent) => openEvent.type === 'click' || openEvent.type === 'mousedown',
          // A virtual press may target a descendant of the trigger; the trigger is what opened.
          isTypeable ? (target as HTMLElement) : undefined,
        );

        // Animations sometimes won't run on a typeable element if using a rAF.
        // Focus is always set on these elements. For touch, we may delay opening.
        // A screen reader press opens synchronously, so the popup's focus lands before the reader
        // re-syncs focus to its cursor, which would otherwise read as a stray move.
        if (isTypeable || pointerTypeRef.current === 'virtual') {
          // The reader only moves focus to its cursor after the press, so focus the trigger first.
          // Otherwise the popup records the previously focused element as where focus returns.
          // Like the browser's own mousedown focus, skip it when the default was prevented.
          if (!store.select('open') && !isTypeable && !event.defaultPrevented) {
            (event.currentTarget as HTMLElement).focus({ preventScroll: true });
          }

          press();
          return;
        }

        // Wait until focus is set on the element. This is an alternative to
        // `event.preventDefault()` to avoid :focus-visible from appearing when using a pointer.
        frame.request(press);
      },
      onClick(event) {
        if (eventOption === 'mousedown-only') {
          return;
        }

        if (eventOption === 'mousedown' && pointerTypeRef.current) {
          pointerTypeRef.current = undefined;
          return;
        }

        if (!isIgnored()) {
          createPress(event, isClickLikeEvent)();
        }
      },
      onKeyDown() {
        pointerTypeRef.current = undefined;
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
