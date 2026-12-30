'use client';
import * as ReactDOM from 'react-dom';
import { ownerDocument } from '@base-ui/utils/owner';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { Timeout } from '@base-ui/utils/useTimeout';
import { closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { isElement } from '@floating-ui/utils/dom';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { FloatingUIOpenChangeDetails, HTMLProps } from '../../../internals/types';
import type { PopupInteractionStore, PopupInteractionContext } from '../types';
import type { PopupTreeRegistry } from '../tree/PopupTreeRegistry';
import { isInteractiveElement, isTargetInsideEnabledTrigger } from '../element';
import { isMouseLikePointerType } from '../event';
import { safePolygon } from './safePolygon';
import type { SafePolygonPositioning } from './safePolygon';

type Latest<T> = { readonly current: T };

type PointerEventsElement = HTMLElement | SVGSVGElement;

/**
 * How one trigger opens and closes its popup. Several triggers can share a popup, so each passes
 * its own options. They are read when they are needed, so a timer or the safe polygon that runs
 * later sees the trigger's latest props.
 */
export interface HoverTriggerOptions {
  /**
   * @default true
   */
  enabled?: boolean | undefined;
  /**
   * How long after the pointer enters the trigger the popup opens.
   * @default 0
   */
  delay?: number | undefined;
  /**
   * How long the pointer has to rest on the trigger for the popup to open. Without a `delay`, it's
   * the only way it opens.
   * @default 0
   */
  restMs?: number | (() => number) | undefined;
  /**
   * How long after the pointer leaves the popup closes.
   * @default 0
   */
  closeDelay?: number | (() => number | undefined) | undefined;
  mouseOnly?: boolean | undefined;
  /**
   * Whether the popup closes when the pointer leaves the trigger, even toward the popup.
   * @default false
   */
  disableSafePolygon?: boolean | undefined;
  /**
   * Whether nothing else can be hovered while the pointer travels to the popup.
   * @default false
   */
  blockPointerEvents?: boolean | undefined;
  /**
   * Returns the element whose pointer events are blocked.
   */
  getScope?: (() => PointerEventsElement | null) | undefined;
  /**
   * Returns where the popup is when it isn't in a Positioner.
   */
  getPositioning?: (() => SafePolygonPositioning | null) | undefined;
  /**
   * Called before each hover-driven open attempt (immediate, delayed, and rest-ms
   * paths). Return `false` to veto; any other return value permits the open.
   */
  shouldOpen?: (() => boolean) | undefined;
  /**
   * Whether the trigger is an item of a parent menu, which can appear under the pointer: the first
   * `mousemove` counts as entering it.
   *
   * Regression workaround (#5152): also cancels a pending hover-open from the
   * trigger's `mouseout`, backing up a `mouseleave` that Chrome can drop during
   * a fast pointer sweep and leave a submenu stuck open.
   *
   * WARNING: only enable on single-trigger, hover-driven roots. The `mouseout` skips the checks
   * `mouseleave` applies, so on a multi-trigger or click-driven root it cancels legitimate
   * opens/closes.
   * @default false
   */
  isSubmenuTrigger?: boolean | undefined;
}

function resolve<T>(value: T | (() => T)): T {
  return typeof value === 'function' ? (value as () => T)() : value;
}

// Only one popup at a time can block pointer events within a scope element. Holds the function
// that restores them.
const restoreByScopeElement = new WeakMap<PointerEventsElement, () => void>();

/**
 * Decides when hovering opens and closes one popup: the open and close delays, rest detection,
 * the safe polygon between the trigger and the popup, and blocking pointer events outside them.
 *
 * Every popup with hover interactions has one, shared by all its triggers and its popup.
 * Get it with `getHoverIntent()`.
 */
function createHoverIntent(store: PopupInteractionStore) {
  const { context } = store;
  const { events, triggerElements } = context;

  const openChangeTimeout = new Timeout();
  // Whether `openChangeTimeout` last started to close the popup rather than open it.
  let isCloseTimeout = false;
  const restTimeout = new Timeout();
  const childCloseTimeout = new Timeout();

  // The pointer type of the latest trigger interaction.
  let pointerType: string | undefined;
  let activeOptions: HoverTriggerOptions | undefined;
  let interactedInside = false;

  // The open event of a session that the `open` prop ended. The context keeps it, as a press on the
  // trigger still reads it, but it says nothing about how the popup opens next.
  let endedOpenEvent: Event | undefined;

  // Changes when the popup closes, or the `open` prop opens it without a request. The safe polygon's
  // timeout outlives its listener, so it compares this to leave a later session alone.
  let session = 0;

  let canRest = false;
  let restPending = false;

  let trackPointer: ((event: MouseEvent) => void) | undefined;
  let stopTracking: (() => void) | undefined;

  let blockedElements: PointerEventsElement[] | undefined;

  function getOpenEventType() {
    const { openEvent } = context;

    return openEvent === endedOpenEvent ? undefined : openEvent?.type;
  }

  function isOpenedByHover() {
    const type = getOpenEventType();

    return type?.includes('mouse') && type !== 'mousedown';
  }

  function isClickLikeOpen() {
    return interactedInside || ['click', 'mousedown'].includes(getOpenEventType() as string);
  }

  function clearRest() {
    restTimeout.clear();
    restPending = false;
  }

  /**
   * Cancels a pending hover open: the open delay and rest detection.
   */
  function cancelPendingOpen() {
    openChangeTimeout.clear();
    clearRest();
  }

  function stopSafePolygon() {
    stopTracking?.();
    stopTracking = undefined;
    trackPointer = undefined;
  }

  /**
   * Stops what the triggers have in flight when the popup closes: the safe polygon, both timers
   * and rest detection. Mouse movement can't open the popup until a trigger is entered again.
   */
  function cancel() {
    release();
    canRest = false;
  }

  /**
   * Clears the timers and the safe polygon, such as when a trigger unmounts or moves to another
   * store.
   */
  function release() {
    cancelPendingOpen();
    stopSafePolygon();
  }

  /**
   * Undoes `block()`.
   */
  function unblock() {
    if (blockedElements) {
      blockedElements.forEach((element) => element.style.removeProperty('pointer-events'));
      restoreByScopeElement.delete(blockedElements[0]);
    }

    blockedElements = undefined;
  }

  /**
   * Blocks pointer events within `scope`, except on the trigger and the positioner, so the pointer
   * can travel to the popup without hovering anything else.
   * Takes over the scope element from another popup that blocks it.
   */
  function block(
    scope: PointerEventsElement,
    trigger: PointerEventsElement,
    positioner: PointerEventsElement,
  ) {
    restoreByScopeElement.get(scope)?.();
    unblock();

    blockedElements = [scope, trigger, positioner];
    restoreByScopeElement.set(scope, unblock);

    scope.style.pointerEvents = 'none';
    trigger.style.pointerEvents = 'auto';
    positioner.style.pointerEvents = 'auto';
  }

  function close(event: MouseEvent) {
    store.setOpen(false, createChangeEventDetails(REASONS.triggerHover, event));
    store.select('popupTree')?.events.emit('nodeHoverClose', event);
  }

  function closeWithDelay(event: MouseEvent, delay: HoverTriggerOptions['closeDelay']) {
    const closeDelay = isMouseLikePointerType(pointerType) && resolve(delay);

    openChangeTimeout.clear();

    if (closeDelay) {
      isCloseTimeout = true;
      openChangeTimeout.start(closeDelay, () => close(event));
    } else {
      close(event);
    }
  }

  /**
   * Whether the element is a trigger, or wraps the trigger that contains `target`, and the popup
   * isn't anchored to it.
   */
  function isInactiveTrigger(element: Element, target: EventTarget | null) {
    const isTrigger = triggerElements.hasElement(element);
    const child = (isTrigger ? element : target) as Element | null;

    return (
      (isTrigger ||
        (isElement(child) &&
          triggerElements.hasMatchingElement((trigger) => contains(trigger, child)))) &&
      !contains(store.select('anchorElement'), child)
    );
  }

  /**
   * The node whose open descendants keep this popup open: its own node, or for a popup that
   * doesn't register one, the node it's nested in.
   */
  function getOwnerNodeId() {
    return store.select('popupNodeId') ?? store.select('popupParentNodeId');
  }

  // A close request while the popup is already closed isn't an open change, but it still
  // cancels a pending open. The emitter lives as long as this intent, so it needs no cleanup.
  events.on('droppedClose', cancel);

  // A close still pending from a hover too short to open the popup must not close it once something
  // else opens it. A pending hover open stays, as the parent can ignore this request.
  events.on('openChange', (details) => {
    if (!details.open) {
      session += 1;
    } else if (isCloseTimeout && !store.select('open')) {
      openChangeTimeout.clear();
    }
  });

  events.on('openPropChange', (open) => {
    if (!open) {
      // A pointer resting on the trigger can open a popup that hover opened again, but not one that
      // a press opened.
      if (isClickLikeOpen()) {
        canRest = false;
      }

      endedOpenEvent = context.openEvent;
    }

    session += 1;
    release();
  });

  return {
    cancelPendingOpen,
    block,
    unblock,
    release,

    /**
     * Forgets the interaction once the popup has closed.
     */
    reset() {
      pointerType = undefined;
      restPending = false;
      interactedInside = false;
      unblock();
    },

    /**
     * Sets the options of the active trigger.
     */
    setActiveOptions(options: HoverTriggerOptions) {
      activeOptions = options;
    },

    /**
     * Creates the hover interactions of one trigger: the props to spread on it, and a function that
     * adds the native listeners to its element.
     */
    createTrigger(
      latestOptions: Latest<HoverTriggerOptions>,
      triggerElementRef: Latest<Element | null>,
    ): [props: HTMLProps, attach: () => () => void] {
      const polygonTimeout = new Timeout();

      // Whether the last close was caused by hovering out of a trigger.
      let closedByHover = false;

      function open(event: MouseEvent, trigger: Element) {
        const { enabled, shouldOpen } = latestOptions.current;

        // The trigger can be disabled during the open delay.
        if (enabled !== false && shouldOpen?.() !== false) {
          store.setOpen(true, createChangeEventDetails(REASONS.triggerHover, event, trigger));
        }
      }

      function setPointerType(event: React.PointerEvent) {
        pointerType = event.pointerType;
      }

      function isIgnored() {
        return latestOptions.current.mouseOnly && !isMouseLikePointerType(pointerType);
      }

      return [
        {
          onPointerDown: setPointerType,
          onPointerEnter: setPointerType,
          onMouseMove(event) {
            if (isIgnored()) {
              return;
            }

            const { nativeEvent, currentTarget: trigger } = event;
            const isOpen = store.select('open');
            const isOverInactive = isInactiveTrigger(trigger, event.target);

            if (isOpen && isOverInactive && activeOptions?.blockPointerEvents) {
              const positioner = store.select('positionerElement');

              if (positioner) {
                block(
                  activeOptions.getScope?.() ?? trigger.ownerDocument.body,
                  trigger as HTMLElement,
                  positioner,
                );
              }
            }

            const restMs = resolve(latestOptions.current.restMs);

            if (
              !restMs ||
              (!isOverInactive &&
                (isOpen ||
                  // Minor movement doesn't restart rest detection.
                  (restPending && event.movementX ** 2 + event.movementY ** 2 < 2)))
            ) {
              return;
            }

            restTimeout.clear();

            const openAfterRest = () => {
              restPending = false;

              // A delayed hover open should not override a click-like open that happened
              // while the hover delay was pending.
              if (canRest && !isClickLikeOpen() && (isOverInactive || !store.select('open'))) {
                open(nativeEvent, trigger);
              }
            };

            if (pointerType === 'touch') {
              ReactDOM.flushSync(openAfterRest);
            } else if (isOpen) {
              openAfterRest();
            } else {
              restPending = true;
              restTimeout.start(restMs, openAfterRest);
            }
          },
        },

        () => {
          function onOpenChange(details: FloatingUIOpenChangeDetails) {
            closedByHover = !details.open && details.reason === REASONS.triggerHover;

            if (!details.open) {
              cancel();
            }
          }

          events.on('openChange', onOpenChange);
          const stopListening = () => events.off('openChange', onOpenChange);

          const trigger = triggerElementRef.current as HTMLElement | null;

          if (!isElement(trigger)) {
            return stopListening;
          }

          function onMouseEnter(event: MouseEvent) {
            openChangeTimeout.clear();
            canRest = true;

            if (isIgnored()) {
              return;
            }

            const { delay, restMs = 0 } = latestOptions.current;
            const isOpen = store.select('open');

            if (
              isOpen
                ? isInactiveTrigger(trigger!, getTarget(event))
                : closedByHover && store.select('transitionStatus') === 'ending'
            ) {
              // Open immediately when moving between triggers while open, or during a hover-driven
              // close transition (including same-trigger re-entry).
              // Rest detection still pending from the previous trigger must not move the popup back
              // once this trigger takes over. A click-like open skips clearing it on mouse leave.
              cancelPendingOpen();
              open(event, trigger!);
            } else if (!isOpen) {
              if (delay) {
                isCloseTimeout = false;
                openChangeTimeout.start(delay, () => open(event, trigger!));
              } else if (!(resolve(restMs) > 0)) {
                open(event, trigger!);
              }
            }
          }

          function onMouseLeave(event: MouseEvent) {
            if (isClickLikeOpen()) {
              unblock();
              return;
            }

            stopSafePolygon();
            clearRest();

            if (isTargetInsideEnabledTrigger(event.relatedTarget, triggerElements)) {
              return;
            }

            const options = latestOptions.current;
            const positioning = context.positioning ?? options.getPositioning?.();

            if (!options.disableSafePolygon && positioning) {
              if (!store.select('open')) {
                openChangeTimeout.clear();
              }

              const currentTrigger = triggerElementRef.current;
              const doc = ownerDocument(store.select('anchorElement'));
              const leftSession = session;

              const handler = safePolygon({
                ...positioning,
                x: event.clientX,
                y: event.clientY,
                timeout: polygonTimeout,
                tree: store.select('popupTree'),
                nodeId: store.select('popupNodeId'),
                onClose() {
                  if (session !== leftSession) {
                    return;
                  }

                  unblock();
                  stopSafePolygon();

                  if (
                    latestOptions.current.enabled !== false &&
                    !isClickLikeOpen() &&
                    currentTrigger === store.select('anchorElement')
                  ) {
                    closeWithDelay(event, latestOptions.current.closeDelay);
                  }
                },
              });

              trackPointer = handler;
              stopTracking = () => doc.removeEventListener('mousemove', handler);

              doc.addEventListener('mousemove', handler);
              handler(event);
            } else if (
              pointerType !== 'touch' ||
              !contains(store.select('positionerElement'), event.relatedTarget as Element | null)
            ) {
              closeWithDelay(event, options.closeDelay);
            }
          }

          const { isSubmenuTrigger } = latestOptions.current;

          return mergeCleanups(
            stopListening,
            isSubmenuTrigger &&
              addEventListener(trigger, 'mousemove', onMouseEnter, { once: true }),
            addEventListener(trigger, 'mouseenter', onMouseEnter),
            addEventListener(trigger, 'mouseleave', onMouseLeave),
            isSubmenuTrigger &&
              addEventListener(trigger, 'mouseout', (event) => {
                if (!contains(trigger, event.relatedTarget as Element | null)) {
                  cancelPendingOpen();
                }
              }),
          );
        },
      ];
    },

    /**
     * Blocks pointer events outside the popup and its trigger while a hover-opened popup is open,
     * if the active trigger asks for it. Returns a function that restores them.
     */
    blockForPopup(trigger: PointerEventsElement, positioner: HTMLElement) {
      if (!activeOptions?.blockPointerEvents || !isOpenedByHover()) {
        return undefined;
      }

      const parentFloating = store.select('popupTree')?.getNode(getOwnerNodeId())?.context
        ?.elements.floating;

      if (parentFloating) {
        parentFloating.style.pointerEvents = '';
      }

      // A keep-mounted submenu can appear in the tree before it opens, so a
      // cached scope or parent lookup may resolve to the submenu itself. That
      // would not shield sibling items in the parent menu.
      const scope =
        activeOptions.getScope?.() ??
        [blockedElements?.[0], parentFloating].find(
          (element) => element && element !== positioner,
        ) ??
        closest<PointerEventsElement>(trigger, '[data-rootownerid]') ??
        ownerDocument(positioner).body;

      block(scope, trigger, positioner);

      return unblock;
    },

    /**
     * Adds the native listeners to the popup's positioner.
     */
    attachPopup(positioner: HTMLElement, closeDelay: number, tree: PopupTreeRegistry | null) {
      function hasOpenChild() {
        const nodeId = getOwnerNodeId();

        return !!nodeId && !!tree?.descendants(nodeId).length;
      }

      function onChildClose(event: MouseEvent) {
        if (!hasOpenChild()) {
          // Allow the `mouseenter` event to fire in case the child was closed because the pointer
          // moved into this popup.
          childCloseTimeout.start(0, () => {
            ignoreChildren();
            close(event);
          });
        }
      }

      function ignoreChildren() {
        tree?.events.off('nodeHoverClose', onChildClose);
      }

      return mergeCleanups(
        addEventListener(positioner, 'mouseenter', () => {
          openChangeTimeout.clear();
          unblock();

          childCloseTimeout.clear();
          ignoreChildren();
        }),
        addEventListener(positioner, 'mouseleave', (event) => {
          const relatedTarget = event.relatedTarget as Element | null;

          if (hasOpenChild()) {
            tree!.events.on('nodeHoverClose', onChildClose);
          } else if (
            // If the mouse is leaving the popup for another trigger, don't explicitly close the
            // popup as it will be moved.
            !isTargetInsideEnabledTrigger(relatedTarget, triggerElements) &&
            !tree?.descendantContains(
              store.select('popupNodeId'),
              relatedTarget,
              /* includeClosed */ true,
            )
          ) {
            // If the safe polygon is active, let it handle the close logic.
            if (trackPointer) {
              trackPointer(event);
              return;
            }

            unblock();

            if (isOpenedByHover() && !interactedInside) {
              closeWithDelay(event, closeDelay);
            }
          }
        }),
        addEventListener(
          positioner,
          'pointerdown',
          (event) => {
            const target = getTarget(event) as Element | null;
            const nestedTrigger = closest(target, '[aria-haspopup]');

            interactedInside =
              isInteractiveElement(target, positioner) &&
              nestedTrigger !== positioner &&
              contains(positioner, nestedTrigger);
          },
          true,
        ),
        ignoreChildren,
      );
    },

    /**
     * Stops what the popup has in flight when it unmounts.
     */
    releasePopup() {
      childCloseTimeout.clear();
      cancelPendingOpen();
      unblock();
    },
  };
}

export type HoverIntent = ReturnType<typeof createHoverIntent>;

const hoverIntents = new WeakMap<PopupInteractionContext, HoverIntent>();

/**
 * Returns the popup's hover intent, creating it on first use.
 */
export function getHoverIntent(store: PopupInteractionStore): HoverIntent {
  let intent = hoverIntents.get(store.context);

  if (!intent) {
    intent = createHoverIntent(store);
    hoverIntents.set(store.context, intent);
  }

  return intent;
}
