'use client';
import * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { EMPTY_OBJECT, NOOP } from '@base-ui/utils/empty';
import { Timeout } from '@base-ui/utils/useTimeout';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { ownerDocument } from '@base-ui/utils/owner';
import { getComputedStyle, isHTMLElement, isLastTraversableNode } from '@floating-ui/utils/dom';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { platform } from '@base-ui/utils/platform';
import { getTarget } from '@base-ui/utils/shadowDom';
import type { ElementProps, PopupInteractionStore } from '../types';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import type { FloatingUIOpenChangeDetails } from '../../../internals/types';
import { REASONS } from '../../../internals/reasons';
import { isEventTargetWithin } from '../element';
import { isReactEvent, isVirtualClick } from '../event';

type PressType = 'intentional' | 'sloppy';

interface PopupLayer {
  /** The document whose events dismiss the popup. */
  doc: Document;
  /** Popups number themselves when they open, during render, which reaches parents first. */
  order: number;
  /**
   * Runs in the capture phase, before any layer decides about the press. `isInsideAbove` tells
   * whether the event is inside a layer above, and the return value adds this layer to that.
   */
  trackPress(event: PressEvent, isInsideAbove: boolean): boolean;
  /** Runs at the target of a press outside the popup and the layers above. */
  press(event: PressEvent): void;
  /** Returns whether the layer keeps the key from the ones below it. */
  escape(event: KeyboardEvent): boolean;
}

type PressEvent = PointerEvent & TouchEvent;

/**
 * Every open popup, from the first opened to the last. One set of document listeners asks them
 * from the top down, so a press inside a popup, or an Escape it handles, never reaches the popups
 * below it, whether or not they are related in the React tree.
 */
const layers: PopupLayer[] = [];
let openCount = 0;
/** The `openCount` when the current press began. */
let pressOpenCount = 0;
/** The layers that were open before anything handled the current key press. */
let escapeLayers: PopupLayer[] = [];

const LISTENER_OPTIONS = { capture: true, passive: true };
const CAPTURED_EVENTS = [
  'pointerdown',
  'mousedown',
  'pointerup',
  'pointercancel',
  'click',
  'touchstart',
  'touchmove',
  'touchend',
  'keydown',
] as const;

const compositionTimeout = new Timeout();
/** Runs from a `pointerdown` through its `mousedown`, whose default action moves focus. */
export const pressTimeout = new Timeout();
/** How the user last interacted with a document that has an open popup. */
export const lastInteraction = { type: '' as InteractionType };
/** The portals of the open popups that manage focus. */
export const focusManagedPopups = new Set<Element>();

/** Returns the layers of the document that the event is dispatched to, from the top down. */
function getLayers(event: Event) {
  return layers.filter((layer) => layer.doc === event.currentTarget).reverse();
}

function handlePress(event: Event) {
  if (event.type === 'keydown' || event.type === 'pointerdown') {
    lastInteraction.type = ((event as PointerEvent).pointerType as InteractionType) || 'keyboard';
    if (event.type === 'keydown') {
      // A React root that is the document closes a popup before the listener below runs.
      escapeLayers = getLayers(event);
      return;
    }
    pressTimeout.start(0, NOOP);
    pressOpenCount = openCount;
  }

  let isInside = false;
  const pressedLayers: PopupLayer[] = [];
  getLayers(event).forEach((layer) => {
    isInside = layer.trackPress(event as PressEvent, isInside);
    if (!isInside) {
      // Parents decide before their children close, which can commit synchronously.
      pressedLayers.unshift(layer);
    }
  });

  if (/touchstart|pointerup|pointercancel/.test(event.type)) {
    // Focus that moves from here on, such as to a dialog that the click opens, isn't the press's.
    pressTimeout.clear();
    return;
  }

  // Decide at the target: after React's capture handlers have marked presses from portaled
  // children, and before a bubble listener can stop the event.
  const unsubscribe = addEventListener(getTarget(event)!, event.type, (currentEvent) => {
    unsubscribe();
    // If propagation stopped before the target, this runs on the next event of the type.
    if (currentEvent === event) {
      pressedLayers.forEach((layer) => layer.press(event as PressEvent));
    }
  });
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    escapeLayers.some((layer) => layer.escape(event));
  }
}

function handleCompositionEnd() {
  // Safari fires `compositionend` before the `keydown` that ended the composition, so ignore
  // Escape until the next tick. 0ms or 1ms don't work in Safari; 5ms appears to consistently work.
  // https://bugs.webkit.org/show_bug.cgi?id=165004
  compositionTimeout.start(platform.engine.webkit ? 5 : 0, NOOP);
}

function toggleListeners(doc: Document, method: 'addEventListener' | 'removeEventListener') {
  // Adding a listener that is already registered does nothing.
  CAPTURED_EVENTS.forEach((type) => doc[method](type, handlePress, LISTENER_OPTIONS));
  doc[method]('keydown', handleKeyDown as EventListener);
  doc[method]('compositionend', handleCompositionEnd);
}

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
   * Whether an Escape press keeps propagating to the popups that opened earlier, both through the
   * React tree and at the document.
   * @default false
   */
  escapeKeyBubbles?: boolean | undefined;
}

function isScrollbarPress(event: MouseEvent, target: EventTarget) {
  if (!isHTMLElement(target)) {
    return false;
  }
  const { clientWidth, clientHeight } = target;
  const { direction, overflowX, overflowY } = getComputedStyle(target);
  // The viewport scrolls whatever the `overflow` of its element is.
  const canScroll = (overflow: string) =>
    isLastTraversableNode(target) || /auto|scroll/.test(overflow);
  return (
    (target.scrollHeight > clientHeight &&
      (direction === 'rtl'
        ? event.offsetX <= target.offsetWidth - clientWidth
        : event.offsetX > clientWidth) &&
      canScroll(overflowY)) ||
    (target.scrollWidth > clientWidth && event.offsetY > clientHeight && canScroll(overflowX))
  );
}

function createDismiss(
  store: PopupInteractionStore,
  propsRef: Readonly<React.RefObject<UseDismissProps>>,
) {
  let insideEvent: Event | undefined;
  // Weak, as the store can outlive the elements of the event.
  let escapeEvent: WeakRef<Event> | undefined;
  let pressedOutside = false;
  let touchedOutside = false;
  let isTouch = false;
  let hasSwiped = false;
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let rootElements: WeakSet<EventTarget>;
  let session: number | undefined;

  function closeOnEscape(event: React.KeyboardEvent<Element> | KeyboardEvent) {
    const { escapeKey = true, escapeKeyBubbles } = propsRef.current;
    const native = isReactEvent(event) ? event.nativeEvent : event;

    if (
      native.key !== 'Escape' ||
      !escapeKey ||
      !store.select('open') ||
      // Pressing `Escape` while composing closes the IME menu, not the popup. Key code 229
      // indicates that an IME is processing the key event.
      compositionTimeout.isStarted() ||
      native.isComposing ||
      native.keyCode === 229 ||
      // Both React and the document deliver the event when the popup is still open, or when it
      // unmounted without its `open` prop changing.
      escapeEvent?.deref() === native ||
      (!escapeKeyBubbles &&
        store.select('popupTree')?.hasBlockingChild(store.select('popupNodeId')))
    ) {
      return;
    }

    escapeEvent = new WeakRef(native);
    const eventDetails = createChangeEventDetails(REASONS.escapeKey, native);
    store.setOpen(false, eventDetails);

    if (!eventDetails.isCanceled) {
      event.preventDefault();
    }

    if (!escapeKeyBubbles && !eventDetails.isPropagationAllowed) {
      event.stopPropagation();
    }
  }

  function closeOnOutsidePress(event: PressEvent) {
    const { outsidePress, outsidePressEvent = 'sloppy' } = propsRef.current;
    const { type } = event;
    const pressEvent =
      typeof outsidePressEvent === 'function' ? outsidePressEvent() : outsidePressEvent;
    const pressType =
      typeof pressEvent === 'string' ? pressEvent : pressEvent[isTouch ? 'touch' : 'mouse'];

    // A click is the only press event in intentional mode, and is never one in sloppy mode.
    if ((type === 'click') !== (pressType === 'intentional')) {
      return;
    }

    if (type === 'click') {
      // The press began or ended inside, or began before the popup opened. Clicks without a press,
      // from a keyboard or assistive technology, are always accepted.
      if (event.detail && !isVirtualClick(event) && !pressedOutside) {
        return;
      }
    } else if (
      isTouch &&
      (type === 'pointerdown' || (type !== 'touchmove' && Date.now() - startTime >= 1000))
    ) {
      // A tap closes on its compatibility `mousedown`, unless it was held for a second.
      return;
    }

    if (event.touches) {
      let isSwipe = hasSwiped;
      if (type === 'touchmove') {
        const { clientX, clientY } = event.touches[0];
        const distance = Math.hypot(clientX - startX, clientY - startY);
        hasSwiped = hasSwiped || distance > 5;
        isSwipe = distance > 10;
      }
      if (!touchedOutside || !isSwipe) {
        return;
      }
      touchedOutside = false;
    }

    const path = event.composedPath();
    const target = path[0] as HTMLElement;
    // An ancestor's capture handler may have unmounted the popup, so don't read its element.
    const rootElement = path[path.indexOf(ownerDocument(target).body) - 1];

    if (
      path.includes(store.select('anchorElement')!) ||
      store.context.triggerElements.hasMatchingElement((trigger) => path.includes(trigger)) ||
      // An element added to the page since the popup opened, such as a third-party widget, but not
      // a modal popup, whose backdrop is inert. Popups that don't manage focus, such as a
      // navigation menu, can stay open while the page changes.
      (focusManagedPopups.size &&
        rootElement &&
        !rootElements.has(rootElement) &&
        !(rootElement as Element).querySelector('[data-base-ui-inert]')) ||
      isScrollbarPress(event, target) ||
      (outsidePress && !outsidePress(event))
    ) {
      return;
    }

    store.setOpen(false, createChangeEventDetails(REASONS.outsidePress, event));
  }

  function markInside(event: React.SyntheticEvent) {
    insideEvent = event.nativeEvent;
  }

  const reference: ElementProps['reference'] = { onKeyDown: closeOnEscape };
  const elementProps: ElementProps = {
    reference,
    trigger: reference,
    floating: {
      onKeyDown: closeOnEscape,
      // These also run for events from portaled children, which are outside in the DOM.
      onClickCapture: markInside,
      onMouseDownCapture: markInside,
      onPointerDownCapture: markInside,
      // A tap on the backdrop of a portaled child removes it, so the tap ends on what was below.
      onMouseUpCapture() {
        pressedOutside = false;
      },
      onTouchEndCapture: markInside,
      onTouchMoveCapture: markInside,
    },
  };

  function attach(positionerElement: HTMLElement | null, order: number) {
    const doc = ownerDocument(positionerElement);
    rootElements = new WeakSet(Array.from(doc.body.children));
    // The popup can move to another container during a press, which doesn't end the press.
    if (session !== order) {
      session = order;
      pressedOutside = false;
      touchedOutside = false;
      isTouch = false;
    }

    const layer: PopupLayer = {
      doc,
      order,
      trackPress(event, isInsideAbove) {
        const { type, touches } = event;
        const isInside =
          isInsideAbove ||
          // A popup that opened during the press, over its trigger, doesn't turn it into an inside
          // press for the ones below.
          ((type !== 'pointerup' || order <= pressOpenCount) &&
            isEventTargetWithin(event, positionerElement));
        if (type === 'pointerdown' || type === 'touchstart') {
          const isOutside = !isInside && !isEventTargetWithin(event, store.select('anchorElement'));
          isTouch = !!touches || event.pointerType === 'touch';
          startTime = Date.now();
          if (touches) {
            startX = touches[0]?.clientX;
            startY = touches[0]?.clientY;
            hasSwiped = false;
            touchedOutside = isOutside;
          } else {
            // Not set on `touchstart`, which follows the `pointerdown` that may have opened the
            // popup. Only a primary press can produce a `click`.
            pressedOutside = !event.button && isOutside;
          }
        } else if (type === 'pointercancel' || (type === 'pointerup' && isInside)) {
          pressedOutside = false;
        }
        return isInside;
      },
      press(event) {
        if (insideEvent !== event && store.select('open')) {
          closeOnOutsidePress(event);
        }
      },
      escape(event) {
        closeOnEscape(event);
        const { escapeKey = true, escapeKeyBubbles } = propsRef.current;
        return escapeKey && !escapeKeyBubbles;
      },
    };

    // A same-batch close+reopen doesn't re-render as closed, so end the press here.
    function handleOpenChange(details: FloatingUIOpenChangeDetails) {
      if (!details.open) {
        pressedOutside = false;
        touchedOutside = false;
      }
    }

    layers.push(layer);
    layers.sort((a, b) => a.order - b.order);
    toggleListeners(doc, 'addEventListener');
    store.context.events.on('openChange', handleOpenChange);

    return () => {
      store.context.events.off('openChange', handleOpenChange);
      insideEvent = undefined;
      layers.splice(layers.indexOf(layer), 1);
      if (!layers.some((other) => other.doc === doc)) {
        toggleListeners(doc, 'removeEventListener');
        compositionTimeout.clear();
        escapeLayers = [];
      }
    };
  }

  return [elementProps, attach] as const;
}

/**
 * Closes the popup when the user presses the Escape key or outside of the popup.
 */
export function useDismiss(
  store: PopupInteractionStore,
  props: UseDismissProps = EMPTY_OBJECT,
): ElementProps {
  const { enabled = true, escapeKeyBubbles = false } = props;

  const open = store.useState('open');
  const positionerElement = store.useState('positionerElement');
  const propsRef = useValueAsRef(props);
  const [elementProps, attach] = React.useMemo(
    () => createDismiss(store, propsRef),
    [store, propsRef],
  );

  const order = React.useMemo(() => {
    if (open) {
      openCount += 1;
    }
    return openCount;
  }, [open]);

  React.useEffect(() => {
    // An open popup whose portal has no container yet still closes on Escape.
    if (!open || !enabled) {
      return undefined;
    }
    store.context.escapeKeyBubbles = escapeKeyBubbles;
    return attach(positionerElement, order);
  }, [store, open, enabled, positionerElement, escapeKeyBubbles, attach, order]);

  return enabled ? elementProps : EMPTY_OBJECT;
}
