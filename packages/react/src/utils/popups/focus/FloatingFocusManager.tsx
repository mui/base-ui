'use client';
/* eslint-disable react/no-unused-prop-types -- read through `propsRef` */
import * as React from 'react';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { platform } from '@base-ui/utils/platform';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { FocusGuard } from './FocusGuard';
import { getFloatingFocusElement, isTypeableElement } from '../element';
import { isVirtualClick } from '../event';
import { tabbable, isOutsideEvent, isTabbable, getTabbableNearElement } from './tabbable';
import { isElementVisible } from '../../../internals/composite/listIndex';
import type { PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { enqueueFocus } from './enqueueFocus';
import { hideOthers } from './hideOthers';
import { usePortalContext } from '../portal/FloatingPortal';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import { resolveRef } from '../../resolveRef';
import { lastInteraction, pressTimeout } from '../interactions/useDismiss';

function getInteractionType(event: Event): InteractionType {
  if ('touches' in event) {
    return 'touch';
  }
  const { pointerType } = event as PointerEvent;
  if (pointerType) {
    return pointerType as InteractionType;
  }
  if (!('detail' in event)) {
    return '';
  }
  // Focus events can follow a pointer press, and a click may not carry its pointer type.
  const isFocusEvent = event.type.startsWith('focus');
  return !isFocusEvent && isVirtualClick(event as MouseEvent)
    ? 'keyboard'
    : lastInteraction.type || (isFocusEvent ? 'keyboard' : 'mouse');
}

/**
 * The latest elements that had focus when a popup opened, or when focus left a modal popup for the
 * page. A popup whose trigger is gone, such as an item of a closed menu, returns focus to one.
 */
let focusHistory: WeakRef<Element>[] = [];

function recordFocus(element: Element | null) {
  if (element && element.localName !== 'body') {
    focusHistory = [...focusHistory.slice(-19), new WeakRef(element)];
  }
}

function getRecordedFocus(mustBeReachable?: boolean) {
  for (let i = focusHistory.length - 1; i >= 0; i -= 1) {
    const element = focusHistory[i].deref();
    // An open modal popup marks the elements outside it with `aria-hidden`.
    if (
      element?.isConnected &&
      !(mustBeReachable && closest(element, '[hidden],[aria-hidden="true"]'))
    ) {
      return element;
    }
  }
  return null;
}

export interface FloatingFocusManagerProps {
  children: React.JSX.Element;
  /**
   * The popup's interaction store.
   */
  store: PopupInteractionStore;
  /**
   * The interaction type used to open the floating element.
   */
  openInteractionType?: InteractionType | null | undefined;
  /**
   * Whether or not the focus manager should be disabled. Useful to delay focus
   * management until after a transition completes or some other conditional
   * state.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Determines the element to focus when the floating element is opened.
   *
   * - `false`: Do not move focus.
   * - `true`: Move focus based on the default behavior (first tabbable element or floating element).
   * - `RefObject`: Move focus to the ref element.
   * - `function`: Called with the interaction type (`mouse`, `touch`, `pen`, or `keyboard`).
   *   Return an element to focus, `true` to use default behavior, `null` to fallback to default behavior,
   *   or `false`/`undefined` to do nothing.
   * @default true
   */
  initialFocus?:
    | boolean
    | React.RefObject<HTMLElement | null>
    | ((openType: InteractionType) => boolean | HTMLElement | null | void)
    | undefined;
  /**
   * Determines the element to focus when the floating element is closed.
   *
   * - `false`: Do not move focus.
   * - `true`: Move focus based on the default behavior (reference or previously focused element).
   * - `RefObject`: Move focus to the ref element.
   * - `function`: Called with the interaction type (`mouse`, `touch`, `pen`, or `keyboard`).
   *   Return an element to focus, `true` to use the default behavior, `null` to fallback to default behavior,
   *   or `false`/`undefined` to do nothing.
   * @default true
   */
  returnFocus?:
    | boolean
    | React.RefObject<HTMLElement | null>
    | ((closeType: InteractionType) => boolean | HTMLElement | null | void)
    | undefined;
  /**
   * Resolves an internal return target after the closing commit, once sibling popups and
   * replacement triggers are known. Consumer targets are resolved during cleanup instead.
   * @internal
   */
  getDefaultReturnFocus?: (() => boolean | HTMLElement) | undefined;
  /**
   * Whether focus moves to the floating element when the focused element inside it is removed or
   * hidden.
   * @default false
   */
  restoreFocus?: boolean | undefined;
  /**
   * Determines if focus is “modal”, meaning focus is fully trapped inside the
   * floating element and outside content cannot be accessed. This includes
   * screen reader virtual cursors.
   * @default true
   */
  modal?: boolean | undefined;
  /**
   * Whether focus stays in the floating element while it is modal. A combobox input outside the
   * popup keeps focus, so its popup hides the outside content without trapping focus.
   * @default modal
   */
  trapFocus?: boolean | undefined;
  /**
   * Whether the floating element closes when focus leaves it and its reference while it doesn't
   * trap focus.
   * @default true
   */
  closeOnFocusOut?: boolean | undefined;
  /**
   * Overrides the element to focus when tabbing forward out of the floating element. It is then
   * responsible for closing it.
   */
  nextFocusableElement?: React.RefObject<HTMLElement | null> | undefined;
  /**
   * Overrides the element to focus when tabbing backward out of the floating element.
   */
  previousFocusableElement?: Element | null | undefined;
  /**
   * Ref to the focus guard preceding the floating element content.
   * Can be useful to focus the popup programmatically.
   */
  beforeContentFocusGuardRef?: React.RefObject<HTMLSpanElement | null> | undefined;
  /**
   * Additional elements that should be treated as part of the floating subtree
   * even if they are rendered outside the floating element itself.
   */
  getInsideElements?: (() => Array<Element | null | undefined>) | undefined;
}

/** The innermost popup that recovers focus for each focused element. */
const focusOwners = new WeakMap<Element, Element>();

/**
 * Moves focus into a popup when it opens and back when it closes, keeps it inside a modal popup, and
 * continues the tab order around a non-modal one.
 * @internal
 */
export function FloatingFocusManager(props: FloatingFocusManagerProps): React.JSX.Element {
  const {
    store,
    children,
    disabled = false,
    restoreFocus = false,
    modal = true,
    trapFocus = modal,
    beforeContentFocusGuardRef,
  } = props;

  const open = store.useState('open');
  const referenceElement = store.useState('anchorElement');
  const positionerElement = store.useState('positionerElement');
  const popupElement = getFloatingFocusElement(positionerElement);
  const { portalNode, guardRef, setEnterPopup } = usePortalContext();

  const propsRef = useValueAsRef(props);
  const closeTypeRef = React.useRef<InteractionType>('');
  const preventReturnFocusRef = React.useRef(false);
  const returnFocusJobRef = React.useRef<{ canceled: boolean } | null>(null);
  const restoreFocusFrame = useAnimationFrame();

  function isInside(element: Element | null) {
    const { getInsideElements } = propsRef.current;
    return (
      contains(portalNode, element) ||
      contains(positionerElement, element) ||
      !!getInsideElements?.().some((insideElement) => contains(insideElement, element))
    );
  }

  // Focus the initial element when the popup opens.
  useIsoLayoutEffect(() => {
    if (!open || disabled || !popupElement) {
      return;
    }

    closeTypeRef.current = '';
    lastInteraction.type = '';

    const doc = ownerDocument(popupElement);
    const previousElement = activeElement(doc);

    // Wait for any layout effect state setters to execute to set `tabIndex`.
    queueMicrotask(() => {
      const { initialFocus = true, openInteractionType } = propsRef.current;
      const target =
        typeof initialFocus === 'function' ? initialFocus(openInteractionType || '') : initialFocus;

      if (target === undefined || target === false || contains(popupElement, previousElement)) {
        return;
      }

      const elementToFocus =
        (target !== true && resolveRef(target)) || tabbable(popupElement)[0] || popupElement;
      const hadFocusInside = contains(popupElement, activeElement(doc));

      // Screen readers re-sync focus to their cursor right after a synthesized press. A focus
      // that lands a frame later reads as a stray move and gets pulled back to the reference.
      const { openEvent } = store.context;

      // enqueueFocus returns a rAF-cancel function; we intentionally don't cancel this focus.
      void enqueueFocus(elementToFocus, {
        sync: openEvent?.type === 'mousedown' && isVirtualClick(openEvent as MouseEvent),
        preventScroll: elementToFocus === popupElement,
        shouldFocus() {
          const currentElement = activeElement(doc);
          // The popup may have closed, or focus may have moved inside it, in the meantime.
          return (
            store.select('open') &&
            (hadFocusInside ||
              currentElement === elementToFocus ||
              !contains(popupElement, currentElement))
          );
        },
      });
    });
  }, [store, disabled, open, popupElement, propsRef]);

  // Return focus when the popup closes or unmounts.
  useIsoLayoutEffect(() => {
    const queuedJob = returnFocusJobRef.current;
    returnFocusJobRef.current = null;

    if (disabled || !popupElement) {
      return undefined;
    }

    // A dependency changed while the popup stayed open, so the cleanup in this commit wasn't a close.
    if (queuedJob) {
      queuedJob.canceled = true;
    }

    const { events } = store.context;
    const doc = ownerDocument(popupElement);
    const previousElement = activeElement(doc);
    // Only an explicit `null` interaction type represents a programmatic open.
    const preferPreviousElement = propsRef.current.openInteractionType === null;

    // Safari and Firefox on macOS don't focus a pressed button, so record the reference instead.
    recordFocus(
      previousElement === doc.body && !preferPreviousElement ? referenceElement : previousElement,
    );

    function handleOpenChange({
      open: nextOpen,
      reason,
      nativeEvent,
      triggerElement,
    }: FloatingUIOpenChangeDetails) {
      if (!nextOpen) {
        closeTypeRef.current = getInteractionType(nativeEvent);
      }

      // Focus guards transfer focus themselves; other close handlers may still need return focus.
      if (
        (reason === REASONS.focusOut && triggerElement?.hasAttribute('data-base-ui-focus-guard')) ||
        (reason === REASONS.triggerHover && nativeEvent.type === 'mouseleave')
      ) {
        preventReturnFocusRef.current = true;
      }
    }

    events.on('openChange', handleOpenChange);

    function getDefaultReturnElement() {
      const candidates = [referenceElement, previousElement !== doc.body && previousElement];
      if (preferPreviousElement) {
        candidates.reverse();
      }
      return (candidates.find((element) => element && element.isConnected) ||
        getRecordedFocus()) as Element | null;
    }

    return () => {
      events.off('openChange', handleOpenChange);

      const job = { canceled: false };
      returnFocusJobRef.current = job;
      const closeType = closeTypeRef.current;
      // Read in the cleanup on purpose: the latest props decide.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const { returnFocus = true, getDefaultReturnFocus } = propsRef.current;
      const focusedElement = activeElement(doc);
      const canReturnFocus =
        typeof returnFocus !== 'boolean' ||
        focusedElement === doc.body ||
        isInside(focusedElement) ||
        store
          .select('popupTree')
          ?.descendantContains(
            store.select('popupNodeId'),
            focusedElement,
            /* includeClosed */ true,
          );
      // Resolved here: a consumer's callback or ref can depend on what unmounts with the popup.
      const consumerTarget =
        typeof returnFocus === 'function' ? returnFocus(closeType) : returnFocus;
      const resolvedTarget =
        typeof consumerTarget === 'object' ? resolveRef(consumerTarget) : consumerTarget;
      const defaultElement = getDefaultReturnElement();
      const defaultElementPortal = closest(defaultElement, '[data-base-ui-portal]');

      queueMicrotask(() => {
        const isPrevented = preventReturnFocusRef.current;
        preventReturnFocusRef.current = false;
        const hasFocusMoved = ![focusedElement, doc.body].includes(activeElement(doc));

        // A new target (such as an `autoFocus` input) can mount in the closing commit.
        if (job.canceled || isPrevented || (getDefaultReturnFocus && hasFocusMoved)) {
          return;
        }

        const target = getDefaultReturnFocus?.() ?? resolvedTarget;
        if (target === undefined || target === false) {
          return;
        }

        // A default element that was removed with a popup's portal was still connected in the
        // cleanup.
        const returnElement =
          (typeof target === 'object' && target) ||
          (defaultElementPortal?.isConnected === false
            ? getDefaultReturnElement()
            : defaultElement);
        let elementToFocus =
          returnElement && !isTabbable(returnElement)
            ? tabbable(returnElement)[0] || returnElement
            : returnElement;

        // A hidden element, such as an item in a closed Select or `keepMounted` Menu, can't take
        // focus. Use the newest reachable element focused before it instead, unless the closing
        // commit already moved focus (e.g. `autoFocus`).
        if (elementToFocus?.isConnected && closest(elementToFocus, '[hidden]')) {
          elementToFocus = hasFocusMoved ? null : getRecordedFocus(true);
        }

        if (
          isHTMLElement(elementToFocus) &&
          (canReturnFocus || elementToFocus === focusedElement)
        ) {
          const options: FocusOptions = { preventScroll: true };
          if (closeType === 'keyboard') {
            options.focusVisible = true;
          }
          elementToFocus.focus(options);
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, disabled, positionerElement, popupElement, referenceElement, propsRef]);

  // Recover focus that is lost because the focused element was removed or hidden.
  React.useEffect(() => {
    if (disabled || !open || !restoreFocus || !positionerElement) {
      return undefined;
    }

    const doc = ownerDocument(positionerElement);
    const initialElement = activeElement(doc);
    let focused = contains(positionerElement, initialElement) ? initialElement : null;
    if (focused) {
      // `autoFocus` runs before a nested popup listens, so take the element over from its parent.
      focusOwners.set(focused, positionerElement);
    }

    function handleFocusIn(event: FocusEvent) {
      focused = getTarget(event) as Element;
      // Capture runs from the outside in, so a nested popup with its own recovery wins.
      focusOwners.set(focused, positionerElement!);
    }

    function handleFocusLoss() {
      // A later removal of a blurred control must not pull focus back inside.
      const target = focused;
      focused = null;

      queueMicrotask(() => {
        if (
          !target ||
          !store.select('open') ||
          focusOwners.get(target) !== positionerElement ||
          isElementVisible(target) ||
          activeElement(doc) !== doc.body
        ) {
          return;
        }

        popupElement!.focus();

        // The browser moves focus to an element removed on `pointerdown` right after this, which
        // loses it again. Focusing in the next frame wins, unless focus moved elsewhere.
        restoreFocusFrame.request(() => {
          if (store.select('open') && activeElement(doc) === doc.body) {
            popupElement!.focus();
          }
        });
      });
    }

    // Firefox and Safari omit `focusout` when the focused element is removed.
    const observer = new MutationObserver(() => {
      if (focused?.isConnected === false) {
        handleFocusLoss();
      }
    });
    observer.observe(positionerElement, { childList: true, subtree: true });

    return mergeCleanups(
      addEventListener(positionerElement, 'focusin', handleFocusIn, true),
      addEventListener(positionerElement, 'focusout', handleFocusLoss),
      () => observer.disconnect(),
    );
  }, [store, disabled, open, restoreFocus, positionerElement, popupElement, restoreFocusFrame]);

  React.useEffect(() => {
    if (disabled || !positionerElement) {
      return undefined;
    }

    // Focus lost to the body, such as on a backdrop press, may be needed by a confirmation dialog
    // that opens next.
    function handleFocusOut(event: FocusEvent) {
      if (!event.relatedTarget) {
        recordFocus(getTarget(event) as Element | null);
      }
    }

    // Close when focus moves from the reference to an unrelated element. Focus guards handle focus
    // leaving the popup, and `useDismiss` handles presses.
    function handleReferenceFocusOut(event: FocusEvent) {
      const relatedTarget = event.relatedTarget as Element | null;
      if (!relatedTarget || pressTimeout.isStarted()) {
        return;
      }

      queueMicrotask(() => {
        const { closeOnFocusOut = true, nextFocusableElement } = propsRef.current;
        const tree = store.select('popupTree');
        const nodeId = store.select('popupNodeId');

        if (
          !closeOnFocusOut ||
          !store.select('open') ||
          isInside(relatedTarget) ||
          contains(relatedTarget, positionerElement) ||
          relatedTarget === guardRef.current ||
          relatedTarget === nextFocusableElement?.current ||
          store.context.triggerElements.hasMatchingElement((trigger) =>
            contains(trigger, relatedTarget),
          ) ||
          tree?.descendantContains(
            nodeId,
            relatedTarget,
            /* includeClosed */ false,
            /* includeTriggers */ true,
          ) ||
          tree
            ?.ancestors(nodeId)
            .some(
              ({ context }) =>
                relatedTarget === context?.elements.domReference ||
                relatedTarget === context?.elements.floating ||
                relatedTarget === getFloatingFocusElement(context?.elements.floating),
            )
        ) {
          return;
        }

        preventReturnFocusRef.current = true;
        store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event));
      });
    }

    return mergeCleanups(
      modal && addEventListener(positionerElement, 'focusout', handleFocusOut),
      !trapFocus &&
        referenceElement &&
        addEventListener(referenceElement as HTMLElement, 'focusout', handleReferenceFocusOut),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    store,
    disabled,
    positionerElement,
    popupElement,
    referenceElement,
    portalNode,
    modal,
    trapFocus,
  ]);

  // Hide everything outside a modal popup from assistive technology while it is open.
  React.useEffect(() => {
    if (disabled || !open || !modal || !positionerElement) {
      return undefined;
    }

    const { getInsideElements, previousFocusableElement } = propsRef.current;
    return hideOthers(
      [
        portalNode ?? positionerElement,
        previousFocusableElement,
        ...(getInsideElements?.() ?? []),
      ].filter((element) => element != null),
    );
  }, [disabled, open, modal, positionerElement, portalNode, propsRef]);

  // Safari may randomly scroll to the bottom of the page if an input inside a popup has focus
  // when the popup unmounts from the DOM.
  useIsoLayoutEffect(() => {
    if (platform.engine.webkit && !open && positionerElement) {
      const element = activeElement(ownerDocument(positionerElement));
      if (isTypeableElement(element) && contains(positionerElement, element)) {
        (element as HTMLElement).blur();
      }
    }
  }, [open, positionerElement]);

  function focusEdge(index: 0 | -1) {
    const elements = popupElement ? tabbable(popupElement) : [];
    (elements[index && elements.length - 1] || popupElement)?.focus();
  }

  // Tab reaches a non-modal popup from the guard at its place in the React tree.
  const hasOutsideGuard = !disabled && !modal && open;
  const enterPopup = useStableCallback((event: React.FocusEvent) => {
    if (isOutsideEvent(event, portalNode!)) {
      // The tab stop before the popup is the guard inside its portal, which moves focus on.
      getTabbableNearElement(popupElement, -1)?.focus();
    }
  });
  useIsoLayoutEffect(() => {
    if (!hasOutsideGuard) {
      return undefined;
    }
    setEnterPopup(() => enterPopup);
    return () => setEnterPopup(null);
  }, [hasOutsideGuard, enterPopup, setEnterPopup]);

  function leavePopup(direction: 1 | -1) {
    const guard = guardRef.current;
    // The next stop can be the guard of a parent popup, which lets focus out only when it comes
    // from inside the parent's portal. This popup's own portal can be elsewhere.
    guard?.focus();
    // A popup that closed but stays mounted for its exit animation has no guard next to it, so
    // continue the tab order from the reference.
    getTabbableNearElement(guard || referenceElement, direction, positionerElement)?.focus();
  }

  function handleBeforeGuardFocus(event: React.FocusEvent) {
    if (modal) {
      focusEdge(-1);
    } else if (isOutsideEvent(event, portalNode!)) {
      // Passes through to the guard after the popup when nothing inside it is tabbable.
      getTabbableNearElement(event.currentTarget, 1)?.focus();
    } else if (props.previousFocusableElement) {
      (props.previousFocusableElement as HTMLElement).focus();
    } else {
      leavePopup(-1);
    }
  }

  function handleAfterGuardFocus(event: React.FocusEvent) {
    if (modal) {
      focusEdge(0);
    } else if (isOutsideEvent(event, portalNode!)) {
      getTabbableNearElement(event.currentTarget, -1)?.focus();
    } else {
      const { closeOnFocusOut = true, nextFocusableElement } = props;
      preventReturnFocusRef.current = closeOnFocusOut;
      if (nextFocusableElement?.current) {
        nextFocusableElement.current.focus();
        return;
      }
      leavePopup(1);
      if (closeOnFocusOut && open) {
        store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
      }
    }
  }

  const hasGuards = !disabled && (modal ? trapFocus : portalNode != null);

  return (
    <React.Fragment>
      {hasGuards && (
        <FocusGuard
          data-type="inside"
          ref={beforeContentFocusGuardRef}
          onFocus={handleBeforeGuardFocus}
        />
      )}
      {children}
      {hasGuards && <FocusGuard data-type="inside" onFocus={handleAfterGuardFocus} />}
    </React.Fragment>
  );
}
