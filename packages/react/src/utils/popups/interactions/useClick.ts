'use client';
import * as React from 'react';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { getTarget } from '@base-ui/utils/shadowDom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { isTypeableElement } from '../element';
import { isMouseLikePointerType, isVirtualPointerEvent } from '../event';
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
   * reference element for the first time.
   * @default true
   */
  stickIfOpen?: boolean | undefined;
  /**
   * Schedules a touch press's open. Useful to allow the mobile viewport and keyboard to settle.
   */
  deferTouchOpen?: ((open: () => void) => void) | undefined;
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
  const frame = useAnimationFrame();
  const getProps = useStableCallback(() => props);
  // Captured by the handlers, as an earlier handler of the same press can commit a new value.
  const { toggle = true } = props;

  const elementProps = React.useMemo(() => {
    let pointerType: string | undefined;

    // The press is read right away, since a deferred open runs after later events.
    function prepareOpen(nativeEvent: MouseEvent, target: EventTarget | null, nextOpen: boolean) {
      const { deferTouchOpen, reason = REASONS.triggerPress } = getProps();
      const details = createChangeEventDetails(reason, nativeEvent, target as HTMLElement);
      const commit = () => store.setOpen(nextOpen, details);

      return nextOpen && pointerType === 'touch' && deferTouchOpen
        ? () => deferTouchOpen(commit)
        : commit;
    }

    function getNextOpen(event: React.MouseEvent, pressEventTypes: RegExp) {
      const { stickIfOpen = true } = getProps();
      const { openEvent } = store.context;
      return (
        !store.select('open') ||
        // Moving between triggers should always open the newly active one.
        store.select('anchorElement') !== event.currentTarget ||
        !toggle ||
        // Preserve hover/focus-opened popups until the matching click-like event closes them.
        (stickIfOpen && !!openEvent && !pressEventTypes.test(openEvent.type))
      );
    }

    function isMouseIgnored() {
      return getProps().ignoreMouse && isMouseLikePointerType(pointerType, true);
    }

    const reference: ElementProps['reference'] = {
      onPointerDown(event) {
        // Screen reader activations (Android TalkBack, desktop screen readers) report a
        // mouse-like `pointerType`, but `ignoreMouse` must not drop them: hover logic cannot
        // open for a virtual press since there is no real pointer movement to wait for.
        // Virtual `touch` presses (iOS VoiceOver) keep their type so `deferTouchOpen` applies.
        pointerType =
          isMouseLikePointerType(event.pointerType, true) &&
          isVirtualPointerEvent(event.nativeEvent)
            ? 'virtual'
            : event.pointerType;
      },
      onMouseDown(event) {
        // Ignore all buttons except for the "main" button.
        // https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/button
        if (event.button !== 0 || !getProps().event?.startsWith('mousedown') || isMouseIgnored()) {
          return;
        }

        const { nativeEvent, currentTarget } = event;
        const nextOpen = getNextOpen(event, /click|mousedown/);

        // Animations sometimes won't run on a typeable element if using a rAF.
        // Focus is always set on these elements.
        const target = getTarget(nativeEvent);
        if (isTypeableElement(target)) {
          prepareOpen(nativeEvent, target, nextOpen)();
          return;
        }

        // A screen reader press opens synchronously, so the popup's focus lands before the reader
        // re-syncs focus to its cursor, which would otherwise read as a stray move.
        if (pointerType === 'virtual') {
          // The reader only moves focus to its cursor after the press, so focus the trigger first.
          // Otherwise the popup records the previously focused element as where focus returns.
          // Like the browser's own mousedown focus, skip it when the default was prevented.
          if (!store.select('open') && !event.defaultPrevented) {
            (currentTarget as HTMLElement).focus({ preventScroll: true });
          }
          prepareOpen(nativeEvent, currentTarget, nextOpen)();
          return;
        }

        // Wait until focus is set on the element. This is an alternative to
        // `event.preventDefault()` to avoid :focus-visible from appearing when using a pointer.
        frame.request(prepareOpen(nativeEvent, currentTarget, nextOpen));
      },
      onClick(event) {
        const { event: eventOption } = getProps();

        if (eventOption === 'mousedown-only') {
          return;
        }

        if (eventOption === 'mousedown' && pointerType) {
          pointerType = undefined;
          return;
        }

        if (!isMouseIgnored()) {
          prepareOpen(
            event.nativeEvent,
            event.currentTarget,
            getNextOpen(event, /click|mousedown|key(down|up)/),
          )();
        }
      },
      onKeyDown() {
        pointerType = undefined;
      },
    };

    return { reference };
  }, [store, getProps, frame, toggle]);

  return props.enabled === false ? EMPTY_OBJECT : elementProps;
}
