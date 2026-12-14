'use client';
import type * as React from 'react';
import * as ReactDOM from 'react-dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { Timeout } from '@base-ui/utils/useTimeout';
import { closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { isElement } from '@floating-ui/utils/dom';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { Delay, PopupInteractionStore, PopupInteractionContext } from '../types';
import type { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import { isInteractiveElement, isTargetInsideEnabledTrigger } from '../element';
import { isMouseLikePointerType } from '../event';
import type { HandleClose, HandleCloseContextBase, HandleCloseOptions } from './useHoverShared';
import { getDelay, getRestMs, isClickLikeOpenEvent, isHoverOpenEvent } from './useHoverShared';

type Latest<T> = { readonly current: T };

/**
 * Options of one trigger. Several triggers can share a popup, so each trigger passes its own
 * options with every call. Values behind `Latest` are read when they are needed, so a timer or
 * the safe polygon that runs later sees the trigger's latest props.
 */
export interface HoverIntentTriggerOptions {
  delay: Latest<Delay | (() => Delay)>;
  restMs: Latest<number | (() => number)>;
  handleClose: Latest<HandleClose | null>;
  enabled: Latest<boolean>;
  /**
   * Whether the last close was caused by hovering out of a trigger.
   */
  isHoverCloseActive: Latest<boolean>;
  triggerElementRef: Latest<Element | null>;
  mouseOnly: boolean;
  shouldOpen: () => boolean;
  getHandleCloseContext?: (() => HandleCloseContextBase | null) | undefined;
}

type PointerEventsScopeElement = HTMLElement | SVGSVGElement;

export interface OutsidePointerEventsElements {
  /**
   * The element whose pointer events are blocked.
   */
  scopeElement: PointerEventsScopeElement;
  triggerElement: HTMLElement | SVGSVGElement;
  positionerElement: HTMLElement;
}

// Only one popup at a time can block pointer events within a scope element.
const pointerEventsOwnerByScopeElement = new WeakMap<PointerEventsScopeElement, HoverIntent>();

/**
 * Decides when hovering opens and closes one popup: the open and close delays, rest detection,
 * the safe polygon between the trigger and the popup, and blocking pointer events outside them.
 *
 * Every popup with hover interactions has one, shared by all its triggers and its popup.
 * Get it with `getHoverIntent()`.
 */
class HoverIntent {
  /**
   * The pointer type of the latest trigger interaction.
   */
  pointerType: string | undefined = undefined;

  private interactedInside = false;

  private triggerPoint: { trigger: Element; x: number; y: number } | undefined;

  private safePolygonHandler: ((event: MouseEvent) => void) | undefined = undefined;

  private blockMouseMove = true;

  private blockedPointerEvents: OutsidePointerEventsElements | null = null;

  private restTimeoutPending = false;

  private readonly openChangeTimeout = new Timeout();

  private readonly restTimeout = new Timeout();

  /**
   * The safe polygon options of the active trigger.
   */
  handleCloseOptions: HandleCloseOptions | undefined = undefined;

  constructor(private readonly store: PopupInteractionStore) {
    // A close request while the popup is already closed isn't an open change, but it still
    // cancels a pending open. The emitter lives as long as this intent, so it needs no cleanup.
    store.context.events.on('droppedClose', () => this.cancel());
  }

  trackTrigger(event: MouseEvent, trigger: Element) {
    if (this.store.context.triggerElements.size < 2) {
      return;
    }
    this.triggerPoint = { trigger, x: event.clientX, y: event.clientY };
  }

  isHeadingToPopup(event: MouseEvent, trigger: Element) {
    const point = this.triggerPoint;
    if (
      !point ||
      point.trigger === trigger ||
      !this.store.select('open') ||
      point.trigger !== this.store.select('anchorElement')
    ) {
      return false;
    }

    const popup = this.store.select('positionerElement');
    if (!popup) {
      return false;
    }

    // Project the path from the active trigger onto the near edge of the popup.
    // The intersection must still be ahead of the pointer and within that edge.
    const { left, right, top, bottom } = popup.getBoundingClientRect();
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    if (dx !== 0 && (point.x < left || point.x > right)) {
      const distance = ((point.x < left ? left : right) - point.x) / dx;
      const y = point.y + distance * dy;
      if (distance >= 1 && y >= top && y <= bottom) {
        return true;
      }
    }
    if (dy !== 0 && (point.y < top || point.y > bottom)) {
      const distance = ((point.y < top ? top : bottom) - point.y) / dy;
      const x = point.x + distance * dx;
      return distance >= 1 && x >= left && x <= right;
    }
    return false;
  }

  private isClickLikeOpen() {
    return isClickLikeOpenEvent(this.store.context.openEvent?.type, this.interactedInside);
  }

  /**
   * Cancels a pending hover open: the open delay and rest detection.
   */
  cancelPendingOpen() {
    this.openChangeTimeout.clear();
    this.restTimeout.clear();
    this.restTimeoutPending = false;
  }

  /**
   * Stops what the triggers have in flight when the popup closes: the safe polygon, both timers
   * and rest detection. Mouse movement can't open the popup until a trigger is entered again.
   */
  cancel() {
    this.triggerPoint = undefined;
    this.stopSafePolygon();
    this.cancelPendingOpen();
    this.blockMouseMove = true;
  }

  /**
   * Forgets the interaction once the popup has closed.
   */
  reset() {
    this.pointerType = undefined;
    this.restTimeoutPending = false;
    this.interactedInside = false;
    this.restoreOutsidePointerEvents();
  }

  /**
   * Removes the safe polygon's `mousemove` listener.
   */
  stopSafePolygon = () => {
    if (!this.safePolygonHandler) {
      return;
    }

    const doc = ownerDocument(this.store.select('anchorElement'));
    doc.removeEventListener('mousemove', this.safePolygonHandler);
    this.safePolygonHandler = undefined;
  };

  /**
   * Blocks pointer events within `scopeElement`, except on the trigger and positioner elements,
   * so the pointer can travel to the popup without hovering anything else.
   * Takes over the scope element from another popup that blocks it.
   */
  blockOutsidePointerEvents(elements: OutsidePointerEventsElements) {
    const { scopeElement, triggerElement, positionerElement } = elements;

    const existingOwner = pointerEventsOwnerByScopeElement.get(scopeElement);
    if (existingOwner && existingOwner !== this) {
      existingOwner.restoreOutsidePointerEvents();
    }

    this.restoreOutsidePointerEvents();
    this.blockedPointerEvents = elements;
    pointerEventsOwnerByScopeElement.set(scopeElement, this);

    scopeElement.style.pointerEvents = 'none';
    triggerElement.style.pointerEvents = 'auto';
    positionerElement.style.pointerEvents = 'auto';
  }

  /**
   * Undoes `blockOutsidePointerEvents()`, unless another popup has taken over the scope element.
   */
  restoreOutsidePointerEvents = () => {
    const blocked = this.blockedPointerEvents;
    if (!blocked) {
      return;
    }

    const { scopeElement, triggerElement, positionerElement } = blocked;

    if (pointerEventsOwnerByScopeElement.get(scopeElement) === this) {
      scopeElement.style.removeProperty('pointer-events');
      triggerElement.style.removeProperty('pointer-events');
      positionerElement.style.removeProperty('pointer-events');
      pointerEventsOwnerByScopeElement.delete(scopeElement);
    }

    this.blockedPointerEvents = null;
  };

  onTriggerMouseEnter(event: MouseEvent, options: HoverIntentTriggerOptions) {
    const { store } = this;

    this.openChangeTimeout.clear();
    this.blockMouseMove = false;

    if (options.mouseOnly && !isMouseLikePointerType(this.pointerType)) {
      return;
    }

    // Only rest delay is set; there's no fallback delay.
    // This will be handled by `onTriggerMouseMove`.
    const restMsValue = getRestMs(options.restMs.current);
    const openDelay = getDelay(options.delay.current, 'open', this.pointerType);
    const eventTarget = getTarget(event);
    const currentTarget = (event.currentTarget as HTMLElement) ?? null;
    const currentDomReference = store.select('anchorElement');
    let triggerNode = currentTarget;

    // Wrapper/delegated mode: resolve the actual trigger from the event target.
    if (isElement(eventTarget) && !store.context.triggerElements.hasElement(eventTarget)) {
      for (const triggerElement of store.context.triggerElements.elements()) {
        if (contains(triggerElement, eventTarget)) {
          triggerNode = triggerElement as HTMLElement;
          break;
        }
      }
    }

    // Wrapper/delegated mode fallback: if the wrapper contains the active trigger,
    // treat this as re-entering that active trigger.
    if (
      isElement(currentTarget) &&
      isElement(currentDomReference) &&
      !store.context.triggerElements.hasElement(currentTarget) &&
      contains(currentTarget, currentDomReference)
    ) {
      triggerNode = currentDomReference as HTMLElement;
    }

    const isOverInactive =
      triggerNode == null
        ? false
        : this.isOverInactiveTrigger(currentDomReference, triggerNode, eventTarget);
    const isOpen = store.select('open');
    const isInClosingTransition = store.select('transitionStatus') === 'ending';
    const isHoverCloseTransition =
      !isOpen && isInClosingTransition && options.isHoverCloseActive.current;
    const isReenteringSameTriggerDuringCloseTransition =
      !isOverInactive &&
      isElement(triggerNode) &&
      isElement(currentDomReference) &&
      contains(currentDomReference, triggerNode) &&
      isHoverCloseTransition;
    const isRestOnlyDelay = restMsValue > 0 && !openDelay;
    const shouldOpenImmediately =
      (isOverInactive && (isOpen || isHoverCloseTransition)) ||
      isReenteringSameTriggerDuringCloseTransition;

    const shouldOpen = !isOpen || isOverInactive;
    const open = () => {
      if (options.shouldOpen()) {
        store.setOpen(true, createChangeEventDetails(REASONS.triggerHover, event, triggerNode));
      }
    };

    // Open immediately when moving between triggers while open, or during
    // a hover-driven close transition (including same-trigger re-entry).
    if (shouldOpenImmediately) {
      // Rest detection still pending from the previous trigger must not move the popup back
      // once this trigger takes over. A click-like open skips clearing it on mouse leave.
      this.cancelPendingOpen();
      open();
      return;
    }

    if (isRestOnlyDelay || !shouldOpen) {
      return;
    }

    if (openDelay) {
      this.openChangeTimeout.start(openDelay, open);
    } else {
      open();
    }
  }

  onTriggerMouseLeave(event: MouseEvent, options: HoverIntentTriggerOptions, deferred = false) {
    const { store } = this;

    if (this.isClickLikeOpen()) {
      this.restoreOutsidePointerEvents();
      return;
    }

    this.stopSafePolygon();

    const anchorElement = store.select('anchorElement');
    const doc = ownerDocument(anchorElement);
    this.restTimeout.clear();
    this.restTimeoutPending = false;

    const handleCloseContextBase =
      this.store.context.positioning ?? options.getHandleCloseContext?.();

    if (isTargetInsideEnabledTrigger(event.relatedTarget, store.context.triggerElements)) {
      return;
    }

    const handleClose = options.handleClose.current;

    if (handleClose && handleCloseContextBase) {
      if (!store.select('open')) {
        this.openChangeTimeout.clear();
      }

      const currentTrigger = deferred ? anchorElement : options.triggerElementRef.current;
      const tree = store.select('popupTree');

      this.safePolygonHandler = handleClose({
        ...handleCloseContextBase,
        tree,
        nodeId: store.select('popupNodeId'),
        x: event.clientX,
        y: event.clientY,
        onClose: () => {
          this.restoreOutsidePointerEvents();
          this.stopSafePolygon();
          if (
            options.enabled.current &&
            !this.isClickLikeOpen() &&
            currentTrigger === store.select('anchorElement')
          ) {
            this.closeWithDelay(event, options.delay.current);
          }
        },
      });

      doc.addEventListener('mousemove', this.safePolygonHandler);
      this.safePolygonHandler(event);

      return;
    }

    if (
      this.pointerType !== 'touch' ||
      !contains(store.select('positionerElement'), event.relatedTarget as Element | null)
    ) {
      this.closeWithDelay(event, options.delay.current);
    }
  }

  onTriggerMouseMove(
    event: React.MouseEvent,
    options: Pick<HoverIntentTriggerOptions, 'restMs' | 'mouseOnly' | 'shouldOpen'>,
  ) {
    const { store } = this;
    const { nativeEvent } = event;
    const trigger = event.currentTarget as HTMLElement;

    const currentDomReference = store.select('anchorElement');
    const currentOpen = store.select('open');
    const isOverInactive = this.isOverInactiveTrigger(currentDomReference, trigger, event.target);

    if (options.mouseOnly && !isMouseLikePointerType(this.pointerType)) {
      return;
    }

    if (currentOpen && isOverInactive && this.handleCloseOptions?.blockPointerEvents) {
      const positionerElement = store.select('positionerElement');

      if (positionerElement) {
        const scopeElement = this.handleCloseOptions?.getScope?.() ?? trigger.ownerDocument.body;

        this.blockOutsidePointerEvents({
          scopeElement,
          triggerElement: trigger,
          positionerElement,
        });
      }
    }

    const restMsValue = getRestMs(options.restMs.current);
    if ((currentOpen && !isOverInactive) || restMsValue === 0) {
      return;
    }

    if (
      !isOverInactive &&
      this.restTimeoutPending &&
      event.movementX ** 2 + event.movementY ** 2 < 2
    ) {
      return;
    }

    this.restTimeout.clear();

    const handleMouseMove = () => {
      this.restTimeoutPending = false;

      // A delayed hover open should not override a click-like open that happened
      // while the hover delay was pending.
      if (this.isClickLikeOpen()) {
        return;
      }

      const latestOpen = store.select('open');

      if (!this.blockMouseMove && (!latestOpen || isOverInactive) && options.shouldOpen()) {
        store.setOpen(true, createChangeEventDetails(REASONS.triggerHover, nativeEvent, trigger));
      }
    };

    if (this.pointerType === 'touch') {
      ReactDOM.flushSync(handleMouseMove);
    } else if (isOverInactive && currentOpen) {
      handleMouseMove();
    } else {
      this.restTimeoutPending = true;
      this.restTimeout.start(restMsValue, handleMouseMove);
    }
  }

  /**
   * Blocks pointer events outside the popup and its trigger while a hover-opened popup is open,
   * if the active trigger's safe polygon asks for it.
   * Returns whether pointer events were blocked.
   */
  blockOutsidePointerEventsForPopup(
    triggerElement: HTMLElement | SVGSVGElement,
    positionerElement: HTMLElement,
    tree: PopupTreeRegistry | null,
    parentId: string | null,
  ): boolean {
    if (
      !this.handleCloseOptions?.blockPointerEvents ||
      !isHoverOpenEvent(this.store.context.openEvent?.type)
    ) {
      return false;
    }

    const doc = ownerDocument(positionerElement);

    const parentFloating = tree?.getNode(parentId)?.context?.elements.floating;

    if (parentFloating) {
      parentFloating.style.pointerEvents = '';
    }

    // A keep-mounted submenu can appear in the tree before it opens, so a
    // cached scope or parent lookup may resolve to the submenu itself. That
    // would not shield sibling items in the parent menu.
    const previousScopeElement = this.blockedPointerEvents?.scopeElement ?? null;
    const cachedScopeElement =
      previousScopeElement !== positionerElement ? previousScopeElement : null;
    const parentScopeElement = parentFloating !== positionerElement ? parentFloating : null;
    const scopeElement =
      this.handleCloseOptions?.getScope?.() ??
      cachedScopeElement ??
      parentScopeElement ??
      (closest(triggerElement, '[data-rootownerid]') as PointerEventsScopeElement | null) ??
      doc.body;

    this.blockOutsidePointerEvents({ scopeElement, triggerElement, positionerElement });

    return true;
  }

  onPopupMouseEnter() {
    this.triggerPoint = undefined;
    this.openChangeTimeout.clear();
    this.restoreOutsidePointerEvents();
  }

  onPopupMouseLeave(event: MouseEvent, closeDelay: number | (() => number)) {
    const { store } = this;

    if (isTargetInsideEnabledTrigger(event.relatedTarget, store.context.triggerElements)) {
      // If the mouse is leaving the popup for another trigger, don't explicitly close the popup
      // as it will be moved.
      return;
    }

    if (
      store
        .select('popupTree')
        ?.descendantContains(
          store.select('popupNodeId'),
          event.relatedTarget as Element | null,
          /* includeClosed */ true,
        )
    ) {
      return;
    }

    // If the safePolygon handler is active, let it handle the close logic.
    if (this.safePolygonHandler) {
      this.safePolygonHandler(event);
      return;
    }

    this.restoreOutsidePointerEvents();
    if (isHoverOpenEvent(this.store.context.openEvent?.type) && !this.isClickLikeOpen()) {
      this.closeWithDelay(event, closeDelay);
    }
  }

  onPopupPointerDown(event: PointerEvent) {
    const target = getTarget(event) as Element | null;
    const boundary = event.currentTarget as Element | null;
    if (!isInteractiveElement(target, boundary)) {
      this.interactedInside = false;
      return;
    }

    const nestedTrigger = closest(target, '[aria-haspopup]');
    this.interactedInside = nestedTrigger !== boundary && contains(boundary, nestedTrigger);
  }

  private closeWithDelay(event: MouseEvent, delay: Delay | (() => Delay) | undefined) {
    const close = () => {
      this.store.setOpen(false, createChangeEventDetails(REASONS.triggerHover, event));
      this.store.select('popupTree')?.events.emit('nodeHoverClose', event);
    };

    const closeDelay = getDelay(delay, 'close', this.pointerType);
    if (closeDelay) {
      this.openChangeTimeout.start(closeDelay, close);
    } else {
      this.openChangeTimeout.clear();
      close();
    }
  }

  private isOverInactiveTrigger(
    currentDomReference: Element | null,
    currentTarget: Element,
    target: EventTarget | null,
  ): boolean {
    const allTriggers = this.store.context.triggerElements;

    // Fast path for normal usage where handlers are attached directly to triggers.
    if (allTriggers.hasElement(currentTarget)) {
      return !currentDomReference || !contains(currentDomReference, currentTarget);
    }

    // Fallback for delegated/wrapper usage where currentTarget may be outside the trigger map.
    if (!isElement(target)) {
      return false;
    }

    const targetElement = target as Element;
    return (
      allTriggers.hasMatchingElement((trigger) => contains(trigger, targetElement)) &&
      (!currentDomReference || !contains(currentDomReference, targetElement))
    );
  }
}

const hoverIntents = new WeakMap<PopupInteractionContext, HoverIntent>();

/**
 * Returns the popup's `HoverIntent`, creating it on first use.
 */
export function getHoverIntent(store: PopupInteractionStore): HoverIntent {
  let intent = hoverIntents.get(store.context);
  if (!intent) {
    intent = new HoverIntent(store);
    hoverIntents.set(store.context, intent);
  }
  return intent;
}
