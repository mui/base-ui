'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { platform } from '@base-ui/utils/platform';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { ownerDocument } from '@base-ui/utils/owner';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { getWindow, isElement, isHTMLElement } from '@floating-ui/utils/dom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { createAttribute } from '../createAttribute';
import { isTargetInsideEnabledTrigger, isTypeableElement, matchesFocusVisible } from '../element';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';

const isMacSafari = platform.os.mac && platform.engine.webkit;

export interface UseFocusProps {
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * Waits for the specified time before opening.
   * @default undefined
   */
  delay?: number | undefined;
}

/**
 * Opens the floating element while the reference element has focus, like CSS
 * `:focus`.
 * @see https://floating-ui.com/docs/useFocus
 */
export function useFocus(store: PopupInteractionStore, props: UseFocusProps = {}): ElementProps {
  const { enabled = true, delay } = props;

  // The trigger that must not open the popup again when focus returns to it, after Escape, a press
  // or leaving the window.
  const blockedReferenceRef = React.useRef<Element | null>(null);
  const keyboardModalityRef = React.useRef(true);

  const timeout = useTimeout();

  React.useEffect(() => {
    if (!enabled) {
      blockFocusRef.current = false;
      blockedReferenceRef.current = null;
      return undefined;
    }

    const { events } = store.context;
    const win = getWindow(store.select('anchorElement'));

    // If the reference was focused and the user left the tab/window, and the
    // floating element was not open, the focus should be blocked when they
    // return to the tab/window.
    function onBlur() {
      const domReference = store.select('anchorElement');
      if (
        !store.select('open') &&
        isHTMLElement(domReference) &&
        domReference === activeElement(ownerDocument(domReference))
      ) {
        blockedReferenceRef.current = domReference;
      }
    }

    function onKeyDown() {
      keyboardModalityRef.current = true;
    }

    function onPointerDown() {
      keyboardModalityRef.current = false;
    }

    function onOpenChange(details: FloatingUIOpenChangeDetails) {
      if (details.reason === REASONS.triggerPress || details.reason === REASONS.escapeKey) {
        blockedReferenceRef.current = store.select('anchorElement') ?? blockedReferenceRef.current;
      }
    }

    events.on('openChange', onOpenChange);

    return mergeCleanups(
      () => events.off('openChange', onOpenChange),
      addEventListener(win, 'blur', onBlur),
      isMacSafari && addEventListener(win, 'keydown', onKeyDown, true),
      isMacSafari && addEventListener(win, 'pointerdown', onPointerDown, true),
    );
  }, [store, enabled]);

  const reference: ElementProps['reference'] = React.useMemo(() => {
    function resetBlockedFocus() {
      blockedReferenceRef.current = null;
    }

    return {
      onMouseLeave: resetBlockedFocus,
      onFocus(event) {
        const { nativeEvent, currentTarget, relatedTarget } = event;

        if (blockedReferenceRef.current === currentTarget) {
          return;
        }

        resetBlockedFocus();

        const target = getTarget(nativeEvent);

        if (isElement(target)) {
          // Safari fails to match `:focus-visible` if focus was initially
          // outside the document.
          if (isMacSafari && !relatedTarget) {
            if (!keyboardModalityRef.current && !isTypeableElement(target)) {
              return;
            }
          } else if (!matchesFocusVisible(target)) {
            return;
          }
        }

        function open() {
          store.setOpen(
            true,
            createChangeEventDetails(
              REASONS.triggerFocus,
              nativeEvent,
              currentTarget as HTMLElement,
            ),
          );
        }

        if (
          !delay ||
          // Focus moved from another trigger.
          (store.select('open') &&
            isTargetInsideEnabledTrigger(relatedTarget, store.context.triggerElements))
        ) {
          open();
          return;
        }

        timeout.start(delay, () => {
          if (!blockedReferenceRef.current) {
            open();
          }
        });
      },
      onBlur(event) {
        resetBlockedFocus();

        const { relatedTarget, nativeEvent } = event;

        // Hit the non-modal focus management portal guard. Focus will be
        // moved into the floating element immediately after.
        const movedToFocusGuard =
          isElement(relatedTarget) &&
          relatedTarget.hasAttribute(createAttribute('focus-guard')) &&
          relatedTarget.getAttribute('data-type') === 'outside';

        // Wait for the window blur listener to fire.
        timeout.start(0, () => {
          const { positioning, triggerElements } = store.context;
          const domReference = store.select('anchorElement');
          const activeEl = activeElement(ownerDocument(domReference));

          if (
            // When focusing the reference element (e.g. regular click), then
            // clicking into the floating element, prevent it from hiding.
            // Note: it must be focusable, e.g. `tabindex="-1"`.
            // We can not rely on relatedTarget to point to the correct element
            // as it will only point to the shadow host of the newly focused element
            // and not the element that actually has received focus if it is located
            // inside a shadow root.
            !contains(positioning?.refs.floating.current, activeEl) &&
            // The reference stays the active element when focus leaves the page.
            !contains(domReference, activeEl) &&
            !movedToFocusGuard &&
            // If the next focused element is one of the triggers, do not close
            // the floating element. The focus handler of that trigger will
            // handle the open state.
            !isTargetInsideEnabledTrigger(relatedTarget ?? activeEl, triggerElements)
          ) {
            store.setOpen(false, createChangeEventDetails(REASONS.triggerFocus, nativeEvent));
          }
        });
      },
    };
  }, [delay, store, timeout]);

  return React.useMemo(() => (enabled ? { reference } : {}), [enabled, reference]);
}
