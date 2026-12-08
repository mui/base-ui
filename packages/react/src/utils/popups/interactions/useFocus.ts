'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { platform } from '@base-ui/utils/platform';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { ownerDocument } from '@base-ui/utils/owner';
import { useOnMount } from '@base-ui/utils/useOnMount';
import { Timeout } from '@base-ui/utils/useTimeout';
import { activeElement, contains, getTarget } from '@base-ui/utils/shadowDom';
import { getWindow, isElement, isHTMLElement } from '@floating-ui/utils/dom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { createAttribute } from '../createAttribute';
import { isTargetInsideEnabledTrigger, isTypeableElement, matchesFocusVisible } from '../element';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';

const isMacSafari = platform.os.mac && platform.engine.webkit;

interface FocusState {
  blockedReference: Element | null;
  keyboardModality: boolean;
  timeout?: Timeout | undefined;
}

const windowFocusGroups = new WeakMap<
  Window,
  {
    members: Map<FocusState, PopupInteractionStore>;
    cleanup: () => void;
  }
>();

// Each enabled trigger keeps its own dismissal and modality state, but the native
// window events are identical for every trigger in the same window.
function subscribeWindowFocus(win: Window, focus: FocusState, store: PopupInteractionStore) {
  let group = windowFocusGroups.get(win);
  if (!group) {
    const members = new Map<FocusState, PopupInteractionStore>();
    function setModality(event: Event) {
      for (const member of members.keys()) {
        member.keyboardModality = event.type === 'keydown';
      }
    }

    const cleanup = mergeCleanups(
      addEventListener(win, 'blur', () => {
        for (const [member, memberStore] of members) {
          const anchor = memberStore.select('anchorElement');
          if (
            !memberStore.select('open') &&
            isHTMLElement(anchor) &&
            anchor === activeElement(ownerDocument(anchor))
          ) {
            member.blockedReference = anchor;
          }
        }
      }),
      isMacSafari && addEventListener(win, 'keydown', setModality, true),
      isMacSafari && addEventListener(win, 'pointerdown', setModality, true),
    );
    group = { members, cleanup };
    windowFocusGroups.set(win, group);
  }
  group.members.set(focus, store);
  return () => {
    group.members.delete(focus);
    if (!group.members.size) {
      group.cleanup();
      windowFocusGroups.delete(win);
    }
  };
}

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

  const storeContext = store.context;
  const { events } = storeContext;

  const focusRef = React.useRef<FocusState | null>(null);
  if (enabled && !focusRef.current) {
    focusRef.current = { blockedReference: null, keyboardModality: true };
  }
  const enabledFocus = enabled ? focusRef.current : null;
  useOnMount(() => () => focusRef.current?.timeout?.clear());

  React.useEffect(() => {
    if (!enabledFocus) {
      return undefined;
    }

    const focus = enabledFocus;
    const win = getWindow(store.select('anchorElement'));

    function onOpenChangeLocal(details: FloatingUIOpenChangeDetails) {
      if (details.reason === REASONS.triggerPress || details.reason === REASONS.escapeKey) {
        const referenceElement = store.select('anchorElement');
        if (isElement(referenceElement)) {
          focus.blockedReference = referenceElement;
        }
      }
    }

    events.on('openChange', onOpenChangeLocal);
    const unsubscribe = subscribeWindowFocus(win, focus, store);
    return () => {
      unsubscribe();
      events.off('openChange', onOpenChangeLocal);
    };
  }, [events, enabledFocus, store]);

  return React.useMemo<ElementProps>(() => {
    if (!enabledFocus) {
      return {};
    }

    const focus = enabledFocus;
    function resetBlockedFocus() {
      focus.blockedReference = null;
    }

    const reference: ElementProps['reference'] = {
      onMouseLeave: resetBlockedFocus,
      onFocus(event) {
        const focusTarget = event.currentTarget as Element;

        if (focus.blockedReference) {
          if (focus.blockedReference === focusTarget) {
            return;
          }

          resetBlockedFocus();
        }

        const target = getTarget(event.nativeEvent);

        if (isElement(target)) {
          // Safari fails to match `:focus-visible` if focus was initially
          // outside the document.
          if (isMacSafari && !event.relatedTarget) {
            if (!focus.keyboardModality && !isTypeableElement(target)) {
              return;
            }
          } else if (!matchesFocusVisible(target)) {
            return;
          }
        }

        const movedFromOtherEnabledTrigger = isTargetInsideEnabledTrigger(
          event.relatedTarget,
          store.context.triggerElements,
        );

        const { nativeEvent, currentTarget } = event;

        if ((store.select('open') && movedFromOtherEnabledTrigger) || !delay) {
          store.setOpen(
            true,
            createChangeEventDetails(
              REASONS.triggerFocus,
              nativeEvent,
              currentTarget as HTMLElement,
            ),
          );
          return;
        }

        focus.timeout ??= new Timeout();
        focus.timeout.start(delay, () => {
          if (focus.blockedReference) {
            return;
          }

          store.setOpen(
            true,
            createChangeEventDetails(
              REASONS.triggerFocus,
              nativeEvent,
              currentTarget as HTMLElement,
            ),
          );
        });
      },
      onBlur(event) {
        resetBlockedFocus();

        const relatedTarget = event.relatedTarget;
        const nativeEvent = event.nativeEvent;

        // Hit the non-modal focus management portal guard. Focus will be
        // moved into the floating element immediately after.
        const movedToFocusGuard =
          isElement(relatedTarget) &&
          relatedTarget.hasAttribute(createAttribute('focus-guard')) &&
          relatedTarget.getAttribute('data-type') === 'outside';

        // Wait for the window blur listener to fire.
        focus.timeout ??= new Timeout();
        focus.timeout.start(0, () => {
          const domReference = store.select('anchorElement');
          const activeEl = activeElement(ownerDocument(domReference));

          // Focus left the page, keep it open.
          if (!relatedTarget && activeEl === domReference) {
            return;
          }

          // When focusing the reference element (e.g. regular click), then
          // clicking into the floating element, prevent it from hiding.
          // Note: it must be focusable, e.g. `tabindex="-1"`.
          // We can not rely on relatedTarget to point to the correct element
          // as it will only point to the shadow host of the newly focused element
          // and not the element that actually has received focus if it is located
          // inside a shadow root.
          if (
            contains(storeContext.positioning?.refs.floating.current, activeEl) ||
            contains(domReference, activeEl) ||
            movedToFocusGuard
          ) {
            return;
          }

          // If the next focused element is one of the triggers, do not close
          // the floating element. The focus handler of that trigger will
          // handle the open state.
          const nextFocusedElement = relatedTarget ?? activeEl;
          if (isTargetInsideEnabledTrigger(nextFocusedElement, store.context.triggerElements)) {
            return;
          }

          store.setOpen(false, createChangeEventDetails(REASONS.triggerFocus, nativeEvent));
        });
      },
    };
    return { reference };
  }, [enabledFocus, storeContext, delay, store]);
}
