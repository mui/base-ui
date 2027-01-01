'use client';
/* eslint-disable react/no-unused-prop-types -- read through `propsRef` */
import * as React from 'react';
import { getNodeName, isHTMLElement, isShadowRoot } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { platform } from '@base-ui/utils/platform';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { FOCUSABLE_ATTRIBUTE } from '../constants';
import { FocusGuard } from './FocusGuard';
import { isTypeableCombobox, getFloatingFocusElement, isTypeableElement } from '../element';
import { isVirtualClick, isVirtualPointerEvent, stopEvent } from '../event';
import {
  tabbable,
  focusable,
  isOutsideEvent,
  isInTabOrder,
  isFocusable,
  isTabbable,
  getNextTabbable,
  getPreviousTabbable,
  getTabbableNearElement,
} from './tabbable';
import { isElementVisible } from '../../../internals/composite/listIndex';
import type { PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { enqueueFocus } from './enqueueFocus';
import { markOthers } from './markOthers';
import { usePortalContext } from '../portal/FloatingPortal';
import { CLICK_TRIGGER_IDENTIFIER } from '../../../internals/constants';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import { resolveRef } from '../../resolveRef';

function getEventType(event: Event, lastInteractionType: InteractionType): InteractionType {
  if ('key' in event) {
    return 'keyboard';
  }

  if ('touches' in event) {
    return 'touch';
  }

  if (!('relatedTarget' in event)) {
    // Neither a mouse, pointer nor focus event.
    return '';
  }

  const { pointerType, detail } = event as PointerEvent;

  return (
    (pointerType as InteractionType) ||
    // A trusted click without a pointerType is keyboard/AT; only synthesized
    // clicks (e.g. a test harness) pair an empty pointerType with a click count.
    (pointerType === '' && isVirtualClick(event as PointerEvent)
      ? 'keyboard'
      : // Focus events can be caused by a preceding pointer interaction (e.g., focusout on outside
        // press), and onClick events may not contain a pointer type.
        lastInteractionType || (detail ? 'mouse' : 'keyboard'))
  );
}

const LIST_LIMIT = 20;
let previouslyFocusedElements: WeakRef<Element>[] = [];

function addPreviouslyFocusedElement(element: Element | null) {
  previouslyFocusedElements = previouslyFocusedElements.filter(
    (entry) => entry.deref()?.isConnected,
  );

  if (element && getNodeName(element) !== 'body') {
    previouslyFocusedElements = [
      ...previouslyFocusedElements.slice(1 - LIST_LIMIT),
      new WeakRef(element),
    ];
  }
}

function getPreviouslyFocusedElement(accept?: (element: Element) => boolean) {
  for (let i = previouslyFocusedElements.length - 1; i >= 0; i -= 1) {
    const element = previouslyFocusedElements[i].deref();

    if (element?.isConnected && (!accept || accept(element))) {
      return element;
    }
  }

  return null;
}

/**
 * Whether an element isn't hidden or outside an open popup, such as behind a modal.
 */
function isExposed(element: Element) {
  return !closest(element, '[hidden],[data-base-ui-inert]');
}

interface OpenPopup {
  element: Element;
  trapsFocus: { readonly current: boolean };
}

// The open popups that manage focus, in the order they opened. A nested popup can be rendered
// outside its parent, so neither the DOM nor React context tells which modal it opened over.
const openPopups: OpenPopup[] = [];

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
   * replacement triggers are known. Consumer targets are resolved during cleanup instead.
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
  /**
   * Overrides the element to focus when tabbing forward out of the floating element.
   */
  nextFocusableElement?: React.RefObject<HTMLElement | null> | undefined;
  /**
   * Overrides the element to focus when tabbing backward out of the floating element.
   */
  previousFocusableElement?: HTMLElement | null | undefined;
  /**
   * Ref to the focus guard preceding the floating element content.
   * Can be useful to focus the popup programmatically.
   */
  beforeContentFocusGuardRef?: React.RefObject<HTMLSpanElement | null> | undefined;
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
    nextFocusableElement,
    previousFocusableElement,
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
  const trapsFocusRef = useValueAsRef(modal && !isUntrappedTypeableCombobox);

  const respectFocusRef = React.useRef(false);
  const preventReturnFocusRef = React.useRef(false);
  const pointerDownOutsideRef = React.useRef(false);
  const closeTypeRef = React.useRef<InteractionType>('');
  const lastInteractionTypeRef = React.useRef<InteractionType>('');

  // A return-focus queued by the effect cleanup. If the effect re-arms in the same commit, a
  // dependency changed while the popup stayed open, so the cleanup was not a close.
  const pendingReturnFocusRef = React.useRef<{ cancelled: boolean } | null>(null);

  const beforeGuardRef = useMergedRefs(
    props.beforeContentFocusGuardRef,
    portalContext?.beforeInsideRef,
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

  function isInsideElement(element: Element | null) {
    return propsRef.current
      .getInsideElements?.()
      .some((insideElement) => contains(insideElement, element));
  }

  function isInside(element: Element | null) {
    return (
      contains(floating, element) ||
      contains(domReference, element) ||
      contains(portalNode, element) ||
      isInsideElement(element)
    );
  }

  // Prevent Tab from escaping the modal when there are no tabbable elements.
  React.useEffect(() => {
    if (disabled || !modal || isUntrappedTypeableCombobox) {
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
  }, [disabled, floatingFocusElement, modal, isUntrappedTypeableCombobox]);

  // Track pointer/keyboard interactions to disambiguate focus and outside presses.
  React.useEffect(() => {
    if (disabled || !floatingFocusElement) {
      return undefined;
    }

    const doc = ownerDocument(floatingFocusElement);

    function clearPointerDownOutside() {
      pointerDownOutsideRef.current = false;
    }

    return mergeCleanups(
      addEventListener(
        doc,
        'pointerdown',
        (event) => {
          respectFocusRef.current = !open;
          if (!open) {
            return;
          }
          const target = getTarget(event) as Element | null;
          pointerDownOutsideRef.current = !isInside(target);
          lastInteractionTypeRef.current = (event.pointerType as InteractionType) || 'keyboard';

          if (closest(target, `[${CLICK_TRIGGER_IDENTIFIER}]`)) {
            handlePointerDown();
          }
        },
        true,
      ),
      addEventListener(doc, 'pointerup', clearPointerDownOutside, true),
      addEventListener(doc, 'pointercancel', clearPointerDownOutside, true),
      addEventListener(
        doc,
        'keydown',
        (event) => {
          // Don't undo navigation or typing that started during the exit animation.
          if (open || event.key === 'Tab' || event.key.length === 1) {
            respectFocusRef.current = !open;
          }
          lastInteractionTypeRef.current = 'keyboard';
        },
        true,
      ),
      // Avoid a stale `true` leaking into the next open (e.g. keep-mounted popups)
      // if the popup dismissed between pointerdown and pointerup.
      clearPointerDownOutside,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `isInside` reads the values below
  }, [disabled, floating, domReference, floatingFocusElement, open, portalNode]);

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
    if (disabled || !closeOnFocusOut) {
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
          ![
            portalContext?.beforeOutsideRef.current,
            portalContext?.afterOutsideRef.current,
            nextFocusableElement?.current,
          ].includes(relatedTarget) &&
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
          preventReturnFocusRef.current = true;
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
    nextFocusableElement,
  ]);

  // Hide everything outside the floating tree from assistive tech while open.
  React.useEffect(() => {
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
            portalContext?.beforeInsideRef.current,
            portalContext?.afterInsideRef.current,
            portalContext?.beforeOutsideRef.current,
            portalContext?.afterOutsideRef.current,
            ...(propsRef.current.getInsideElements?.() ?? []),
            tree
              ?.ancestors(store.select('popupNodeId'))
              .find((node) => isTypeableCombobox(node.context?.elements.domReference || null))
              ?.context?.elements.domReference,
            previousFocusableElement,
            nextFocusableElement?.current,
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
    nextFocusableElement,
    previousFocusableElement,
    propsRef,
  ]);

  // Focus the initial element when the floating element opens.
  useIsoLayoutEffect(() => {
    if (!open || disabled || !floatingFocusElement) {
      return;
    }

    respectFocusRef.current = false;
    closeTypeRef.current = '';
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
            // If the floating element has closed before this runs — e.g. tabbing out of a
            // kept-mounted popup — don't pull focus back onto the initial element after it has
            // legitimately moved elsewhere.
            openRef.current &&
            (hadFocusInside ||
              currentActiveElement === elToFocus ||
              !contains(floatingFocusElement, currentActiveElement))
          );
        },
      });
    });
  }, [disabled, open, floatingFocusElement, propsRef, openRef, store]);

  // Track return focus targets and restore focus on unmount/close.
  useIsoLayoutEffect(() => {
    const pendingReturnFocus = pendingReturnFocusRef.current;
    pendingReturnFocusRef.current = null;

    if (disabled || !floatingFocusElement) {
      return undefined;
    }

    if (pendingReturnFocus) {
      pendingReturnFocus.cancelled = true;
    }

    const { events } = store.context;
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

    const elementFocusedBeforeOpen = getActiveElement();

    // Only an explicit `null` interaction type represents a programmatic open.
    const preferPreviousFocus = propsRef.current.openInteractionType === null;

    // Safari and Firefox on macOS don't focus a pressed button, so record the reference instead.
    addPreviouslyFocusedElement(
      elementFocusedBeforeOpen === doc.body && !preferPreviousFocus
        ? domReference
        : elementFocusedBeforeOpen,
    );

    function onOpenChangeLocal({
      open: nextOpen,
      reason,
      nativeEvent,
      triggerElement,
    }: FloatingUIOpenChangeDetails) {
      if (!nextOpen) {
        // Let outside presses and keyboard navigation transfer focus to their destination.
        respectFocusRef.current =
          reason === REASONS.outsidePress ||
          reason === REASONS.focusOut ||
          reason === REASONS.siblingOpen;
        closeTypeRef.current = getEventType(nativeEvent, lastInteractionTypeRef.current);
      }

      if (reason === REASONS.outsidePress) {
        let canReturnFocus =
          store.select('popupParentNodeId') != null ||
          isVirtualClick(nativeEvent as MouseEvent) ||
          isVirtualPointerEvent(nativeEvent as PointerEvent);

        if (!canReturnFocus) {
          // On outside press, only return focus to the reference when the browser supports the
          // `focus({ preventScroll })` option; without it, restoring focus scrolls the page.
          // Chrome on Android and Samsung Internet still don't support `preventScroll`
          // (https://issues.chromium.org/issues/41453122), so the runtime check keeps return
          // focus disabled there to avoid the scroll jump.
          doc.createElement('div').focus({
            get preventScroll() {
              canReturnFocus = true;
              return false;
            },
          });
        }

        preventReturnFocusRef.current = !canReturnFocus;
      } else if (
        // Focus guards transfer focus themselves; other close handlers may still need return focus.
        (reason === REASONS.focusOut && triggerElement?.hasAttribute('data-base-ui-focus-guard')) ||
        (reason === REASONS.triggerHover && nativeEvent.type === 'mouseleave')
      ) {
        preventReturnFocusRef.current = true;
      }
    }

    events.on('openChange', onOpenChangeLocal);

    // This popup is already listed when the effect runs again while it's open.
    const index = openPopups.findIndex((popup) => popup.element === floatingFocusElement);
    const popupsBelow = openPopups.slice(0, index === -1 ? undefined : index);

    function getParentModal() {
      for (let i = popupsBelow.length - 1; i >= 0; i -= 1) {
        const popup = popupsBelow[i];
        if (
          popup.trapsFocus.current &&
          ownerDocument(popup.element) === doc &&
          openPopups.includes(popup)
        ) {
          return popup;
        }
      }
      return undefined;
    }

    function getDefaultReturnElement(parentModal?: OpenPopup) {
      const candidates = [
        domReference,
        elementFocusedBeforeOpen !== doc.body && elementFocusedBeforeOpen,
      ];

      if (preferPreviousFocus) {
        candidates.reverse();
      }

      // Stay inside a parent modal that is still open, on an element that can take focus.
      if (parentModal) {
        // Includes the popups opened from the modal.
        const popups = openPopups.slice(openPopups.indexOf(parentModal));
        const isInModal = (element: Element) =>
          ownerDocument(element) === doc &&
          popups.some((popup) => contains(popup.element, element));

        return (
          candidates.find(
            (element) =>
              element &&
              (isInModal(element) ||
                // Shadow roots have no markers, so only the trigger is trusted there.
                (isExposed(element) &&
                  (element === domReference || !isShadowRoot(element.getRootNode())))) &&
              (isFocusable(element) || tabbable(element).length > 0),
          ) ||
          getPreviouslyFocusedElement((element) => isInModal(element) && isFocusable(element)) ||
          parentModal.element
        );
      }

      return (
        candidates.find((element) => element && element.isConnected) ||
        getPreviouslyFocusedElement((element) => ownerDocument(element) === doc) ||
        null
      );
    }

    return () => {
      events.off('openChange', onOpenChangeLocal);

      const activeEl = getActiveElement();
      const isFocusInsideFloatingTree =
        contains(floating, activeEl) ||
        isInsideElement(activeEl) ||
        tree?.descendantContains(store.select('popupNodeId'), activeEl, /* includeClosed */ true);

      // eslint-disable-next-line react-hooks/exhaustive-deps
      const { returnFocus = true, getDefaultReturnFocus } = propsRef.current;
      const closeType = closeTypeRef.current;

      // Resolved here: a consumer's callback or ref can depend on what unmounts with the popup.
      const consumerTarget =
        typeof returnFocus === 'function' ? returnFocus(closeType) : returnFocus;
      const resolvedTarget =
        typeof consumerTarget === 'object' ? resolveRef(consumerTarget) : consumerTarget;

      const preferExplicitTarget =
        !respectFocusRef.current && resolvedTarget != null && typeof resolvedTarget === 'object';
      // Inside a parent modal, wait until everything removed with the popup is disconnected.
      const hasParentModal = getParentModal() != null;
      const defaultReturnElement = hasParentModal ? null : getDefaultReturnElement();
      const defaultReturnPortal = closest(defaultReturnElement, '[data-base-ui-portal]');
      const floatingPortal = closest(floating, '[data-base-ui-portal]');
      const isFocusInsidePortal = contains(floatingPortal, activeEl);

      const job = { cancelled: false };
      pendingReturnFocusRef.current = job;

      queueMicrotask(() => {
        if (pendingReturnFocusRef.current === job) {
          pendingReturnFocusRef.current = null;
        }

        const isPrevented = preventReturnFocusRef.current;
        // A cancelled return must also clear suppression before the next close.
        preventReturnFocusRef.current = false;

        // A new target (such as an autoFocus input) can mount after cleanup in the same commit.
        const current = getActiveElement();
        const hasFocusMoved = ![activeEl, doc.body].includes(current);

        if (
          job.cancelled ||
          isPrevented ||
          !returnFocus ||
          (!preferExplicitTarget && hasFocusMoved)
        ) {
          return;
        }

        // A menu item can open another popup before the menu finishes exiting.
        if (preferExplicitTarget && !contains(floating, current)) {
          const popup = closest(
            current,
            `[${FOCUSABLE_ATTRIBUTE}][data-open],[data-popup-open][aria-expanded="true"]`,
          );
          if (
            popup &&
            !contains(popup, domReference ?? elementFocusedBeforeOpen) &&
            !contains(popup, resolvedTarget)
          ) {
            return;
          }
        }

        const target = getDefaultReturnFocus?.() ?? resolvedTarget;
        if (target === undefined || target === false) {
          return;
        }

        // `true`, and `null` in case of an empty ref, fall back to the default element. That is
        // resolved again if it was removed with a popup's portal: a closing popup's elements are
        // still connected while its effects clean up, and must not be candidates.
        const parentModal = hasParentModal ? getParentModal() : undefined;
        const returnElement =
          (typeof target === 'object' && target) ||
          (hasParentModal || defaultReturnPortal?.isConnected === false
            ? getDefaultReturnElement(parentModal)
            : defaultReturnElement);

        // `returnElement` if it is tabbable, otherwise its first tabbable child,
        // otherwise `returnElement` itself (which may not be tabbable at all). The parent modal
        // fallback focuses the popup itself, like `restoreFocus="popup"`, unless it's the explicit
        // target or had focus before (Safari doesn't focus a clicked button).
        let elToFocus =
          returnElement &&
          (returnElement !== parentModal?.element ||
            returnElement === target ||
            returnElement === elementFocusedBeforeOpen) &&
          !isTabbable(returnElement)
            ? tabbable(returnElement)[0] || returnElement
            : returnElement;

        // A hidden element, such as an item in a closed Select or `keepMounted` Menu, can't take
        // focus. Use the newest visible element focused before it instead, unless the closing
        // commit already moved focus (e.g. `autoFocus`).
        if (elToFocus?.isConnected && closest(elToFocus, '[hidden]')) {
          elToFocus =
            (!hasFocusMoved &&
              getPreviouslyFocusedElement(
                (element) => ownerDocument(element) === doc && isExposed(element),
              )) ||
            null;
        }

        if (
          isHTMLElement(elToFocus) &&
          // If the focus moved somewhere else after mount, avoid returning focus
          // since it likely entered a different element which should be
          // respected: https://github.com/floating-ui/floating-ui/issues/2607
          (preferExplicitTarget ||
            elToFocus === activeEl ||
            activeEl === doc.body ||
            // The focused element was removed with the popup's portal.
            (isFocusInsidePortal && !floatingPortal?.isConnected) ||
            isFocusInsideFloatingTree)
        ) {
          const focusOptions: FocusOptions = { preventScroll: true };

          if (closeType === 'keyboard') {
            focusOptions.focusVisible = true;
          }

          elToFocus.focus(focusOptions);
        }
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `isInsideElement` is stable
  }, [disabled, floating, floatingFocusElement, propsRef, tree, domReference, store]);

  // Runs after the effect above, which reads the popups that were open before this one.
  useIsoLayoutEffect(() => {
    if (disabled || !open || !floatingFocusElement) {
      return undefined;
    }

    const popup = { element: floatingFocusElement, trapsFocus: trapsFocusRef };
    openPopups.push(popup);

    return () => {
      openPopups.splice(openPopups.indexOf(popup), 1);
    };
  }, [disabled, open, floatingFocusElement, trapsFocusRef]);

  // Safari may randomly scroll to the bottom of the page if an input inside a popup has focus
  // when the popup unmounts from the DOM.
  // By blurring it before the popup unmounts, we can prevent this behavior.
  useIsoLayoutEffect(() => {
    if (platform.engine.webkit && !open && floating) {
      const activeEl = activeElement(ownerDocument(floating));

      if (isTypeableElement(activeEl) && contains(floating, activeEl)) {
        (activeEl as HTMLElement).blur();
      }
    }
  }, [open, floating]);

  // Synchronize the focus manager state (modal, closeOnFocusOut, open, etc.) to the
  // FloatingPortal context, which uses it to decide whether to render its own guards.
  useIsoLayoutEffect(() => {
    if (disabled || !portalContext) {
      return undefined;
    }

    portalContext.setFocusManagerState({
      modal,
      closeOnFocusOut,
      open,
      store,
    });

    return () => {
      portalContext.setFocusManagerState(null);
    };
  }, [disabled, portalContext, modal, open, store, closeOnFocusOut]);

  useIsoLayoutEffect(() => {
    if (!disabled && floatingFocusElement) {
      handleTabIndex(floatingFocusElement);
    }
  }, [disabled, floatingFocusElement]);

  function handleGuardFocus(event: React.FocusEvent, isAfter: boolean) {
    if (modal) {
      const elements = floatingFocusElement ? tabbable(floatingFocusElement) : [];
      elements[isAfter ? 0 : elements.length - 1]?.focus();
    } else if (portalContext && portalNode) {
      if (!isAfter || closeOnFocusOut) {
        preventReturnFocusRef.current = isAfter;
      }

      let target;
      if (isOutsideEvent(event, portalNode)) {
        target = (isAfter ? getPreviousTabbable : getNextTabbable)(domReference);
      } else if (isAfter) {
        // A closed popup that stays mounted for its exit animation no longer renders the
        // guards after the reference, so continue the tab order from the reference itself.
        target =
          nextFocusableElement?.current ??
          portalContext.afterOutsideRef.current ??
          getTabbableNearElement(domReference, 1, floating);
      } else {
        target = previousFocusableElement ?? portalContext.beforeOutsideRef.current;
      }

      target?.focus();
    }
  }

  const shouldRenderGuards =
    !disabled && (modal ? !isUntrappedTypeableCombobox : portalContext != null);

  return (
    <React.Fragment>
      {shouldRenderGuards && (
        <FocusGuard
          data-type="inside"
          ref={beforeGuardRef}
          onFocus={(event) => handleGuardFocus(event, false)}
        />
      )}
      {children}
      {shouldRenderGuards && (
        <FocusGuard
          data-type="inside"
          ref={portalContext?.afterInsideRef}
          onFocus={(event) => handleGuardFocus(event, true)}
        />
      )}
    </React.Fragment>
  );
}
