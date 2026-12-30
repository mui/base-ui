'use client';
/* eslint-disable react/no-unused-prop-types -- read through `propsRef` */
import * as React from 'react';
import { isHTMLElement, isShadowRoot } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useTimeout, Timeout } from '@base-ui/utils/useTimeout';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { FOCUSABLE_ATTRIBUTE } from '../constants';
import { FocusGuard } from './FocusGuard';
import { isTypeableCombobox, getFloatingFocusElement } from '../element';
import { isVirtualClick, stopEvent } from '../event';
import { tabbable, focusable, isInTabOrder, isTabbable } from './tabbable';
import { isElementVisible } from '../../../internals/composite/listIndex';
import type { PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { enqueueFocus } from './enqueueFocus';
import { markOthers } from './markOthers';
import { usePortalContext } from '../portal/FloatingPortal';
import { CLICK_TRIGGER_IDENTIFIER } from '../../../internals/constants';
import { resolveRef } from '../../resolveRef';
import {
  addPreviouslyFocusedElement,
  clearDisconnectedPreviouslyFocusedElements,
  getCloseIntent,
  getPreviouslyFocusedElement,
  getReturnFocusAction,
  getReturnTarget,
  isPreventScrollSupported,
  SETTLE_RELEASE,
} from './returnFocus';
import type { ReturnFocusSession, ReturnFocusValue } from './returnFocus';
import { AFTER_CONTENT, BEFORE_CONTENT, focusRoute, getFocusRoute } from './focusRoute';
import {
  invalidateCloseRequest,
  noteFocusMove,
  startCloseRequestSession,
  takeCloseRequest,
} from './closeRequest';
import type { CloseRequestSession } from './closeRequest';

// Calls `callback` once the press in progress is released. The next press, key or window blur
// also resolve it, so a lost `pointerup` can't strand the return.
function waitForPointerRelease(doc: Document, callback: () => void) {
  const cleanup = mergeCleanups(
    addEventListener(doc, 'pointerup', resolve, true),
    addEventListener(doc, 'pointercancel', resolve, true),
    addEventListener(doc, 'pointerdown', resolve, true),
    addEventListener(doc, 'keydown', resolve, true),
    addEventListener(ownerWindow(doc), 'blur', resolve),
  );
  function resolve() {
    cleanup();
    callback();
  }
}

/**
 * An ancestor focus manager's return target once its popup has closed. A nested popup falls back
 * to it when its own targets sit inside the closing ancestor (inert) or are gone, so focus follows
 * the popup hierarchy rather than the global focus history.
 */
const ClosedReturnTargetContext = React.createContext<React.RefObject<
  (() => Element | null) | null
> | null>(null);

function isInsideElement(props: FloatingFocusManagerProps, element: Element | null) {
  return props.getInsideElements?.().some((insideElement) => contains(insideElement, element));
}

function deferredReturnTarget(element: Element | null) {
  const target = element && new WeakRef(element);
  return () => target?.deref() ?? null;
}

function handleTabIndex(floatingFocusElement: HTMLElement) {
  const tabIndex = floatingFocusElement.getAttribute('tabindex');

  if (
    // A `tabindex` without our own marker is user-authored.
    (tabIndex !== null && !floatingFocusElement.hasAttribute('data-tabindex')) ||
    !floatingFocusElement.getAttribute('role')?.includes('dialog')
  ) {
    return;
  }

  const hasTabbableContent = focusable(floatingFocusElement).some(
    (element) =>
      isInTabOrder(element) ||
      // Taken out of the tab order while focus is outside the portal.
      element.getAttribute('data-tabindex')?.startsWith('-') === false,
  );

  const nextTabIndex = hasTabbableContent ? '-1' : '0';

  if (
    tabIndex !== nextTabIndex ||
    floatingFocusElement.getAttribute('data-tabindex') !== nextTabIndex
  ) {
    floatingFocusElement.setAttribute('tabindex', nextTabIndex);
    floatingFocusElement.setAttribute('data-tabindex', nextTabIndex);
  }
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
   * replacement triggers are known.
   * @internal
   */
  getDefaultReturnFocus?: (() => boolean | HTMLElement) | undefined;
  /**
   * Determines where focus should be restored if focus inside the floating element is lost
   * (such as due to the removal of the currently focused element from the DOM).
   *
   * - `true`: restore to the nearest tabbable element inside the floating tree (previous
   *   tabbable if possible, otherwise the last tabbable, then the floating element itself)
   * - `'popup'`: restore directly to the floating element (container) itself
   * - `false`: do not restore focus
   * @default false
   */
  restoreFocus?: boolean | 'popup' | undefined;
  /**
   * Determines if focus is “modal”, meaning focus is fully trapped inside the
   * floating element and outside content cannot be accessed. This includes
   * screen reader virtual cursors.
   * @default true
   */
  modal?: boolean | undefined;
  /**
   * Determines whether `focusout` event listeners that control whether the
   * floating element should be closed if the focus moves outside of it are
   * attached to the reference and floating elements. This affects non-modal
   * focus management.
   * @default true
   */
  closeOnFocusOut?: boolean | undefined;
  /** Whether the popup follows its trigger in the tab order. */
  followsTrigger?: boolean | undefined;
  /**
   * Keeps controls grouped with the combobox input accessible without changing focus-out behavior.
   */
  comboboxInputGroup?: HTMLElement | null | undefined;
  /**
   * Additional elements that should be treated as part of the floating subtree
   * even if they are rendered outside the floating element itself.
   */
  getInsideElements?: (() => Array<Element | null | undefined>) | undefined;
}

// The innermost popup that restores focus for each focused element.
const focusOwners = new WeakMap<Element, Element>();

/**
 * Provides focus management for the floating element.
 * @see https://floating-ui.com/docs/FloatingFocusManager
 * @internal
 */
export function FloatingFocusManager(props: FloatingFocusManagerProps): React.JSX.Element {
  const {
    store,
    children,
    disabled,
    restoreFocus,
    modal = true,
    closeOnFocusOut = true,
    followsTrigger,
    comboboxInputGroup,
  } = props;

  const open = store.useState('open');
  const domReference = store.useState('anchorElement');
  const floating = store.useState('positionerElement');
  const tree = store.useState('popupTree');

  const portalContext = usePortalContext();
  const portalNode = portalContext?.portalNode;
  const floatingFocusElement = getFloatingFocusElement(floating);

  // A typeable combobox reference (e.g. input/textarea) with `initialFocus={false}`
  // has different focus semantics: focus is not trapped inside the floating element,
  // so in the modal case the guards are not rendered, but `aria-hidden` is still
  // applied to the outside nodes.
  const isUntrappedTypeableCombobox =
    props.initialFocus === false && isTypeableCombobox(domReference);

  // Read through a ref so a mid-open change can't re-run the return-focus effect, whose cleanup
  // would move focus while the floating element is still open.
  const propsRef = useValueAsRef(props);
  const openRef = useValueAsRef(open);

  const pointerDownOutsideRef = React.useRef(false);
  const pointerPressedRef = React.useRef(false);
  const lastInteractionTypeRef = React.useRef<InteractionType>('');
  const parentClosedReturnTargetRef = React.useContext(ClosedReturnTargetContext);
  const closedReturnTargetRef = React.useRef<(() => Element | null) | null>(null);
  const route = getFocusRoute(store);
  // Routes focus that reaches the content guards, or the portal's guards around them.
  const handleGuardFocus = useStableCallback((event: React.FocusEvent<HTMLElement>) =>
    focusRoute(store, event, portalContext?.portalNode, modal, followsTrigger, closeOnFocusOut),
  );

  // Set until the next tick after a press on the reference or a click trigger. Buttons lose focus
  // when pressing them in Safari, so focus leaving during it doesn't close the popup.
  const isPointerDownRef = React.useRef(false);
  const pointerDownTimeout = useTimeout();

  const restoreFocusFrame = useAnimationFrame();

  // The timer is cleared when the press unmounts the popup, so it can't replace the flag.
  function handlePointerDown() {
    isPointerDownRef.current = true;
    pointerDownTimeout.start(0, () => {
      isPointerDownRef.current = false;
    });
  }

  function isInside(element: Element | null) {
    return (
      route.some((ref) => ref.current != null && ref.current === element) ||
      contains(floating, element) ||
      contains(domReference, element) ||
      contains(portalNode, element) ||
      isInsideElement(propsRef.current, element)
    );
  }

  // Prevent Tab from escaping the modal when there are no tabbable elements.
  React.useEffect(() => {
    if (!open || disabled || !modal || isUntrappedTypeableCombobox) {
      return undefined;
    }

    const doc = ownerDocument(floatingFocusElement);

    return addEventListener(doc, 'keydown', (event) => {
      // The focus guards have nothing to focus, so we need to stop the event.
      if (
        event.key === 'Tab' &&
        floatingFocusElement &&
        contains(floatingFocusElement, activeElement(doc)) &&
        !tabbable(floatingFocusElement).length
      ) {
        stopEvent(event);
      }
    });
  }, [open, disabled, floatingFocusElement, modal, isUntrappedTypeableCombobox]);

  // Track pointer/keyboard interactions to disambiguate focus and outside presses.
  React.useEffect(() => {
    if (!open || !floatingFocusElement) {
      return undefined;
    }

    const doc = ownerDocument(floatingFocusElement);

    function clearPointerDownOutside() {
      pointerDownOutsideRef.current = false;
      pointerPressedRef.current = false;
    }

    return mergeCleanups(
      addEventListener(
        doc,
        'pointerdown',
        (event) => {
          invalidateCloseRequest(store.context, event);
          pointerPressedRef.current = true;
          const target = getTarget(event) as Element | null;
          pointerDownOutsideRef.current = !isInside(target);
          lastInteractionTypeRef.current = (event.pointerType as InteractionType) || 'keyboard';

          if (closest(target, `[${CLICK_TRIGGER_IDENTIFIER}]`)) {
            handlePointerDown();
          }
        },
        true,
      ),
      addEventListener(doc, 'focusin', () => noteFocusMove(store.context), true),
      addEventListener(doc, 'pointerup', clearPointerDownOutside, true),
      addEventListener(doc, 'pointercancel', clearPointerDownOutside, true),
      addEventListener(
        doc,
        'keydown',
        (event) => {
          invalidateCloseRequest(store.context, event);
          lastInteractionTypeRef.current = 'keyboard';
        },
        true,
      ),
      // Avoid a stale `true` leaking into the next open (e.g. keep-mounted popups)
      // if the popup dismissed between pointerdown and pointerup.
      clearPointerDownOutside,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `isInside` reads the values below
  }, [store, floating, domReference, floatingFocusElement, open, portalNode, route]);

  React.useEffect(() => {
    if (disabled || !open || !restoreFocus || !floating || !floatingFocusElement) {
      return undefined;
    }

    const doc = ownerDocument(floating);
    const initial = activeElement(doc);
    let focused = contains(floating, initial) ? initial : null;
    let lastTabbable: Element | null = null;

    if (focused) {
      // `autoFocus` runs before a nested popup listens, so take the element over from its parent.
      focusOwners.set(focused, floating);
    }

    const restoreLostFocus = (target: Element) => {
      if (
        !openRef.current ||
        focusOwners.get(target) !== floating ||
        activeElement(doc) !== doc.body ||
        isElementVisible(target)
      ) {
        return;
      }

      // Keep focus inside the portal while finding the next tabbable element.
      floatingFocusElement.focus();

      if (restoreFocus === 'popup') {
        // Pointerdown can move focus back to the body after the removal.
        restoreFocusFrame.request(() => {
          if (openRef.current && activeElement(doc) === doc.body) {
            floatingFocusElement.focus();
          }
        });
        return;
      }

      const items: Array<Element | null> = tabbable(floatingFocusElement);
      const next = items.includes(lastTabbable) ? lastTabbable : items[items.length - 1];

      if (isHTMLElement(next)) {
        next.focus();
      }
    };

    // Firefox and Safari omit focusout when the focused element is removed.
    const observer = new MutationObserver(() => {
      const target = focused;
      if (target?.isConnected === false) {
        focused = null;
        restoreLostFocus(target);
      }
    });

    observer.observe(floating, { childList: true, subtree: true });

    return mergeCleanups(
      addEventListener(
        floating,
        'focusin',
        (event) => {
          focused = getTarget(event) as Element;

          // Capture runs from the outside in, so a nested popup with its own recovery wins.
          focusOwners.set(focused, floating);

          if (restoreFocus === true && isTabbable(focused)) {
            lastTabbable = focused;
          }
        },
        true,
      ),
      addEventListener(floating, 'focusout', () => {
        // A later removal of a blurred control must not pull focus back inside.
        const target = focused;
        focused = null;

        if (target) {
          queueMicrotask(() => restoreLostFocus(target));
        }
      }),
      () => observer.disconnect(),
    );
  }, [disabled, open, restoreFocus, floating, floatingFocusElement, openRef, restoreFocusFrame]);

  // Close on focus out.
  React.useEffect(() => {
    if (!open || disabled || !closeOnFocusOut) {
      return undefined;
    }

    const { context } = store;

    // Strict Mode can replay a dialog's focus effect, so focus leaves the popup twice before
    // either microtask runs. Track each focusout separately.
    const insideFocusOutEvents = new WeakSet<FocusEvent>();

    function handleFocusOutside(event: FocusEvent) {
      const relatedTarget = event.relatedTarget as HTMLElement | null;
      const currentTarget = event.currentTarget;
      const target = getTarget(event) as HTMLElement | null;

      // When focus is lost to the body (e.g. on a backdrop press), record the element that
      // had focus so a confirmation dialog opened while the body is focused can return focus
      // to it. Scoped to `modal` to avoid non-modal popups polluting the shared stack.
      if (modal && !relatedTarget && contains(floating, target)) {
        addPreviouslyFocusedElement(target);
      }

      queueMicrotask(() => {
        if (currentTarget === domReference && floatingFocusElement) {
          handleTabIndex(floatingFocusElement);
        }

        // Leave the press marker for useDismiss. In a closed shadow root, removing the
        // focused button can run this microtask before its click reaches the host.
        if (insideFocusOutEvents.has(event) || context.insideReactTree) {
          return;
        }

        const nodeId = store.select('popupNodeId');

        // Focus did not move inside the floating tree, and there are no tabbable
        // portal guards to handle closing.
        if (
          (isUntrappedTypeableCombobox || !modal) &&
          relatedTarget &&
          !isPointerDownRef.current &&
          // Fix React 18 Strict Mode returnFocus due to double rendering.
          // For an "untrapped" typeable combobox (input role=combobox with
          // initialFocus=false), re-opening the popup and tabbing out should still close it even
          // when the previously focused element (e.g. the next tabbable outside the popup) is
          // focused again. Otherwise, the popup remains open on the second Tab sequence:
          // click input -> Tab (closes) -> click input -> Tab.
          // Allow closing when `isUntrappedTypeableCombobox` regardless of the previously focused element.
          (isUntrappedTypeableCombobox || relatedTarget !== getPreviouslyFocusedElement()) &&
          !isInside(relatedTarget) &&
          !contains(relatedTarget, floating) &&
          !context.triggerElements.hasMatchingElement((trigger) =>
            contains(trigger, relatedTarget),
          ) &&
          !tree?.descendantContains(
            nodeId,
            relatedTarget,
            /* includeClosed */ false,
            /* includeTriggers */ true,
          ) &&
          !tree
            ?.ancestors(nodeId)
            .some((node) =>
              [
                node.context?.elements.floating,
                getFloatingFocusElement(node.context?.elements.floating),
                node.context?.elements.domReference,
              ].includes(relatedTarget),
            )
        ) {
          // A popup that stays mounted after it closed (during its exit animation or after
          // `preventUnmountOnClose()`) already reported that close.
          if (store.select('open')) {
            store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event));
          }
        }
      });
    }

    function markInsideFocusOut(event: FocusEvent) {
      if (pointerDownOutsideRef.current) {
        return;
      }

      insideFocusOutEvents.add(event);
    }

    const anchorElement = isHTMLElement(domReference) && domReference;

    return mergeCleanups(
      anchorElement && addEventListener(anchorElement, 'focusout', handleFocusOutside),
      anchorElement && addEventListener(anchorElement, 'pointerdown', handlePointerDown),
      floating && addEventListener(floating, 'focusout', handleFocusOutside),
      floating && portalContext && addEventListener(floating, 'focusout', markInsideFocusOut, true),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `isInside` reads the values below
  }, [
    disabled,
    domReference,
    floating,
    floatingFocusElement,
    modal,
    tree,
    portalContext,
    store,
    closeOnFocusOut,
    isUntrappedTypeableCombobox,
    open,
    route,
  ]);

  // Hide everything outside the floating tree from assistive tech while open.
  useIsoLayoutEffect(() => {
    if (disabled || !floating || !open) {
      return undefined;
    }

    // Don't hide portals nested within the parent portal.
    const portalElements = [
      floating,
      ...(portalNode?.querySelectorAll('[data-base-ui-portal]') ?? []),
    ];

    return mergeCleanups(
      markOthers(portalElements),
      (modal || isUntrappedTypeableCombobox) &&
        markOthers(
          [
            ...portalElements,
            ...route.map((ref) => ref.current),
            ...(propsRef.current.getInsideElements?.() ?? []),
            tree
              ?.ancestors(store.select('popupNodeId'))
              .find((node) => isTypeableCombobox(node.context?.elements.domReference || null))
              ?.context?.elements.domReference,
            followsTrigger ? domReference : null,
            isUntrappedTypeableCombobox && contains(comboboxInputGroup, domReference)
              ? comboboxInputGroup
              : null,
            // Keep the input's `<label>`s exposed so it keeps its accessible name.
            ...(isUntrappedTypeableCombobox
              ? [domReference, ...((domReference as HTMLInputElement).labels ?? [])]
              : []),
          ].filter((element) => element != null),
          { ariaHidden: true, mark: false },
        ),
    );
  }, [
    open,
    disabled,
    domReference,
    floating,
    modal,
    portalContext,
    portalNode,
    isUntrappedTypeableCombobox,
    comboboxInputGroup,
    tree,
    store,
    followsTrigger,
    route,
    propsRef,
  ]);

  // Focus the initial element when the floating element opens.
  useIsoLayoutEffect(() => {
    if (!open || disabled || !floatingFocusElement) {
      return;
    }

    const { openSession } = store.context;
    lastInteractionTypeRef.current = '';

    const doc = ownerDocument(floatingFocusElement);
    const previouslyFocusedElement = activeElement(doc);

    // Wait for any layout effect state setters to execute to set `tabIndex`.
    queueMicrotask(() => {
      const { initialFocus = true, openInteractionType } = propsRef.current;
      const target =
        typeof initialFocus === 'function' ? initialFocus(openInteractionType || '') : initialFocus;

      if (
        target === undefined ||
        target === false ||
        contains(floatingFocusElement, previouslyFocusedElement)
      ) {
        return;
      }

      // `null` should fallback to default behavior in case of an empty ref.
      const elToFocus =
        (target !== true && resolveRef(target)) ||
        tabbable(floatingFocusElement)[0] ||
        floatingFocusElement;
      const hadFocusInside = contains(floatingFocusElement, activeElement(doc));
      const { openEvent } = store.context;

      // enqueueFocus returns a rAF-cancel function; we intentionally don't cancel this focus.
      void enqueueFocus(elToFocus, {
        // Screen readers re-sync focus to their cursor right after a synthesized press. A focus
        // that lands a frame later reads as a stray move and gets pulled back to the reference.
        sync: openEvent?.type === 'mousedown' && isVirtualClick(openEvent as MouseEvent),
        preventScroll: elToFocus === floatingFocusElement,
        shouldFocus() {
          const currentActiveElement = activeElement(doc);

          return (
            // A controlled popup may refuse a close request. Only an actual close or a
            // subsequent opening invalidates this frame.
            store.select('open') &&
            store.context.openSession === openSession &&
            (hadFocusInside ||
              currentActiveElement === elToFocus ||
              !contains(floatingFocusElement, currentActiveElement))
          );
        },
      });
    });
  }, [disabled, open, floatingFocusElement, propsRef, store]);

  // A return-focus queued by the effect cleanup. If the effect re-arms in the same commit, a
  // dependency changed while the popup stayed open, so the cleanup was not a close.
  const pendingReturnFocusRef = React.useRef<{
    cancelled: boolean;
    requests: CloseRequestSession;
  } | null>(null);
  const beforeUnmountRef = React.useRef<(() => void) | null>(null);

  // Track return focus targets and restore focus when the floating element closes. The policy
  // lives in `returnFocus.ts`; this effect samples its facts, schedules it and moves focus.
  useIsoLayoutEffect(() => {
    if (!open || !floatingFocusElement) {
      pendingReturnFocusRef.current = null;
      return undefined;
    }

    const pending = pendingReturnFocusRef.current;
    if (pending) {
      pending.cancelled = true;
    }
    beforeUnmountRef.current = null;
    pendingReturnFocusRef.current = null;
    const requests = pending?.requests ?? startCloseRequestSession(store.context);
    const { openSession } = store.context;

    const doc = ownerDocument(floatingFocusElement);
    // The trigger and popup can live in different roots. Keep the popup's root
    // through unmount since the document only sees the host of a closed root.
    const root = floatingFocusElement.getRootNode();
    // Across frames, compare focus and body in the same document.
    const reference = domReference && ownerDocument(domReference) === doc ? domReference : doc;

    function getActiveElement() {
      const focused = isShadowRoot(root) && root.activeElement;
      return activeElement(focused || reference) ?? activeElement(doc);
    }

    const session: ReturnFocusSession = {
      reference: domReference,
      before: getActiveElement(),
      preferBefore: propsRef.current.openInteractionType === null,
      // False only while the manager is disabled for this open cycle (Popover hover-open).
      managed: !disabled,
      parent: parentClosedReturnTargetRef,
    };
    pointerPressedRef.current = false;
    addPreviouslyFocusedElement(
      session.before === doc.body && !session.preferBefore ? domReference : session.before,
    );
    closedReturnTargetRef.current = null;

    function isOwnFocus(activeEl: Element | null) {
      return !!(
        contains(floating, activeEl) ||
        contains(portalNode, activeEl) ||
        isInsideElement(propsRef.current, activeEl) ||
        tree?.descendantContains(store.select('popupNodeId'), activeEl, true)
      );
    }

    return () => {
      // Before a same-commit deletion removes the DOM (`FloatingPortal` renders its node last).
      const focusedAtClose = getActiveElement();
      const ownedFocusAtClose = isOwnFocus(focusedAtClose);
      const pressed = pointerPressedRef.current;
      const job = { cancelled: false, requests };
      pendingReturnFocusRef.current = job;

      // Wait until refs, props and any synchronous onOpenChange have committed.
      function resolveReturn() {
        const request = requests.pending;
        if (request) {
          request.nested = store.select('popupParentNodeId') != null;
        }
        const intent = getCloseIntent(request, lastInteractionTypeRef.current, pressed, () =>
          isPreventScrollSupported(doc),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps -- Read the props committed by the close.
        const { returnFocus = true, getDefaultReturnFocus } = propsRef.current;
        let value: ReturnFocusValue;
        if (intent?.suppress && disabled) {
          value = false;
        } else if (typeof returnFocus === 'function') {
          value = returnFocus(intent?.type ?? '');
        } else {
          value = typeof returnFocus === 'object' ? returnFocus.current : returnFocus;
        }
        return { intent, value, getDefaultReturnFocus };
      }

      // When an open popup is removed or replaced directly there is no closing render.
      // Its callback still needs the outgoing trigger and popup refs.
      let decision = !disabled && store.select('open') ? resolveReturn() : undefined;
      function getDecision() {
        decision ??= resolveReturn();
        return decision;
      }
      beforeUnmountRef.current = getDecision;
      // A child portaled outside its parent may be the only manager that owns focus.
      // Whichever manager reaches the parent's target first handles the return for both.
      let returned = false;
      closedReturnTargetRef.current = () => {
        if (returned) {
          return null;
        }
        const { getDefaultReturnFocus, value } = getDecision();
        const target = getReturnTarget(session, getDefaultReturnFocus?.() ?? value);
        returned = !!target;
        return target;
      };

      queueMicrotask(() => {
        if (job.cancelled) {
          return;
        }
        beforeUnmountRef.current = null;
        // Release the session after the other managers in this commit have run.
        const resolveTarget = closedReturnTargetRef.current;
        let deferredTarget: Element | null = null;
        queueMicrotask(() => {
          if (closedReturnTargetRef.current === resolveTarget) {
            closedReturnTargetRef.current = deferredReturnTarget(returned ? null : deferredTarget);
          }
        });
        const { intent, value, getDefaultReturnFocus } = getDecision();
        const explicit = !getDefaultReturnFocus && value != null && typeof value === 'object';
        takeCloseRequest(store.context, requests);
        const run = () => {
          // A held press can outlive a whole reopen and close, leaving the popup closed again.
          if (returned || (intent?.settle && store.context.openSession !== openSession)) {
            return;
          }
          const activeEl = getActiveElement();
          if (store.select('open') && !intent?.type && floatingFocusElement.isConnected) {
            return;
          }
          const ownsFocus = isOwnFocus(activeEl);
          if (explicit && !ownsFocus) {
            const popup = closest(
              activeEl,
              `[${FOCUSABLE_ATTRIBUTE}][data-open],[data-popup-open][aria-expanded="true"]`,
            );
            if (
              popup &&
              !contains(popup, domReference ?? session.before) &&
              !contains(popup, value)
            ) {
              return;
            }
          }
          // Removal of a focused control outside this popup must not redirect focus back here.
          if (
            !ownedFocusAtClose &&
            focusedAtClose !== doc.body &&
            activeEl === doc.body &&
            !focusedAtClose?.isConnected &&
            !explicit
          ) {
            return;
          }
          const action = getReturnFocusAction(
            session,
            intent,
            getDefaultReturnFocus?.() ?? value,
            explicit,
            activeEl,
            ownsFocus,
            ownedFocusAtClose,
            store.select('open'),
          );
          // A nested modal can still hide our destination until its parent unmounts.
          // Let that child finish the return without retaining this session through exit.
          if (
            !action &&
            ownsFocus &&
            !contains(floating, activeEl) &&
            !intent?.suppress &&
            !intent?.handoff &&
            !intent?.settle
          ) {
            deferredTarget = getReturnTarget(session, getDefaultReturnFocus?.() ?? value);
          }
          if (action) {
            const [element, focusOptions] = action;
            if (focusOptions) {
              returned = true;
              element.focus(focusOptions);
            } else {
              element.blur();
            }
          }
        };

        if (!intent?.settle) {
          run();
          return;
        }

        // Let the press land first: mousedown's default focus, then a `<label>`/onclick focus on
        // click. The next press or key may reopen the popup first; the new session owns focus then.
        // Not `useTimeout`: the deferred return must survive this component unmounting, which a
        // non-animated popup does in the same flush as its close.
        const settle = () => Timeout.create().start(0, run);
        if (intent.settle === SETTLE_RELEASE) {
          waitForPointerRelease(doc, settle);
        } else {
          settle();
        }
      });
    };
  }, [
    open,
    disabled,
    floating,
    floatingFocusElement,
    propsRef,
    tree,
    domReference,
    portalNode,
    store,
    parentClosedReturnTargetRef,
  ]);

  // An immediate unmount can precede the close microtask. Resolve the callback while it can
  // still inspect refs inside the popup, after the return job above has been queued.
  useIsoLayoutEffect(() => {
    return () => {
      beforeUnmountRef.current?.();
    };
  }, []);

  // Synchronize the focus manager state (modal, closeOnFocusOut, open, etc.) to the
  // FloatingPortal context, which uses it to decide whether to render its own guards.
  useIsoLayoutEffect(() => {
    if (disabled || !portalContext) {
      return undefined;
    }

    portalContext.setFocusManagerState({
      modal,
      open,
      route,
      onGuardFocus: handleGuardFocus,
    });

    return () => {
      portalContext.setFocusManagerState(null);
    };
  }, [disabled, portalContext, modal, open, route, handleGuardFocus]);

  // Keep the floating element tabIndex in sync and clear stale focus records.
  useIsoLayoutEffect(() => {
    if (disabled || !floatingFocusElement) {
      return undefined;
    }
    handleTabIndex(floatingFocusElement);
    return () => {
      queueMicrotask(clearDisconnectedPreviouslyFocusedElements);
    };
  }, [disabled, floatingFocusElement]);

  const shouldRenderGuards =
    open && !disabled && (modal ? !isUntrappedTypeableCombobox : portalContext != null);

  return (
    <ClosedReturnTargetContext.Provider value={closedReturnTargetRef}>
      {shouldRenderGuards && (
        <FocusGuard data-type="inside" ref={route[BEFORE_CONTENT]} onFocus={handleGuardFocus} />
      )}
      {children}
      {shouldRenderGuards && (
        <FocusGuard data-type="inside" ref={route[AFTER_CONTENT]} onFocus={handleGuardFocus} />
      )}
    </ClosedReturnTargetContext.Provider>
  );
}
