'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { ownerDocument } from '@base-ui/utils/owner';
import { EMPTY_OBJECT, NOOP } from '@base-ui/utils/empty';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { Timeout } from '@base-ui/utils/useTimeout';
import {
  getComputedStyle,
  getParentNode,
  isElement,
  isHTMLElement,
  isLastTraversableNode,
  isShadowRoot,
} from '@floating-ui/utils/dom';
import { platform } from '@base-ui/utils/platform';
import { contains, getTarget } from '@base-ui/utils/shadowDom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import { REASONS } from '../../../internals/reasons';
import { createAttribute } from '../createAttribute';
import { isEventTargetWithin, isRootElement } from '../element';
import { isReactEvent, isVirtualClick } from '../event';
import { getEventFrame, subscribeToFrames } from '../frames';

type PressType = 'intentional' | 'sloppy';

// Floating elements number themselves when they open, during render, which reaches parents before
// their children. An Escape that reaches the document (focus is on `body` after a backdrop press,
// for example) bypasses the floating elements' own `onKeyDown` handlers, and `stopPropagation()`
// can't stop the other document listeners. So each open floating element records its number for the
// event in the capture phase, and the newest one that doesn't let Escape bubble handles it, along
// with any newer ones that do.
let openCount = 0;
const escapeLayers = new WeakMap<Event, number>();
// The same numbering decides who owns a press: a press inside a floating element opened after this
// one (a modal Dialog that isn't nested in its React tree, for example) belongs to that layer, so it
// isn't an outside press here.
const pressLayers = new WeakMap<Event, number>();

const CAPTURED_EVENTS = [
  'pointerdown',
  'mousedown',
  'click',
  'pointerup',
  'mouseup',
  'pointercancel',
  'touchstart',
  'touchmove',
  'touchend',
] as const;

type PressEvent = PointerEvent & TouchEvent;

export interface UseDismissProps {
  /**
   * Whether the Hook is enabled, including all internal Effects and event
   * handlers.
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * Whether to dismiss the floating element upon pressing the `esc` key.
   * @default true
   */
  escapeKey?: boolean | undefined;
  /**
   * Decides whether a press outside of the floating element dismisses it. Every outside press
   * does by default.
   * If you have another element, like a toast, that is rendered outside the
   * floating element's React tree and don't want the floating element to close
   * when pressing it, you can guard the check like so:
   * ```jsx
   * useDismiss(context, {
   *   outsidePress: (event) => !event.target.closest('.toast'),
   * });
   * ```
   */
  outsidePress?: ((event: MouseEvent | TouchEvent) => boolean) | undefined;
  /**
   * The type of event to use to determine an outside "press".
   * - `intentional` dismisses on an outside `click` whose press began while the floating element was open, ignoring the trailing click of a press that started before it opened. Touch requires minimal `touchmove`s, and press-less clicks (keyboard, assistive technology) are always accepted.
   * - `sloppy` fires on `pointerdown` for mouse, while for touch it fires on `touchend` (within 1 second) or while scrolling away after `touchstart`.
   */
  outsidePressEvent?:
    | PressType
    | {
        mouse: PressType;
        touch: PressType;
      }
    | (() =>
        | PressType
        | {
            mouse: PressType;
            touch: PressType;
          })
    | undefined;
  /**
   * Whether an Escape press keeps propagating to the floating elements opened earlier. It applies to
   * the ones above this one in the React tree, and to an Escape that reaches the document, even when
   * they share no `PopupTree`.
   * @default false
   */
  escapeKeyBubbles?: boolean | undefined;
}

function isScrollbarPress(event: MouseEvent, target: HTMLElement) {
  const isViewport = isLastTraversableNode(target);
  const { direction, overflowX, overflowY } = getComputedStyle(target);
  const { clientWidth, clientHeight } = target;
  const scrollRe = /auto|scroll/;

  // In some browsers it is possible to change the <body> (or window) scrollbar to the left side,
  // but is very rare and is difficult to check for. Plus, for modal dialogs with backdrops, it is
  // more important that the backdrop is checked but not so much the window.
  return (
    ((isViewport || scrollRe.test(overflowY)) &&
      clientHeight > 0 &&
      target.scrollHeight > clientHeight &&
      (direction === 'rtl'
        ? event.offsetX <= target.offsetWidth - clientWidth
        : event.offsetX > clientWidth)) ||
    ((isViewport || scrollRe.test(overflowX)) &&
      clientWidth > 0 &&
      target.scrollWidth > clientWidth &&
      event.offsetY > clientHeight)
  );
}

function isPressWithin(event: Event, element: Element | null | undefined) {
  return (
    isEventTargetWithin(event, element) ||
    // A press inside an iframe counts as a press on the iframe.
    (element != null && contains(element, getEventFrame(event, ownerDocument(element))))
  );
}

function createDismiss(
  store: PopupInteractionStore,
  getLatest: () => { open: boolean; props: UseDismissProps },
) {
  const { context } = store;
  // The number of the current opening, which orders Escape and outside-press ownership.
  let layer = 0;
  let pressStartedInside = false;
  let pressStartPrevented = false;
  // Ignore only the very next outside click after dragging from inside to outside.
  let suppressNextOutsideClick = false;
  // A click whose press began before the floating element opened is the tail of that
  // gesture (e.g. the drag-release that opened it), not a new outside press.
  let sawPressWhileOpen = false;
  let isTouch = false;
  let touchState:
    | { startX: number; startY: number; dismissOnTouchEnd: boolean; dismissOnMouseDown: boolean }
    | undefined;

  const cancelDismissOnEndTimeout = new Timeout();
  const clearInsideReactTreeTimeout = new Timeout();
  const compositionTimeout = new Timeout();
  const suppressionTimeout = new Timeout();

  function isActive() {
    const { open, props } = getLatest();
    return open && props.enabled !== false;
  }

  function clearInsideReactTree() {
    clearInsideReactTreeTimeout.clear();
    context.insideReactTree = false;
  }

  function isWithinOwnElements(event: Event) {
    return (
      isPressWithin(event, store.select('positionerElement')) ||
      isPressWithin(event, store.select('anchorElement'))
    );
  }

  function isWithinFloatingTree(event: Event) {
    return (
      isWithinOwnElements(event) ||
      store
        .select('popupTree')
        ?.descendants(store.select('popupNodeId'))
        .some((node) => isPressWithin(event, node.context?.elements.floating))
    );
  }

  function isIntentional() {
    const { outsidePressEvent = 'sloppy' } = getLatest().props;
    const value = typeof outsidePressEvent === 'function' ? outsidePressEvent() : outsidePressEvent;
    return (
      (typeof value === 'string' ? value : value[isTouch ? 'touch' : 'mouse']) === 'intentional'
    );
  }

  function closeOnEscapeKeyDown(event: React.KeyboardEvent<Element> | KeyboardEvent) {
    if (!isActive() || event.key !== 'Escape') {
      return;
    }

    const { escapeKey = true, escapeKeyBubbles } = getLatest().props;
    const native = isReactEvent(event) ? event.nativeEvent : event;

    if (
      !escapeKey ||
      // Wait until IME is settled. Pressing `Escape` while composing should close the compose menu,
      // but not the floating element. The timeout covers Safari, which fires `compositionend` before
      // `keydown`; the native event identifies an active composition. Key code 229 indicates that an
      // IME is processing the key event.
      compositionTimeout.isStarted() ||
      native.isComposing ||
      native.keyCode === 229 ||
      (!escapeKeyBubbles &&
        store.select('popupTree')?.hasBlockingChild(store.select('popupNodeId'), true))
    ) {
      return;
    }

    const eventDetails = createChangeEventDetails(REASONS.escapeKey, native);

    store.setOpen(false, eventDetails);

    if (!eventDetails.isCanceled) {
      event.preventDefault();
    }

    if (!escapeKeyBubbles && !eventDetails.isPropagationAllowed) {
      event.stopPropagation();
    }
  }

  function closeOnPressOutside(event: PressEvent) {
    const isClick = event.type === 'click';

    if (isIntentional() !== isClick) {
      // A new press began outside the floating element and its trigger. Clear any
      // leftover drag-out suppression so this press's eventual click can dismiss.
      if (!isClick && !isWithinOwnElements(event)) {
        suppressionTimeout.clear();
        suppressNextOutsideClick = false;
      }
      clearInsideReactTree();
      return;
    }

    if (context.insideReactTree) {
      clearInsideReactTree();
      return;
    }

    if ((pressLayers.get(event) ?? 0) > layer) {
      return;
    }

    const eventTarget = getTarget(event) as Element | null;
    const target =
      getEventFrame(event, ownerDocument(store.select('positionerElement'))) ?? eventTarget;

    // If another trigger is clicked, don't close the floating element.
    if (context.triggerElements.hasMatchingElement((trigger) => contains(trigger, target))) {
      return;
    }

    if (isElement(target)) {
      const positionerElement = store.select('positionerElement');
      const root = target.getRootNode();
      const markers = Array.from(
        (isShadowRoot(root) ? root : ownerDocument(positionerElement)).querySelectorAll(
          `[${createAttribute('inert')}]`,
        ),
      );

      let rootAncestor: Element = target;
      while (!isLastTraversableNode(rootAncestor)) {
        const parent = getParentNode(rootAncestor);
        if (isLastTraversableNode(parent) || !isElement(parent)) {
          break;
        }
        rootAncestor = parent;
      }

      if (
        // Check if the click occurred on a third-party element injected after the
        // floating element rendered.
        (markers.length &&
          !isRootElement(target) &&
          // Clicked on a direct ancestor (e.g. FloatingOverlay).
          !contains(target, positionerElement) &&
          // If the target root element contains none of the markers, then the
          // element was injected after the floating element rendered.
          !markers.some((marker) => contains(rootAncestor, marker))) ||
        // Scrollbars don't receive touch events on most platforms.
        (isHTMLElement(eventTarget) &&
          !('touches' in event) &&
          isScrollbarPress(event, eventTarget))
      ) {
        return;
      }
    }

    if (isWithinFloatingTree(event)) {
      return;
    }

    if (isClick) {
      // Press-less clicks (keyboard, assistive technology, `element.click()`) report no
      // click count; `isVirtualClick` also catches the ones that do.
      if (event.detail !== 0 && !isVirtualClick(event) && !sawPressWhileOpen) {
        return;
      }

      // A press that starts inside and ends outside gets one suppressed
      // outside click. Run this after inside-target checks so inside clicks
      // don't consume the one-shot suppression.
      if (suppressNextOutsideClick) {
        suppressionTimeout.clear();
        suppressNextOutsideClick = false;
        return;
      }
    }

    if (
      getLatest().props.outsidePress?.(event) === false ||
      store.select('popupTree')?.hasBlockingChild(store.select('popupNodeId'))
    ) {
      return;
    }

    store.setOpen(false, createChangeEventDetails(REASONS.outsidePress, event));
    clearInsideReactTree();
  }

  /** Runs once the event reaches its target, so every open popup has claimed it by then. */
  function handleTarget(event: PressEvent) {
    const { type } = event;

    if (type === 'mousedown' || type === 'click') {
      closeOnPressOutside(event);
      return;
    }

    if (isIntentional() || isWithinOwnElements(event)) {
      return;
    }

    if (type === 'pointerdown') {
      if (event.pointerType !== 'touch' && store.select('open')) {
        closeOnPressOutside(event);
      }
      return;
    }

    const touch = event.touches?.[0];

    if (type === 'touchstart') {
      if (touch && store.select('open')) {
        const nextTouchState = {
          startX: touch.clientX,
          startY: touch.clientY,
          dismissOnTouchEnd: false,
          dismissOnMouseDown: true,
        };
        touchState = nextTouchState;
        cancelDismissOnEndTimeout.start(1000, () => {
          if (touchState) {
            touchState.dismissOnTouchEnd = false;
            touchState.dismissOnMouseDown = false;
          }
        });
      }
      return;
    }

    if (!touchState) {
      return;
    }

    if (type === 'touchmove') {
      if (!touch) {
        return;
      }

      const distance = Math.hypot(
        touch.clientX - touchState.startX,
        touch.clientY - touchState.startY,
      );

      if (distance > 5) {
        touchState.dismissOnTouchEnd = true;
      }

      if (distance <= 10) {
        return;
      }
    }

    if (touchState.dismissOnTouchEnd) {
      closeOnPressOutside(event);
    }

    cancelDismissOnEndTimeout.clear();
    touchState = undefined;
  }

  function handlePressEnd(event: PressEvent) {
    const isCancel = event.type === 'pointercancel';

    // A cancelled gesture produces no click. Not cleared on `pointerup`: the click
    // fires after it and must still find the press.
    if (isCancel) {
      sawPressWhileOpen = false;
    }

    if (!pressStartedInside) {
      return;
    }

    const wasPrevented = pressStartPrevented;
    pressStartedInside = false;
    pressStartPrevented = false;

    if (!isIntentional() || (isCancel ? !wasPrevented : isWithinFloatingTree(event))) {
      return;
    }

    if (wasPrevented) {
      // If pointerdown was prevented, no click may be generated for that
      // interaction. However, Firefox may still emit an immediate click after
      // pointerup (e.g. NumberField scrub with pointer lock), so suppress it. The click can come in
      // a later task after pointer lock exit, so microtask clearing is too early here.
      suppressNextOutsideClick = true;
      suppressionTimeout.start(0, () => {
        suppressNextOutsideClick = false;
      });
      return;
    }

    // Avoid suppressing when outsidePress explicitly ignores this target.
    if (getLatest().props.outsidePress?.(event) !== false) {
      suppressionTimeout.clear();
      suppressNextOutsideClick = true;
      clearInsideReactTree();
    }
  }

  function handleCapture(nativeEvent: Event) {
    const event = nativeEvent as PressEvent;
    const { type } = event;

    if (type === 'pointerup' || type === 'mouseup' || type === 'pointercancel') {
      handlePressEnd(event);
      return;
    }

    if (isPressWithin(event, store.select('positionerElement'))) {
      pressLayers.set(event, Math.max(pressLayers.get(event) ?? 0, layer));
    }

    if (type === 'touchstart') {
      isTouch = true;
    } else if (!type.startsWith('touch')) {
      cancelDismissOnEndTimeout.clear();

      // Only `pointerdown` marks a press; `mousedown` is its compatibility event, and
      // counting it would misattribute a gesture that started before open.
      if (type === 'pointerdown') {
        // Only a primary press can produce a `click`.
        if (event.button === 0) {
          sawPressWhileOpen = true;
        }
        isTouch = event.pointerType === 'touch';
      }

      if (type === 'mousedown' && touchState && !touchState.dismissOnMouseDown) {
        return;
      }
    }

    const target = getTarget(event);

    if (target) {
      // If propagation stops before the target, this runs on the next event of the type to reach
      // it instead, which must not be handled as the stopped one.
      const unsubscribe = addEventListener(target, type, (currentEvent) => {
        unsubscribe();
        if (currentEvent === event) {
          handleTarget(event);
        }
      });
    }
  }

  function markInsideReactTree() {
    context.insideReactTree = true;
    clearInsideReactTreeTimeout.start(0, clearInsideReactTree);
  }

  function markPressStart(event: React.PointerEvent | React.MouseEvent) {
    markInsideReactTree();

    // Only treat presses that start within the floating DOM subtree as inside.
    // This avoids suppressing parent dismissal when interacting with nested portals.
    if (
      isActive() &&
      event.button === 0 &&
      !pressStartedInside &&
      contains(store.select('positionerElement'), getTarget(event.nativeEvent) as Element | null)
    ) {
      pressStartedInside = true;
      pressStartPrevented = false;
    }
  }

  function markPressStartPrevented(event: React.PointerEvent | React.MouseEvent) {
    if (
      isActive() &&
      pressStartedInside &&
      (event.defaultPrevented || event.nativeEvent.defaultPrevented)
    ) {
      pressStartPrevented = true;
    }
  }

  const reference: ElementProps['reference'] = { onKeyDown: closeOnEscapeKeyDown };
  const elementProps: ElementProps = {
    reference,
    trigger: reference,
    floating: {
      onKeyDown: closeOnEscapeKeyDown,
      // `onMouseDown` may be blocked if `event.preventDefault()` is called in
      // `onPointerDown`, such as with <NumberField.ScrubArea>.
      // See https://github.com/mui/base-ui/pull/3379
      onPointerDown: markPressStartPrevented,
      onMouseDown: markPressStartPrevented,
      onClickCapture: markInsideReactTree,
      onMouseDownCapture: markPressStart,
      onPointerDownCapture: markPressStart,
      onMouseUpCapture: markInsideReactTree,
      onTouchEndCapture: markInsideReactTree,
      onTouchMoveCapture: markInsideReactTree,
    },
  };

  function attach(
    positionerElement: HTMLElement | null,
    nextLayer: number,
    escapeKey: boolean,
    bubbles: boolean,
  ) {
    const doc = ownerDocument(positionerElement);
    layer = nextLayer;
    context.escapeKeyBubbles = bubbles;

    function subscribeToPresses(targetDoc: Document) {
      return mergeCleanups(
        ...CAPTURED_EVENTS.map((type) =>
          addEventListener(targetDoc, type, handleCapture, { capture: true, passive: true }),
        ),
      );
    }

    const unsubscribe = mergeCleanups(
      subscribeToPresses(doc),
      subscribeToFrames(doc, subscribeToPresses),
      addEventListener(
        doc,
        'keydown',
        (event) => {
          if (escapeKey && !bubbles) {
            escapeLayers.set(event, Math.max(escapeLayers.get(event) ?? 0, layer));
          }
        },
        true,
      ),
      addEventListener(doc, 'keydown', (event) => {
        if (layer >= (escapeLayers.get(event) ?? 0)) {
          closeOnEscapeKeyDown(event);
        }
      }),
      addEventListener(doc, 'compositionend', () => {
        // Safari fires `compositionend` before `keydown`, so we need to wait
        // until the next tick before dismissing. Open this bounded window on compositionend
        // even when the composition began while the popup was closed.
        // 0ms or 1ms don't work in Safari. 5ms appears to consistently work.
        // Only apply to WebKit for the test to remain 0ms.
        // https://bugs.webkit.org/show_bug.cgi?id=165004
        if (escapeKey) {
          compositionTimeout.start(platform.engine.webkit ? 5 : 0, NOOP);
        }
      }),
    );

    return () => {
      unsubscribe();
      suppressionTimeout.clear();
      pressStartedInside = false;
      pressStartPrevented = false;
      suppressNextOutsideClick = false;
    };
  }

  // Not part of the cleanup of `attach`, which can run mid-gesture when a dependency changes.
  function reset() {
    sawPressWhileOpen = false;
    compositionTimeout.clear();
    isTouch = false;
    touchState = undefined;
  }

  function mount() {
    // A same-batch close+reopen never renders `open === false`, so only `openchange` can
    // observe that session boundary. `reset` covers controlled flips.
    function handleOpenChange(details: FloatingUIOpenChangeDetails) {
      // Only the closing half ends the session: `setOpen(true)` on an already-open
      // element (hovering an inactive trigger) must not drop a press mid-gesture.
      if (!details.open) {
        sawPressWhileOpen = false;
      }
    }

    context.events.on('openChange', handleOpenChange);

    return () => {
      context.events.off('openChange', handleOpenChange);
      // In a closed shadow root, the `insideReactTree` marker is the only inside-press signal, so
      // it's only cleared before the popup opens and when it unmounts.
      clearInsideReactTree();
      cancelDismissOnEndTimeout.clear();
      compositionTimeout.clear();
    };
  }

  return [elementProps, mount, attach, reset, clearInsideReactTree] as const;
}

/**
 * Closes the floating element when a dismissal is requested — by default, when
 * the user presses the `escape` key or outside of the floating element.
 * @see https://floating-ui.com/docs/useDismiss
 */
export function useDismiss(
  store: PopupInteractionStore,
  props: UseDismissProps = EMPTY_OBJECT,
): ElementProps {
  const { enabled = true, escapeKey = true, escapeKeyBubbles = false } = props;

  const open = store.useState('open');
  const positionerElement = store.useState('positionerElement');
  const getLatest = useStableCallback(() => ({ open, props }));
  const [elementProps, mount, attach, reset, clearInsideReactTree] = React.useMemo(
    () => createDismiss(store, getLatest),
    [store, getLatest],
  );

  // This popup's open number (see `openCount`).
  const layer = React.useMemo(() => {
    if (!open) {
      return 0;
    }
    openCount += 1;
    return openCount;
  }, [open]);

  React.useEffect(mount, [mount]);

  React.useEffect(() => {
    if (open && enabled) {
      return attach(positionerElement, layer, escapeKey, escapeKeyBubbles);
    }
    if (!open) {
      reset();
    }
    return clearInsideReactTree;
  }, [
    attach,
    reset,
    clearInsideReactTree,
    open,
    enabled,
    positionerElement,
    layer,
    escapeKey,
    escapeKeyBubbles,
  ]);

  return enabled ? elementProps : EMPTY_OBJECT;
}
