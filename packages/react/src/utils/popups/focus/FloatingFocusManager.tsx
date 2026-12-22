'use client';
import * as React from 'react';
import { getNodeName, isHTMLElement, isShadowRoot } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { platform } from '@base-ui/utils/platform';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { FocusGuard } from './FocusGuard';
import { isTypeableCombobox, getFloatingFocusElement, isTypeableElement } from '../element';
import { isVirtualClick, isVirtualPointerEvent, stopEvent } from '../event';
import {
  tabbable,
  focusable,
  isOutsideEvent,
  isTabbable,
  getNextTabbable,
  getParentElement,
  getPreviousTabbable,
  getTabbableNearElement,
} from './tabbable';
import type { FocusableElement } from './tabbable';
import { isElementVisible } from '../../../internals/composite/listIndex';
import type { PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { createAttribute } from '../createAttribute';
import { enqueueFocus } from './enqueueFocus';
import { markOthers } from './markOthers';
import { usePortalContext } from '../portal/FloatingPortal';
import { CLICK_TRIGGER_IDENTIFIER } from '../../../internals/constants';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import { resolveRef } from '../../resolveRef';

function getEventType(event: Event, lastInteractionType?: InteractionType): InteractionType {
  const win = ownerWindow(getTarget(event));
  if (event instanceof win.KeyboardEvent) {
    return 'keyboard';
  }
  if (event instanceof win.FocusEvent) {
    // Focus events can be caused by a preceding pointer interaction (e.g., focusout on outside press).
    // Prefer the last known pointer type if provided, else treat as keyboard.
    return lastInteractionType || 'keyboard';
  }
  if ('pointerType' in event) {
    // A trusted click without a pointerType is keyboard/AT; only synthesized
    // clicks (e.g. a test harness) pair an empty pointerType with a click count.
    return (
      (event.pointerType as InteractionType) ||
      (isVirtualClick(event as PointerEvent) ? 'keyboard' : lastInteractionType || 'mouse')
    );
  }
  if ('touches' in event) {
    return 'touch';
  }
  if (event instanceof win.MouseEvent) {
    // onClick events may not contain pointer events, and will fall through to here
    return lastInteractionType || (event.detail === 0 ? 'keyboard' : 'mouse');
  }
  return '';
}

const LIST_LIMIT = 20;
let previouslyFocusedElements: WeakRef<Element>[] = [];

function clearDisconnectedPreviouslyFocusedElements() {
  previouslyFocusedElements = previouslyFocusedElements.filter((entry) => {
    return entry.deref()?.isConnected;
  });
}

function addPreviouslyFocusedElement(element: Element | null | undefined) {
  clearDisconnectedPreviouslyFocusedElements();
  if (element && getNodeName(element) !== 'body') {
    previouslyFocusedElements.push(new WeakRef(element));
    if (previouslyFocusedElements.length > LIST_LIMIT) {
      previouslyFocusedElements = previouslyFocusedElements.slice(-LIST_LIMIT);
    }
  }
}

function getPreviouslyFocusedElement(skipHidden?: boolean) {
  clearDisconnectedPreviouslyFocusedElements();
  for (let i = previouslyFocusedElements.length - 1; i >= 0; i -= 1) {
    const element = previouslyFocusedElements[i].deref();
    // The marker skips elements outside an open popup, such as behind a modal.
    if (!skipHidden || !closest(element, '[hidden],[data-base-ui-inert]')) {
      return element;
    }
  }
  return undefined;
}

function getFirstTabbableElement(container: Element | null) {
  if (!container) {
    return null;
  }

  if (isTabbable(container)) {
    return container;
  }

  return tabbable(container)[0] || container;
}

function getLabels(element: Element | null): Element[] {
  if (!element) {
    return [];
  }

  const win = ownerWindow(element);
  if (element instanceof win.HTMLInputElement || element instanceof win.HTMLTextAreaElement) {
    return Array.from(element.labels ?? []);
  }

  return [];
}

function handleTabIndex(floatingFocusElement: HTMLElement) {
  if (
    floatingFocusElement.hasAttribute('tabindex') &&
    !floatingFocusElement.hasAttribute('data-tabindex')
  ) {
    return;
  }

  if (!floatingFocusElement.getAttribute('role')?.includes('dialog')) {
    return;
  }

  const focusableElements = focusable(floatingFocusElement);
  const tabbableContent = focusableElements.filter((element) => {
    const dataTabIndex = element.getAttribute('data-tabindex') || '';
    return (
      isTabbable(element) ||
      (element.hasAttribute('data-tabindex') && !dataTabIndex.startsWith('-'))
    );
  });
  const tabIndex = floatingFocusElement.getAttribute('tabindex');

  if (tabbableContent.length === 0) {
    if (tabIndex !== '0') {
      floatingFocusElement.setAttribute('tabindex', '0');
      // Mark our own write so the externally-managed early-return above doesn't
      // mistake it for a user-authored `tabindex` and freeze management.
      floatingFocusElement.setAttribute('data-tabindex', '0');
    }
  } else if (
    tabIndex !== '-1' ||
    (floatingFocusElement.hasAttribute('data-tabindex') &&
      floatingFocusElement.getAttribute('data-tabindex') !== '-1')
  ) {
    floatingFocusElement.setAttribute('tabindex', '-1');
    floatingFocusElement.setAttribute('data-tabindex', '-1');
  }
}

// Popups that recover their own lost focus.
const recoveringPopups = new WeakSet<Node>();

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
   * Determines whether the floating element closes when focus moves outside of it and its
   * reference. This affects non-modal focus management. Lost focus is restored either way.
   * @default true
   */
  closeOnFocusOut?: boolean | undefined;
  /**
   * Overrides the element to focus when tabbing forward out of the floating element.
   */
  nextFocusableElement?: HTMLElement | React.RefObject<HTMLElement | null> | null | undefined;
  /**
   * Overrides the element to focus when tabbing backward out of the floating element.
   */
  previousFocusableElement?: HTMLElement | React.RefObject<HTMLElement | null> | null | undefined;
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
 * Provides focus management for the floating element.
 * @see https://floating-ui.com/docs/FloatingFocusManager
 * @internal
 */
export function FloatingFocusManager(props: FloatingFocusManagerProps): React.JSX.Element {
  const {
    store,
    children,
    disabled = false,
    initialFocus = true,
    returnFocus = true,
    getDefaultReturnFocus,
    restoreFocus = false,
    modal = true,
    closeOnFocusOut = true,
    openInteractionType = '',
    nextFocusableElement,
    previousFocusableElement,
    beforeContentFocusGuardRef,
    getInsideElements,
  } = props;

  const open = store.useState('open');
  const domReference = store.useState('anchorElement');
  const floating = store.useState('positionerElement');

  const storeContext = store.context;
  const { events } = storeContext;

  const ignoreInitialFocus = initialFocus === false;
  // A typeable combobox reference (e.g. input/textarea) with `initialFocus={false}`
  // has different focus semantics: focus is not trapped inside the floating element,
  // so in the modal case the guards are not rendered, but `aria-hidden` is still
  // applied to the outside nodes.
  const isUntrappedTypeableCombobox = isTypeableCombobox(domReference) && ignoreInitialFocus;

  const initialFocusRef = useValueAsRef(initialFocus);
  const returnFocusRef = useValueAsRef(returnFocus);
  // Read through a ref so a mid-open change can't re-run the return-focus effect, whose cleanup
  // would move focus while the floating element is still open.
  const getDefaultReturnFocusRef = useValueAsRef(getDefaultReturnFocus);
  const openInteractionTypeRef = useValueAsRef(openInteractionType);
  const openRef = useValueAsRef(open);

  const tree = store.useState('popupTree');
  const portalContext = usePortalContext();

  const preventReturnFocusRef = React.useRef(false);
  const isPointerDownRef = React.useRef(false);
  const pointerDownOutsideRef = React.useRef(false);
  const lastFocusedTabbableRef = React.useRef<FocusableElement | null>(null);
  const closeTypeRef = React.useRef<InteractionType>('');
  const lastInteractionTypeRef = React.useRef<InteractionType>('');

  const beforeGuardRef = React.useRef<HTMLSpanElement | null>(null);
  const afterGuardRef = React.useRef<HTMLSpanElement | null>(null);

  const mergedBeforeGuardRef = useMergedRefs(
    beforeGuardRef,
    beforeContentFocusGuardRef,
    portalContext?.beforeInsideRef,
  );
  const mergedAfterGuardRef = useMergedRefs(afterGuardRef, portalContext?.afterInsideRef);

  const blurTimeout = useTimeout();
  const pointerDownTimeout = useTimeout();
  const restoreFocusFrame = useAnimationFrame();

  const floatingFocusElement = getFloatingFocusElement(floating);

  const getTabbableContent = useStableCallback(
    (container: Element | null = floatingFocusElement) => {
      return container ? tabbable(container) : [];
    },
  );

  const getResolvedInsideElements = useStableCallback(
    () => getInsideElements?.().filter((element): element is Element => element != null) ?? [],
  );

  // Prevent Tab from escaping the modal when there are no tabbable elements.
  React.useEffect(() => {
    if (disabled || !modal) {
      return undefined;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Tab') {
        // The focus guards have nothing to focus, so we need to stop the event.
        if (
          contains(floatingFocusElement, activeElement(ownerDocument(floatingFocusElement))) &&
          getTabbableContent().length === 0 &&
          !isUntrappedTypeableCombobox
        ) {
          stopEvent(event);
        }
      }
    }

    const doc = ownerDocument(floatingFocusElement);
    return addEventListener(doc, 'keydown', onKeyDown);
  }, [disabled, floatingFocusElement, modal, isUntrappedTypeableCombobox, getTabbableContent]);

  // Track pointer/keyboard interactions to disambiguate focus and outside presses.
  React.useEffect(() => {
    if (disabled || !open) {
      return undefined;
    }

    const doc = ownerDocument(floatingFocusElement);

    function clearPointerDownOutside() {
      pointerDownOutsideRef.current = false;
    }

    function onPointerDown(event: PointerEvent) {
      const target = getTarget(event) as Element | null;
      const insideElements = getResolvedInsideElements();
      const pointerTargetInside =
        contains(floating, target) ||
        contains(domReference, target) ||
        contains(portalContext?.portalNode, target) ||
        insideElements.some((element) => contains(element, target));
      pointerDownOutsideRef.current = !pointerTargetInside;
      lastInteractionTypeRef.current =
        (event.pointerType as React.PointerEvent['pointerType']) || 'keyboard';

      if (closest(target, `[${CLICK_TRIGGER_IDENTIFIER}]`)) {
        isPointerDownRef.current = true;
        // Reset on the next tick so a single click on a click-trigger doesn't
        // permanently suppress focus-out closing for the lifetime of the instance.
        pointerDownTimeout.start(0, () => {
          isPointerDownRef.current = false;
        });
      }
    }

    function onKeyDown() {
      lastInteractionTypeRef.current = 'keyboard';
    }

    return mergeCleanups(
      addEventListener(doc, 'pointerdown', onPointerDown, true),
      addEventListener(doc, 'pointerup', clearPointerDownOutside, true),
      addEventListener(doc, 'pointercancel', clearPointerDownOutside, true),
      addEventListener(doc, 'keydown', onKeyDown, true),
      // Avoid a stale `true` leaking into the next open (e.g. keep-mounted popups)
      // if the popup dismissed between pointerdown and pointerup.
      clearPointerDownOutside,
    );
  }, [
    disabled,
    floating,
    domReference,
    floatingFocusElement,
    open,
    portalContext,
    pointerDownTimeout,
    getResolvedInsideElements,
  ]);

  // Close on focus out and restore focus within the floating tree when needed.
  React.useEffect(() => {
    if (disabled) {
      return undefined;
    }

    const doc = ownerDocument(floatingFocusElement);
    // Strict Mode can replay a dialog's focus effect, so focus leaves the popup twice before
    // either microtask runs. Mark each event, because the first microtask clears the shared flag.
    const insideFocusOutEvents = new WeakSet<FocusEvent>();
    let focusedElement: Element | null = null;
    let stopWatchingShadow: (() => void) | undefined;

    // In Safari, buttons lose focus when pressing them.
    function handlePointerDown() {
      isPointerDownRef.current = true;
      pointerDownTimeout.start(0, () => {
        isPointerDownRef.current = false;
      });
    }

    // Restores focus to the previously focused tabbable element to prevent
    // focus from being lost outside the floating tree.
    // Returns whether focus was restored to the popup container itself.
    function restoreLostFocus() {
      if (!restoreFocus || !store.select('open') || activeElement(doc) !== doc.body) {
        return false;
      }

      // Let the portal know that focus is still inside the floating tree.
      if (isHTMLElement(floatingFocusElement)) {
        floatingFocusElement.focus();
        // If explicitly requested to restore focus to the popup container, do not search
        // for the next/previous tabbable element.
        if (restoreFocus === 'popup') {
          // If the focused element is removed on pointerdown, the browser
          // tries to move focus to it right after the `.focus()` call above,
          // but because it's removed in the same tick, focus is lost instead.
          // Re-focusing asynchronously (next frame) wins that race, but only
          // while focus is still lost: focus moved elsewhere meanwhile is kept.
          restoreFocusFrame.request(() => {
            const currentActiveElement = activeElement(doc);
            if (
              store.select('open') &&
              (currentActiveElement == null || currentActiveElement === doc.body)
            ) {
              floatingFocusElement.focus();
            }
          });
          return true;
        }
      }

      const tabbableContent = getTabbableContent() as Array<Element | null>;
      const prevTabbable = lastFocusedTabbableRef.current;
      const nodeToFocus =
        (prevTabbable && tabbableContent.includes(prevTabbable) ? prevTabbable : null) ||
        tabbableContent[tabbableContent.length - 1] ||
        floatingFocusElement;

      if (isHTMLElement(nodeToFocus)) {
        nodeToFocus.focus();
      }
      return false;
    }

    function handleFocusOutside(event: FocusEvent) {
      const relatedTarget = event.relatedTarget as HTMLElement | null;
      const currentTarget = event.currentTarget;
      const target = getTarget(event) as HTMLElement | null;
      const ownsTarget = target != null && target === focusedElement;
      focusedElement = null;
      stopWatchingShadow?.();

      // When focus is lost to the body (e.g. on a backdrop press), record the element that
      // had focus so a confirmation dialog opened while the body is focused can return focus
      // to it. Scoped to `modal` to avoid non-modal popups polluting the shared stack.
      if (modal && relatedTarget == null && target != null && contains(floating, target)) {
        addPreviouslyFocusedElement(target);
      }

      queueMicrotask(() => {
        const nodeId = store.select('popupNodeId');
        const triggers = store.context.triggerElements;
        const insideElements = getResolvedInsideElements();
        const isRelatedFocusGuard =
          relatedTarget?.hasAttribute(createAttribute('focus-guard')) &&
          [
            beforeGuardRef.current,
            afterGuardRef.current,
            portalContext?.beforeInsideRef.current,
            portalContext?.afterInsideRef.current,
            portalContext?.beforeOutsideRef.current,
            portalContext?.afterOutsideRef.current,
            resolveRef(previousFocusableElement),
            resolveRef(nextFocusableElement),
          ].includes(relatedTarget);

        const movedToUnrelatedNode = !(
          contains(domReference, relatedTarget) ||
          contains(floating, relatedTarget) ||
          contains(relatedTarget, floating) ||
          contains(portalContext?.portalNode, relatedTarget) ||
          insideElements.some((element) => contains(element, relatedTarget)) ||
          triggers.hasMatchingElement((trigger) => contains(trigger, relatedTarget)) ||
          isRelatedFocusGuard ||
          tree?.descendantContains(
            nodeId,
            relatedTarget,
            /* includeClosed */ false,
            /* includeTriggers */ true,
          ) ||
          tree
            ?.ancestors(nodeId)
            .some(
              (node) =>
                [
                  node.context?.elements.floating,
                  getFloatingFocusElement(node.context?.elements.floating),
                ].includes(relatedTarget) || node.context?.elements.domReference === relatedTarget,
            )
        );

        if (currentTarget === domReference && floatingFocusElement) {
          handleTabIndex(floatingFocusElement);
        }

        if (ownsTarget && !isElementVisible(target) && restoreLostFocus()) {
          return;
        }

        // https://github.com/floating-ui/floating-ui/issues/3060
        if (insideFocusOutEvents.has(event) || storeContext.insideReactTree) {
          storeContext.insideReactTree = false;
          return;
        }

        // Focus did not move inside the floating tree, and there are no tabbable
        // portal guards to handle closing.
        if (
          closeOnFocusOut &&
          (isUntrappedTypeableCombobox || !modal) &&
          relatedTarget &&
          movedToUnrelatedNode &&
          !isPointerDownRef.current &&
          // Fix React 18 Strict Mode returnFocus due to double rendering.
          // For an "untrapped" typeable combobox (input role=combobox with
          // initialFocus=false), re-opening the popup and tabbing out should still close it even
          // when the previously focused element (e.g. the next tabbable outside the popup) is
          // focused again. Otherwise, the popup remains open on the second Tab sequence:
          // click input -> Tab (closes) -> click input -> Tab.
          // Allow closing when `isUntrappedTypeableCombobox` regardless of the previously focused element.
          (isUntrappedTypeableCombobox || relatedTarget !== getPreviouslyFocusedElement())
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

    function markInsideReactTree(event: FocusEvent) {
      if (pointerDownOutsideRef.current) {
        return;
      }
      insideFocusOutEvents.add(event);
      storeContext.insideReactTree = true;
      blurTimeout.start(0, () => {
        storeContext.insideReactTree = false;
      });
    }

    const anchorElement = isHTMLElement(domReference) ? domReference : null;
    if (!floating && !anchorElement) {
      return undefined;
    }

    // Firefox and Safari don't fire `focusout` when the focused element is removed.
    let stopObservingRemoval: (() => void) | undefined;
    if (floating && restoreFocus) {
      const handleRemoval = () => {
        if (focusedElement && !focusedElement.isConnected) {
          focusedElement = null;
          restoreLostFocus();
        }
      };
      const popup = floating;
      recoveringPopups.add(popup);
      const removalObserver = new MutationObserver(handleRemoval);
      const options = { childList: true, subtree: true };
      removalObserver.observe(popup, options);

      function trackFocus(target: Element | null) {
        stopWatchingShadow?.();
        // Nested portals without recovery (such as Toast and Combobox) rely on their parent.
        let owner = target;
        while (owner && !recoveringPopups.has(owner)) {
          owner = getParentElement(owner);
        }
        focusedElement = owner === popup ? target : null;

        // Mutations and focus changes between controls in a shadow root don't cross its host.
        const root = focusedElement?.getRootNode();
        if (isShadowRoot(root) && root !== popup.getRootNode()) {
          removalObserver.observe(root, options);
          const unsubscribe = addEventListener(root, 'focusin', handleFocusIn);
          stopWatchingShadow = () => {
            unsubscribe();
            removalObserver.disconnect();
            removalObserver.observe(popup, options);
            stopWatchingShadow = undefined;
          };
        }
      }

      function handleFocusIn(event: Event) {
        const target = getTarget(event) as FocusableElement | null;
        trackFocus(target);
        if (restoreFocus === true && focusedElement && isTabbable(target)) {
          lastFocusedTabbableRef.current = target;
        }
      }

      // `autoFocus` and the initial focus can land before this effect runs.
      trackFocus(activeElement(doc));
      const unsubscribeFocus = addEventListener(popup, 'focusin', handleFocusIn);
      stopObservingRemoval = () => {
        // A dependency can change in the commit that removes the element, before the observer runs.
        handleRemoval();
        recoveringPopups.delete(popup);
        unsubscribeFocus();
        stopWatchingShadow?.();
        removalObserver.disconnect();
      };
    }

    return mergeCleanups(
      stopObservingRemoval,
      anchorElement && addEventListener(anchorElement, 'focusout', handleFocusOutside),
      anchorElement && addEventListener(anchorElement, 'pointerdown', handlePointerDown),
      floating && addEventListener(floating, 'focusout', handleFocusOutside),
      floating &&
        portalContext &&
        addEventListener(floating, 'focusout', markInsideReactTree, true),
    );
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
    restoreFocus,
    getTabbableContent,
    isUntrappedTypeableCombobox,
    storeContext,
    blurTimeout,
    pointerDownTimeout,
    restoreFocusFrame,
    nextFocusableElement,
    previousFocusableElement,
    getResolvedInsideElements,
  ]);

  // Hide everything outside the floating tree from assistive tech while open.
  React.useEffect(() => {
    if (disabled || !floating || !open) {
      return undefined;
    }

    // Don't hide portals nested within the parent portal.
    const portalNodes = Array.from(
      portalContext?.portalNode?.querySelectorAll(`[${createAttribute('portal')}]`) || [],
    );

    const rootAncestorComboboxDomReference = tree
      ?.ancestors(store.select('popupNodeId'))
      .find((node) => isTypeableCombobox(node.context?.elements.domReference || null))?.context
      ?.elements.domReference;

    const controlInsideElements = [
      floating,
      ...portalNodes,
      beforeGuardRef.current,
      afterGuardRef.current,
      portalContext?.beforeOutsideRef.current,
      portalContext?.afterOutsideRef.current,
      ...getResolvedInsideElements(),
    ];
    const insideElements = [
      ...controlInsideElements,
      rootAncestorComboboxDomReference,
      resolveRef(previousFocusableElement),
      resolveRef(nextFocusableElement),
      isUntrappedTypeableCombobox ? domReference : null,
      // Keep the input's `<label>`s exposed so it keeps its accessible name.
      ...(isUntrappedTypeableCombobox ? getLabels(domReference) : []),
    ].filter((x): x is Element => x != null);

    const ariaHiddenCleanup = markOthers(insideElements, {
      ariaHidden: modal || isUntrappedTypeableCombobox,
      mark: false,
    });

    const markerInsideElements = [floating, ...portalNodes].filter((x): x is Element => x != null);
    const markerCleanup = markOthers(markerInsideElements);

    return () => {
      markerCleanup();
      ariaHiddenCleanup();
    };
  }, [
    open,
    disabled,
    domReference,
    floating,
    modal,
    portalContext,
    isUntrappedTypeableCombobox,
    tree,
    store,
    nextFocusableElement,
    previousFocusableElement,
    getResolvedInsideElements,
  ]);

  // Focus the initial element when the floating element opens.
  useIsoLayoutEffect(() => {
    if (!open || disabled || !isHTMLElement(floatingFocusElement)) {
      return;
    }

    closeTypeRef.current = '';
    lastInteractionTypeRef.current = '';

    const doc = ownerDocument(floatingFocusElement);
    const previouslyFocusedElement = activeElement(doc);

    // Wait for any layout effect state setters to execute to set `tabIndex`.
    queueMicrotask(() => {
      const initialFocusValueOrFn = initialFocusRef.current;
      const resolvedInitialFocus =
        typeof initialFocusValueOrFn === 'function'
          ? initialFocusValueOrFn(openInteractionTypeRef.current || '')
          : initialFocusValueOrFn;

      // `null` should fallback to default behavior in case of an empty ref.
      if (resolvedInitialFocus === undefined || resolvedInitialFocus === false) {
        return;
      }

      const focusAlreadyInsideFloatingEl = contains(floatingFocusElement, previouslyFocusedElement);

      if (focusAlreadyInsideFloatingEl) {
        return;
      }

      let focusableElements: Array<FocusableElement> | null = null;
      const getDefaultFocusElement = () => {
        if (focusableElements == null) {
          focusableElements = getTabbableContent(floatingFocusElement);
        }

        return focusableElements[0] || floatingFocusElement;
      };

      let elToFocus: FocusableElement | null | undefined;
      if (resolvedInitialFocus === true || resolvedInitialFocus === null) {
        elToFocus = getDefaultFocusElement();
      } else {
        elToFocus = resolveRef(resolvedInitialFocus);
      }
      elToFocus = elToFocus || getDefaultFocusElement();

      const hadFocusInside = contains(floatingFocusElement, activeElement(doc));

      // Screen readers re-sync focus to their cursor right after a synthesized press. A focus
      // that lands a frame later reads as a stray move and gets pulled back to the reference.
      const openEvent = storeContext.openEvent;
      const openedByVirtualPress =
        openEvent?.type === 'mousedown' && isVirtualClick(openEvent as MouseEvent);

      // enqueueFocus returns a rAF-cancel function; we intentionally don't cancel this focus.
      void enqueueFocus(elToFocus, {
        sync: openedByVirtualPress,
        preventScroll: elToFocus === floatingFocusElement,
        shouldFocus() {
          // If the floating element has closed before this runs — e.g. tabbing out of a
          // kept-mounted popup — don't pull focus back onto the initial element after it has
          // legitimately moved elsewhere.
          if (!openRef.current) {
            return false;
          }

          if (hadFocusInside) {
            return true;
          }

          const currentActiveElement = activeElement(doc);
          const focusMovedInside =
            currentActiveElement !== elToFocus &&
            contains(floatingFocusElement, currentActiveElement);

          return !focusMovedInside;
        },
      });
    });
  }, [
    disabled,
    open,
    floatingFocusElement,
    getTabbableContent,
    initialFocusRef,
    openInteractionTypeRef,
    openRef,
    storeContext,
  ]);

  // A return-focus queued by the effect cleanup. If the effect re-arms in the same commit, a
  // dependency changed while the popup stayed open, so the cleanup was not a close.
  const pendingReturnFocusRef = React.useRef<{ cancelled: boolean } | null>(null);

  // Track return focus targets and restore focus on unmount/close.
  useIsoLayoutEffect(() => {
    if (disabled || !floatingFocusElement) {
      pendingReturnFocusRef.current = null;
      return undefined;
    }

    if (pendingReturnFocusRef.current) {
      pendingReturnFocusRef.current.cancelled = true;
      pendingReturnFocusRef.current = null;
    }

    const doc = ownerDocument(floatingFocusElement);
    const elementFocusedBeforeOpen = activeElement(doc);
    // Only an explicit `null` interaction type represents a programmatic open.
    // `undefined` is normalized to `''` by the prop default, so it never reaches
    // here as nullish and is intentionally not treated as programmatic.
    const preferPreviousFocus = openInteractionTypeRef.current == null;

    // Safari and Firefox on macOS don't focus a pressed button, so record the reference instead.
    addPreviouslyFocusedElement(
      elementFocusedBeforeOpen === doc.body && !preferPreviousFocus
        ? domReference
        : elementFocusedBeforeOpen,
    );

    function onOpenChangeLocal(details: FloatingUIOpenChangeDetails) {
      if (!details.open) {
        closeTypeRef.current = getEventType(details.nativeEvent, lastInteractionTypeRef.current);
      }

      // Focus guards transfer focus themselves; other close handlers may still need return focus.
      if (
        (details.reason === REASONS.focusOut &&
          details.triggerElement?.hasAttribute(createAttribute('focus-guard'))) ||
        (details.reason === REASONS.triggerHover && details.nativeEvent.type === 'mouseleave')
      ) {
        preventReturnFocusRef.current = true;
      }

      if (details.reason !== REASONS.outsidePress) {
        return;
      }

      let canReturnFocus =
        store.select('popupParentNodeId') != null ||
        isVirtualClick(details.nativeEvent as MouseEvent) ||
        isVirtualPointerEvent(details.nativeEvent as PointerEvent);

      if (!canReturnFocus) {
        // On outside press, only return focus to the reference when the browser supports the
        // `focus({ preventScroll })` option; without it, restoring focus scrolls the page.
        // Chrome on Android and Samsung Internet still don't support `preventScroll`
        // (https://issues.chromium.org/issues/41453122), so the runtime check keeps return
        // focus disabled there to avoid the scroll jump.
        ownerDocument(floatingFocusElement)
          .createElement('div')
          .focus({
            get preventScroll() {
              canReturnFocus = true;
              return false;
            },
          });
      }

      preventReturnFocusRef.current = !canReturnFocus;
    }

    events.on('openChange', onOpenChangeLocal);

    function getDefaultReturnElement() {
      const referenceReturnElement = domReference?.isConnected ? domReference : null;
      const previousReturnElement =
        elementFocusedBeforeOpen?.isConnected && getNodeName(elementFocusedBeforeOpen) !== 'body'
          ? elementFocusedBeforeOpen
          : null;

      return (
        (preferPreviousFocus
          ? previousReturnElement || referenceReturnElement
          : referenceReturnElement || previousReturnElement) ||
        getPreviouslyFocusedElement() ||
        null
      );
    }

    return () => {
      events.off('openChange', onOpenChangeLocal);

      const activeEl = activeElement(doc);
      const insideElements = getResolvedInsideElements();
      const isFocusInsideFloatingTree =
        contains(floating, activeEl) ||
        insideElements.some((element) => contains(element, activeEl)) ||
        tree?.descendantContains(store.select('popupNodeId'), activeEl, /* includeClosed */ true);

      // eslint-disable-next-line react-hooks/exhaustive-deps
      const returnFocusValueOrFn = returnFocusRef.current;
      const closeType = closeTypeRef.current;
      // Resolved here: a consumer's callback or ref can depend on what unmounts with the popup.
      const consumerTarget =
        typeof returnFocusValueOrFn === 'function'
          ? returnFocusValueOrFn(closeType)
          : returnFocusValueOrFn;
      const resolvedTarget =
        typeof consumerTarget === 'object' ? resolveRef(consumerTarget) : consumerTarget;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const resolveDefault = getDefaultReturnFocusRef.current;
      const defaultReturnElement = getDefaultReturnElement();
      const defaultReturnPortal = closest(defaultReturnElement, `[${createAttribute('portal')}]`);
      const floatingPortal = closest(floating, `[${createAttribute('portal')}]`);
      const isFocusInsidePortal = contains(floatingPortal, activeEl);

      const job = { cancelled: false };
      pendingReturnFocusRef.current = job;

      queueMicrotask(() => {
        if (pendingReturnFocusRef.current === job) {
          pendingReturnFocusRef.current = null;
        }
        // A new target (such as an autoFocus input) can mount after cleanup in the same commit.
        if (
          job.cancelled ||
          (resolveDefault && ![activeEl, doc.body].includes(activeElement(doc)))
        ) {
          preventReturnFocusRef.current = false;
          return;
        }
        const returnFocusValue = resolveDefault ? resolveDefault() : resolvedTarget;
        // `true`, and `null` in case of an empty ref, fall back to the default element. That is
        // resolved again if it was removed with a popup's portal: a closing popup's elements are
        // still connected while its effects clean up, and must not be candidates.
        const returnElement =
          returnFocusValue === undefined || returnFocusValue === false
            ? null
            : (typeof returnFocusValue === 'object' && returnFocusValue) ||
              (defaultReturnPortal?.isConnected === false
                ? getDefaultReturnElement()
                : defaultReturnElement);
        // `returnElement` if it is tabbable, otherwise its first tabbable child,
        // otherwise `returnElement` itself (which may not be tabbable at all).
        let tabbableReturnElement = getFirstTabbableElement(returnElement);
        // A hidden element, such as an item in a closed Select or `keepMounted` Menu, can't take
        // focus. Use the newest visible element focused before it instead, unless the closing
        // commit already moved focus (e.g. `autoFocus`).
        if (tabbableReturnElement?.isConnected && closest(tabbableReturnElement, '[hidden]')) {
          tabbableReturnElement = [activeEl, doc.body].includes(activeElement(doc))
            ? getPreviouslyFocusedElement(true) || null
            : null;
        }
        const hasExplicitReturnFocus = typeof returnFocusValueOrFn !== 'boolean';

        if (
          returnFocusValueOrFn &&
          !preventReturnFocusRef.current &&
          isHTMLElement(tabbableReturnElement) &&
          // If the focus moved somewhere else after mount, avoid returning focus
          // since it likely entered a different element which should be
          // respected: https://github.com/floating-ui/floating-ui/issues/2607
          (hasExplicitReturnFocus ||
            tabbableReturnElement === activeEl ||
            activeEl === doc.body ||
            // The focused element was removed with the popup's portal.
            (isFocusInsidePortal && !floatingPortal?.isConnected) ||
            isFocusInsideFloatingTree)
        ) {
          const focusOptions: FocusOptions = { preventScroll: true };
          if (closeType === 'keyboard') {
            focusOptions.focusVisible = true;
          }
          tabbableReturnElement.focus(focusOptions);
        }

        // A cancelled return must also clear suppression before the next close.
        preventReturnFocusRef.current = false;
      });
    };
  }, [
    disabled,
    floating,
    floatingFocusElement,
    returnFocusRef,
    getDefaultReturnFocusRef,
    openInteractionTypeRef,
    events,
    tree,
    domReference,
    getResolvedInsideElements,
    store,
  ]);

  // Safari may randomly scroll to the bottom of the page if an input inside a popup has focus
  // when the popup unmounts from the DOM.
  // By blurring it before the popup unmounts, we can prevent this behavior.
  useIsoLayoutEffect(() => {
    if (!platform.engine.webkit || open || !floating) {
      return;
    }

    const activeEl = activeElement(ownerDocument(floating));
    if (!isHTMLElement(activeEl) || !isTypeableElement(activeEl)) {
      return;
    }

    if (contains(floating, activeEl)) {
      activeEl.blur();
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
      onOpenChange: store.setOpen,
      domReference,
    });

    return () => {
      portalContext.setFocusManagerState(null);
    };
  }, [disabled, portalContext, modal, open, store, closeOnFocusOut, domReference]);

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
    !disabled && (modal ? !isUntrappedTypeableCombobox : portalContext != null);

  return (
    <React.Fragment>
      {shouldRenderGuards && (
        <FocusGuard
          data-type="inside"
          ref={mergedBeforeGuardRef}
          onFocus={(event) => {
            if (modal) {
              const els = getTabbableContent();
              els[els.length - 1]?.focus();
            } else if (portalContext?.portalNode) {
              preventReturnFocusRef.current = false;
              if (isOutsideEvent(event, portalContext.portalNode)) {
                const nextTabbable = getNextTabbable(domReference);
                nextTabbable?.focus();
              } else {
                (
                  resolveRef(previousFocusableElement) ?? portalContext.beforeOutsideRef.current
                )?.focus();
              }
            }
          }}
        />
      )}
      {children}
      {shouldRenderGuards && (
        <FocusGuard
          data-type="inside"
          ref={mergedAfterGuardRef}
          onFocus={(event) => {
            if (modal) {
              getTabbableContent()[0]?.focus();
            } else if (portalContext?.portalNode) {
              if (closeOnFocusOut) {
                preventReturnFocusRef.current = true;
              }

              if (isOutsideEvent(event, portalContext.portalNode)) {
                const prevTabbable = getPreviousTabbable(domReference);
                prevTabbable?.focus();
              } else {
                // A closed popup that stays mounted for its exit animation no longer renders the
                // guards after the reference, so continue the tab order from the reference itself.
                (
                  resolveRef(nextFocusableElement) ??
                  portalContext.afterOutsideRef.current ??
                  getTabbableNearElement(domReference, 1, floating)
                )?.focus();
              }
            }
          }}
        />
      )}
    </React.Fragment>
  );
}
