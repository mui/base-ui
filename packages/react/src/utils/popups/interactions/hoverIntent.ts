'use client';
import type * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import { ownerDocument } from '@base-ui/utils/owner';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { Timeout } from '@base-ui/utils/useTimeout';
import { closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import type { HTMLProps } from '../../../internals/types';
import type { PopupInteractionStore, PopupInteractionContext } from '../types';
import { isTargetInsideEnabledTrigger } from '../element';
import { isMouseLikePointerType } from '../event';
import { safePolygon } from './safePolygon';

/**
 * How one trigger opens and closes its popup. Several triggers can share a popup, so each passes
 * its own options. They are read when they are needed, so a timer that runs later sees the
 * trigger's latest props.
 */
export interface HoverTriggerOptions {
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
  /**
   * Whether the pointer leaving the popup closes it. Read as the pointer leaves.
   */
  closeOnPopupLeave?: (() => boolean) | undefined;
  /**
   * Whether the popup closes as soon as the pointer leaves the trigger, instead of staying open
   * while the pointer travels to it.
   * @default false
   */
  disableSafePolygon?: boolean | undefined;
  /**
   * Whether nothing else can be hovered while the pointer travels to the popup.
   * Showing a kept-mounted positioner resets its style, so a trigger of one turns this on in the
   * render that opens the popup rather than in advance.
   * @default false
   */
  blockPointerEvents?: boolean | undefined;
  /**
   * The element whose pointer events are blocked. Defaults to the enclosing menu or the body.
   */
  getScope?: (() => HTMLElement | null) | undefined;
  /**
   * Called before each hover-driven open attempt. Return `false` to veto it.
   */
  shouldOpen?: (() => boolean) | undefined;
  /**
   * Whether the trigger is an item of a parent menu that can appear under the pointer:
   * the first `mousemove` counts as entering it, and `mouseout` cancels a pending open. Chrome can
   * drop the `mouseleave` during a fast pointer sweep, which left a submenu stuck open (#5152).
   *
   * WARNING: `mouseout` skips the checks `mouseleave` applies, so only enable it on single-trigger,
   * hover-driven roots.
   * @default false
   */
  isSubmenuTrigger?: boolean | undefined;
}

type Latest<T> = { readonly current: T };

/**
 * Handlers of one trigger: the props to spread on it, and a function that adds the native
 * listeners.
 */
type HoverTriggerHandlers = [props: HTMLProps, attach: (trigger: Element) => () => void];

export interface HoverIntent {
  /**
   * Stops the timers, rest detection and the safe polygon.
   */
  stop: () => void;
  /**
   * Stops the timers, rest detection and the safe polygon if they belong to the trigger with these
   * options.
   */
  release: (options: Latest<HoverTriggerOptions>) => void;
  /**
   * Blocks pointer events, except on the trigger and the popup, so the pointer can travel to the
   * popup without hovering anything else. The scope defaults to the enclosing menu or the body.
   */
  block: (trigger: Element, positioner: Element, scope: Element | null | undefined) => void;
  /**
   * Undoes `block()`, unless another popup has taken over.
   */
  unblock: () => void;
  /**
   * Forgets a press inside the popup, which otherwise keeps it open until it closes another way.
   */
  forgetPress: () => void;
  /**
   * Blocks pointer events if hovering opened the popup and its trigger asks for it.
   */
  blockForPopup: () => void;
  /**
   * Sets whether the intent handles the pointer entering and leaving the popup. When several stores
   * share a popup, as in a navigation menu, only the one of the active trigger does.
   */
  setOwnsPopup: (ownsPopup: boolean) => void;
  createTriggerHandlers: (options: Latest<HoverTriggerOptions>) => HoverTriggerHandlers;
}

// There is one pointer, so only one popup at a time blocks pointer events.
let blockingStore: PopupInteractionStore | undefined;
let blockedElements: HTMLElement[] = [];

function resolve<T>(value: T | (() => T)): T {
  return typeof value === 'function' ? (value as () => T)() : value;
}

function createHoverIntent(store: PopupInteractionStore, ownsPopup: boolean): HoverIntent {
  const { events, triggerElements } = store.context;
  // Runs the open delay, the close delay or the safe polygon's grace period.
  const timeout = new Timeout();
  const restTimeout = new Timeout();

  let pointerType: string | undefined;
  let activeOptions: Latest<HoverTriggerOptions> | undefined;
  // Whether a nested trigger was pressed inside the popup.
  let interactedInside = false;
  // Closing the popup keeps rest detection off until a trigger is entered again.
  let canRest = false;
  let closedByHover = false;
  // The pointer has completed its travel to the popup, so nothing needs blocking until it reopens.
  let enteredPopup = false;
  let track: ((event: MouseEvent) => void) | undefined;
  let stopTracking = NOOP;

  function openedBy(pattern: RegExp) {
    return pattern.test(store.context.openEvent?.type as string);
  }

  function openedByHover() {
    return openedBy(/mouse(?!down)/);
  }

  function isClickLikeOpen() {
    return interactedInside || openedBy(/click|mousedown/);
  }

  function hasOpenChild(nodeId: string | null | undefined) {
    return !!nodeId && !!store.select('popupTree')?.descendants(nodeId).length;
  }

  function stop() {
    stopTracking();
    track = undefined;
    timeout.clear();
    restTimeout.clear();
  }

  function cancel() {
    stop();
    canRest = false;
  }

  function unblock() {
    if (blockingStore === store) {
      blockedElements.forEach((element) => element.style.removeProperty('pointer-events'));
      blockedElements = [];
      blockingStore = undefined;
    }
  }

  function block(trigger: Element, positioner: Element, scope: Element | null | undefined) {
    blockedElements.forEach((element) => element.style.removeProperty('pointer-events'));
    blockingStore = store;
    blockedElements = [
      scope ?? closest(trigger, '[data-rootownerid]') ?? ownerDocument(positioner).body,
      trigger,
      positioner,
    ] as HTMLElement[];
    blockedElements.forEach((element, index) => {
      element.style.pointerEvents = index ? 'auto' : 'none';
    });
  }

  function close(event: MouseEvent) {
    store.setOpen(false, createChangeEventDetails(REASONS.triggerHover, event));
    store.select('popupTree')?.events.emit('nodeHoverClose', event);
  }

  function closeWithDelay(event: MouseEvent, delay: number | undefined) {
    timeout.clear();
    if (delay) {
      timeout.start(delay, () => close(event));
    } else {
      close(event);
    }
  }

  // The context lives as long as this intent, so the listeners need no cleanup. A close request
  // while the popup is already closed isn't an open change, but it still cancels a pending open.
  events.on('droppedClose', cancel);
  events.on('openChange', (details) => {
    closedByHover = !details.open && details.reason === REASONS.triggerHover;
    if (!details.open) {
      cancel();
    }
  });

  function attachPopup(positioner: HTMLElement) {
    let ignoreChildren = NOOP;

    function hasOpenPopupInside() {
      // A popup that doesn't register a node is kept open by the descendants of the one it's in.
      return hasOpenChild(store.select('popupNodeId') ?? store.select('popupParentNodeId'));
    }

    function closeAfterChild(event: MouseEvent) {
      if (!hasOpenPopupInside()) {
        // Allow the `mouseenter` event to fire in case the child was closed because the pointer
        // moved into this popup.
        timeout.start(0, () => {
          ignoreChildren();
          close(event);
        });
      }
    }

    return mergeCleanups(
      addEventListener(positioner, 'mouseenter', () => {
        enteredPopup = true;
        timeout.clear();
        unblock();
        ignoreChildren();
      }),
      addEventListener(positioner, 'mouseleave', (event) => {
        const relatedTarget = event.relatedTarget as Element | null;
        const tree = store.select('popupTree');
        const options = activeOptions?.current;

        if (!options || options.enabled === false || options.closeOnPopupLeave?.() === false) {
          unblock();
          return;
        }

        if (tree && hasOpenPopupInside()) {
          ignoreChildren();
          tree.events.on('nodeHoverClose', closeAfterChild);
          ignoreChildren = () => tree.events.off('nodeHoverClose', closeAfterChild);
        } else if (
          !isTargetInsideEnabledTrigger(relatedTarget, triggerElements) &&
          !tree?.descendantContains(
            store.select('popupNodeId'),
            relatedTarget,
            /* includeClosed */ true,
          )
        ) {
          if (track) {
            track(event);
            return;
          }

          unblock();
          if (openedByHover() && !interactedInside) {
            closeWithDelay(event, resolve(options.closeDelay));
          }
        }
      }),
      addEventListener(
        positioner,
        'pointerdown',
        (event) => {
          interactedInside = contains(
            positioner,
            closest(getTarget(event) as Element, '[aria-haspopup]:not([aria-haspopup="false"])'),
          );
        },
        true,
      ),
      () => ignoreChildren(),
      unblock,
    );
  }

  // Follows the popup from the store, so only a trigger that opens on hover brings this code in.
  let wasOpen = false;
  let openPositioner: HTMLElement | null = null;
  let openTrigger: Element | null = null;
  let detachPopup = NOOP;

  function blockForPopup() {
    const options = activeOptions?.current;
    if (
      openPositioner &&
      openTrigger &&
      !enteredPopup &&
      options?.enabled !== false &&
      options?.blockPointerEvents &&
      openedByHover()
    ) {
      block(openTrigger, openPositioner, options.getScope?.());
    }
  }

  function syncPopup() {
    const open = store.select('open');
    const positioner = open && ownsPopup ? store.select('positionerElement') : null;
    const trigger = store.select('anchorElement');

    if (positioner !== openPositioner || trigger !== openTrigger) {
      detachPopup();
      detachPopup = NOOP;
      enteredPopup &&= positioner === openPositioner;
      openPositioner = positioner;
      openTrigger = trigger;

      if (positioner && trigger) {
        detachPopup = attachPopup(positioner);
        blockForPopup();
      }
    }

    if (wasOpen && !open) {
      cancel();
      pointerType = undefined;
      interactedInside = false;
    }
    wasOpen = open;
  }

  void store.subscribe(syncPopup);
  syncPopup();

  return {
    stop,
    release(options) {
      if (activeOptions === options) {
        stop();
      }
    },
    unblock,
    forgetPress() {
      interactedInside = false;
    },
    block,
    blockForPopup,
    setOwnsPopup(nextOwnsPopup) {
      ownsPopup = nextOwnsPopup;
      syncPopup();
    },

    createTriggerHandlers(options) {
      let entered = false;

      /** Returns whether the open was accepted. */
      function open(event: MouseEvent, trigger: Element) {
        if (options.current.shouldOpen?.() === false) {
          return false;
        }
        const details = createChangeEventDetails(REASONS.triggerHover, event, trigger);
        store.setOpen(true, details);
        return !details.isCanceled;
      }

      function enter(event: MouseEvent, trigger: Element) {
        entered = true;
        canRest = true;
        timeout.clear();

        if (!isMouseLikePointerType(pointerType)) {
          return;
        }

        const previousOptions = activeOptions;
        activeOptions = options;
        const { delay, restMs } = options.current;
        const isOpen = store.select('open');

        if (
          isOpen
            ? triggerElements.hasElement(trigger) &&
              !contains(store.select('anchorElement'), trigger)
            : closedByHover && store.select('transitionStatus') === 'ending'
        ) {
          // Moving to another trigger, or back to one while the popup closes. Rest detection still
          // pending from the previous trigger must not move the popup back.
          restTimeout.clear();
          if (open(event, trigger)) {
            stopTracking();
            track = undefined;
          } else {
            // The previous trigger keeps the popup, and still closes it.
            activeOptions = previousOptions;
          }
        } else if (!isOpen && delay) {
          timeout.start(delay, () => {
            // The keyboard or a press may have opened it in the meantime.
            if (!store.select('open')) {
              open(event, trigger);
            }
          });
        } else if (!isOpen && !resolve(restMs)) {
          open(event, trigger);
        }
      }

      function leave(event: MouseEvent, trigger: Element) {
        const { closeDelay, disableSafePolygon } = options.current;
        const positioner = store.select('positionerElement');

        entered = false;

        // The popup stayed with another trigger, which still decides when it closes.
        if (store.select('open') && trigger !== store.select('anchorElement')) {
          return;
        }

        stop();

        if (isClickLikeOpen()) {
          unblock();
        } else if (!isTargetInsideEnabledTrigger(event.relatedTarget, triggerElements)) {
          // A controlled popup can still be closed while an open request is pending, so the store
          // decides whether to drop the close.
          if (disableSafePolygon || !positioner || !store.select('open')) {
            closeWithDelay(event, resolve(closeDelay));
            return;
          }

          const doc = ownerDocument(trigger);
          const handler = safePolygon(
            trigger,
            positioner,
            event.clientX,
            event.clientY,
            timeout,
            () => hasOpenChild(store.select('popupNodeId')),
            () => {
              unblock();
              stop();
              if (
                options.current.enabled !== false &&
                !isClickLikeOpen() &&
                trigger === store.select('anchorElement')
              ) {
                closeWithDelay(event, resolve(closeDelay));
              }
            },
          );
          track = handler;
          stopTracking = () => doc.removeEventListener('mousemove', handler);
          doc.addEventListener('mousemove', handler);
          handler(event);
        }
      }

      function setPointerType(event: React.PointerEvent) {
        pointerType = event.pointerType;
      }

      return [
        {
          onPointerDown: setPointerType,
          onPointerEnter: setPointerType,
          onMouseMove(event) {
            const { nativeEvent, currentTarget: trigger } = event;
            const { isSubmenuTrigger, restMs } = options.current;

            if (isSubmenuTrigger && !entered) {
              enter(nativeEvent, trigger);
            }

            const rest = resolve(restMs);
            if (
              rest &&
              canRest &&
              isMouseLikePointerType(pointerType) &&
              !store.select('open') &&
              // Minor movement doesn't restart it.
              !(restTimeout.isStarted() && event.movementX ** 2 + event.movementY ** 2 < 2)
            ) {
              restTimeout.start(rest, () => {
                if (!store.select('open')) {
                  open(nativeEvent, trigger);
                }
              });
            }
          },
        },
        (trigger) => {
          if (trigger === openTrigger) {
            blockForPopup();
          }

          return mergeCleanups(
            addEventListener(trigger, 'mouseenter', (event) => enter(event, trigger)),
            addEventListener(trigger, 'mouseleave', (event) => leave(event, trigger)),
            addEventListener(trigger, 'mouseout', (event) => {
              if (
                options.current.isSubmenuTrigger &&
                !contains(trigger, event.relatedTarget as Element | null)
              ) {
                stop();
              }
            }),
            () => {
              if (trigger === blockedElements[1]) {
                unblock();
              }
            },
          );
        },
      ];
    },
  };
}

export const hoverIntents = new WeakMap<PopupInteractionContext, HoverIntent>();

/**
 * Returns what decides when hovering opens and closes the popup of a store, shared by all its
 * triggers and its popup. Created on first use.
 */
export function getHoverIntent(store: PopupInteractionStore, ownsPopup = true): HoverIntent {
  let intent = hoverIntents.get(store.context);
  if (!intent) {
    intent = createHoverIntent(store, ownsPopup);
    hoverIntents.set(store.context, intent);
  }
  return intent;
}
