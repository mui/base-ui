'use client';
/* eslint-disable react/no-unused-prop-types -- read through `propsRef` */
import * as React from 'react';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { platform } from '@base-ui/utils/platform';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { NOOP } from '@base-ui/utils/empty';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { FocusGuard } from './FocusGuard';
import { createAttribute } from '../createAttribute';
import { getFloatingFocusElement, isTypeableElement } from '../element';
import { isVirtualClick, isVirtualPointerEvent } from '../event';
import {
  disableFocusInside,
  enableFocusInside,
  getNextTabbable,
  getPreviousTabbable,
  getTabbableNearElement,
  isOutsideEvent,
  isTabbable,
  tabbable,
} from './tabbable';
import { isElementVisible } from '../../../internals/composite/listIndex';
import type { PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { enqueueFocus } from './enqueueFocus';
import { hideOthers } from './hideOthers';
import { usePortalContext } from '../portal/FloatingPortal';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import { resolveRef } from '../../resolveRef';
import { focusManagedPopups, lastInteraction, pressTimeout } from '../interactions/useDismiss';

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
    if (
      element?.isConnected &&
      !(
        mustBeReachable &&
        (closest(element, '[hidden]') ||
          // Outside an open popup, such as behind a modal.
          Array.from(focusManagedPopups).some((popup) => !contains(popup, element)))
      )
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

/**
 * Chrome on Android and Samsung Internet don't support `preventScroll`.
 * https://issues.chromium.org/issues/41453122
 */
function supportsPreventScroll(doc: Document) {
  let isSupported = false;
  doc.createElement('div').focus({
    get preventScroll() {
      isSupported = true;
      return false;
    },
  });
  return isSupported;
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
    closeOnFocusOut = true,
    beforeContentFocusGuardRef,
  } = props;

  const open = store.useState('open');
  const referenceElement = store.useState('anchorElement');
  const positionerElement = store.useState('positionerElement');
  const popupElement = getFloatingFocusElement(positionerElement);
  const { portalNode, beforeGuardRef, afterGuardRef, setGuardHandler } = usePortalContext();

  const propsRef = useValueAsRef(props);
  const closeTypeRef = React.useRef<InteractionType>('');
  const preventReturnFocusRef = React.useRef(false);
  const returnFocusJobRef = React.useRef<{ canceled: boolean } | null>(null);
  const restoreFocusFrame = useAnimationFrame();
  const pressEndTimeout = useTimeout();
  const beforeContentGuardRef = React.useRef<HTMLSpanElement>(null);
  const afterContentGuardRef = React.useRef<HTMLSpanElement>(null);
  const beforeGuardMergedRef = useMergedRefs(beforeContentGuardRef, beforeContentFocusGuardRef);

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
    let closedByPress = false;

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
        closedByPress = reason === REASONS.outsidePress;
        if (reason !== REASONS.focusOut) {
          // An earlier request that left the popup open can have set it. Returning focus after a
          // press would scroll the page to the reference where that can't be prevented.
          preventReturnFocusRef.current =
            closedByPress &&
            store.select('popupParentNodeId') == null &&
            !isVirtualClick(nativeEvent as MouseEvent) &&
            !isVirtualPointerEvent(nativeEvent as PointerEvent) &&
            !supportsPreventScroll(doc);
        }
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
        // A press that focused another element keeps the focus there.
        (typeof returnFocus !== 'boolean' && !closedByPress) ||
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

    function focusPopup() {
      // The item that took the place of a removed one is highlighted, so it has to have focus. An
      // item that was hidden instead is still highlighted, but can't take it.
      const item = popupElement!.querySelector<HTMLElement>('[data-highlighted][tabindex="0"]');
      (item && isElementVisible(item) ? item : popupElement!).focus();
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

        focusPopup();

        // The browser moves focus to an element removed on `pointerdown` right after this, which
        // loses it again. Focusing in the next frame wins, unless focus moved elsewhere.
        restoreFocusFrame.request(() => {
          if (store.select('open') && activeElement(doc) === doc.body) {
            focusPopup();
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

    const doc = ownerDocument(positionerElement);
    let stopWaiting = NOOP;

    // Focus lost to the body, such as on a backdrop press, may be needed by a confirmation dialog
    // that opens next.
    function handleFocusOut(event: FocusEvent) {
      if (!event.relatedTarget) {
        recordFocus(getTarget(event) as Element | null);
      }
    }

    // Focus guards, which only a portaled popup has, handle focus leaving it with the keyboard.
    // `useDismiss` handles presses, but not one that ends without a click, such as a right click or
    // a drag.
    function handleFocusLeave(event: FocusEvent) {
      if (!event.relatedTarget) {
        return;
      }
      if (pressTimeout.isStarted()) {
        stopWaiting();
        const { openEvent } = store.context;
        const handlePressEnd = () => {
          const focusedElement = activeElement(doc);
          pressEndTimeout.start(0, () => {
            stopWaiting();
            // The click can remove the button it pressed, such as one that goes to the next step, or
            // open the popup again.
            if (focusedElement?.isConnected && store.context.openEvent === openEvent) {
              closeOnFocusLeave(event, focusedElement);
            }
          });
        };
        stopWaiting = mergeCleanups(
          addEventListener(doc, 'pointerup', handlePressEnd, true),
          addEventListener(doc, 'pointercancel', handlePressEnd, true),
          addEventListener(doc, 'contextmenu', handlePressEnd, true),
        );
      } else if (!portalNode || event.currentTarget === referenceElement) {
        closeOnFocusLeave(event, event.relatedTarget as Element);
      }
    }

    // Closes when focus moved to an unrelated element.
    function closeOnFocusLeave(event: FocusEvent, relatedTarget: Element | null) {
      queueMicrotask(() => {
        const { closeOnFocusOut = true, nextFocusableElement } = propsRef.current;
        const tree = store.select('popupTree');
        const nodeId = store.select('popupNodeId');

        if (
          !closeOnFocusOut ||
          !store.select('open') ||
          contains(referenceElement, relatedTarget) ||
          isInside(relatedTarget) ||
          contains(relatedTarget, positionerElement) ||
          relatedTarget === beforeGuardRef.current ||
          relatedTarget === afterGuardRef.current ||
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
      () => stopWaiting(),
      pressEndTimeout.clear,
      modal && addEventListener(positionerElement, 'focusout', handleFocusOut),
      !trapFocus && addEventListener(positionerElement, 'focusout', handleFocusLeave),
      !trapFocus &&
        referenceElement &&
        addEventListener(referenceElement as HTMLElement, 'focusout', handleFocusLeave),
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

  useIsoLayoutEffect(() => {
    const container = portalNode ?? positionerElement;
    if (disabled || !open || !container) {
      return undefined;
    }
    focusManagedPopups.add(container);
    return () => {
      focusManagedPopups.delete(container);
    };
  }, [disabled, open, portalNode, positionerElement]);

  // Hide everything outside a modal popup from assistive technology while it is open.
  React.useEffect(() => {
    if (disabled || !open || !modal || !positionerElement) {
      return undefined;
    }

    const { getInsideElements, previousFocusableElement } = propsRef.current;
    const insideElements = getInsideElements?.() ?? [];
    return hideOthers(
      [
        positionerElement,
        // Popups that are already open inside this one. Anything else in the portal is outside.
        ...(portalNode?.querySelectorAll(`[${createAttribute('portal')}]`) ?? []),
        beforeContentGuardRef.current,
        afterContentGuardRef.current,
        previousFocusableElement,
        ...insideElements,
        // An input outside the popup keeps its accessible name.
        ...insideElements.flatMap((element) =>
          Array.from((element as HTMLInputElement | null | undefined)?.labels ?? []),
        ),
      ].filter((element) => element != null),
    );
  }, [
    disabled,
    open,
    modal,
    referenceElement,
    positionerElement,
    portalNode,
    propsRef,
    props.previousFocusableElement,
  ]);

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

  // Tab enters a non-modal popup from the guards at its place in the React tree, and leaves past
  // them. Its content is out of the tab order while focus is elsewhere, as it would otherwise also
  // be reached at the portal's place in the DOM.
  const isFocusDisabledRef = React.useRef(false);
  useIsoLayoutEffect(() => {
    if (!portalNode) {
      return undefined;
    }

    function setFocusDisabled(isFocusDisabled: boolean) {
      if (isFocusDisabledRef.current !== isFocusDisabled) {
        isFocusDisabledRef.current = isFocusDisabled;
        (isFocusDisabled ? disableFocusInside : enableFocusInside)(portalNode!);
      }
    }

    if (open && !disabled) {
      setFocusDisabled(false);
    }
    if (modal && !disabled) {
      return undefined;
    }

    // Captured, so that the content is tabbable again before the guards inside look for it.
    return mergeCleanups(
      addEventListener(portalNode, 'focusin', () => setFocusDisabled(false), true),
      addEventListener(
        portalNode,
        'focusout',
        (event) => {
          if (event.relatedTarget && isOutsideEvent(event, portalNode!)) {
            setFocusDisabled(true);
          }
        },
        true,
      ),
    );
  }, [disabled, modal, open, portalNode]);

  const hasOutsideGuards = !disabled && !modal && open;
  const handleOutsideGuardFocus = useStableCallback((event: React.FocusEvent, isAfter: boolean) => {
    if (isOutsideEvent(event, portalNode!)) {
      (isAfter ? afterContentGuardRef : beforeContentGuardRef).current?.focus();
      return;
    }
    (isAfter ? getNextTabbable : getPreviousTabbable)(referenceElement)?.focus();
    if (isAfter && closeOnFocusOut) {
      store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
    }
  });
  useIsoLayoutEffect(() => {
    if (!hasOutsideGuards) {
      return undefined;
    }
    setGuardHandler(() => handleOutsideGuardFocus);
    return () => setGuardHandler(null);
  }, [hasOutsideGuards, handleOutsideGuardFocus, setGuardHandler]);

  function handleContentGuardFocus(event: React.FocusEvent, isAfter: boolean) {
    const direction = isAfter ? 1 : -1;
    if (modal) {
      focusEdge(isAfter ? 0 : -1);
      return;
    }
    if (isOutsideEvent(event, portalNode!)) {
      // Continues to the guard on the other side when nothing inside the popup is tabbable.
      getTabbableNearElement(event.currentTarget, isAfter ? -1 : 1)?.focus();
      return;
    }
    preventReturnFocusRef.current = isAfter && closeOnFocusOut;
    const target =
      (isAfter ? props.nextFocusableElement?.current : props.previousFocusableElement) ||
      (isAfter ? afterGuardRef : beforeGuardRef).current ||
      // A popup that closed but stays mounted for its exit animation has no guards next to it, so
      // continue the tab order from the reference.
      getTabbableNearElement(referenceElement, direction, positionerElement);
    (target as HTMLElement | null)?.focus();
  }

  const hasGuards = !disabled && (modal ? trapFocus : portalNode != null);

  return (
    <React.Fragment>
      {hasGuards && (
        <FocusGuard
          data-type="inside"
          ref={beforeGuardMergedRef}
          onFocus={(event) => handleContentGuardFocus(event, false)}
        />
      )}
      {children}
      {hasGuards && (
        <FocusGuard
          data-type="inside"
          ref={afterContentGuardRef}
          onFocus={(event) => handleContentGuardFocus(event, true)}
        />
      )}
    </React.Fragment>
  );
}
