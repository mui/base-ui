'use client';
import * as React from 'react';
import {
  getComputedStyle,
  getParentNode,
  isHTMLElement,
  isShadowRoot,
} from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { useAnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { clamp } from '@base-ui/utils/clamp';
import { platform } from '@base-ui/utils/platform';
import { useTimeout } from '@base-ui/utils/useTimeout';
import { useValueAsRef } from '@base-ui/utils/useValueAsRef';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { useDialogRootContext } from '../../dialog/root/DialogRootContext';
import { isInteractiveElement } from '../../utils/popups/element';
import { findScrollableTouchTarget } from '../../utils/scrollable';
import { getElementAtPoint } from '../../utils/getElementAtPoint';
import * as DrawerViewportCssVars from '../viewport/DrawerViewportCssVars';
import { DrawerVirtualKeyboardContext } from './DrawerVirtualKeyboardContext';
import type { DrawerVirtualKeyboardContext as DrawerVirtualKeyboardContextValue } from './DrawerVirtualKeyboardContext';

const KEYBOARD_RESIZE_THRESHOLD = 60;
const KEYBOARD_VISIBILITY_MARGIN = 16;
// Cadence of the settle-watching realign passes after focus moves with the keyboard open:
// long enough for a smooth scroll to show progress between passes, short enough to recover
// quickly from a scroll canceled by WebKit's reveal; the pass count covers CSS transitions
// reacting to the focus change (e.g. a 260ms footer resize) with room to spare.
const KEYBOARD_REALIGN_INTERVAL = 150;
const KEYBOARD_REALIGN_MAX_PASSES = 4;
// Frames the alignment waits for the scroll destination to stop moving (layout reacting to
// the focus change, e.g. a footer resizing over a CSS transition) before scrolling anyway.
const KEYBOARD_SETTLE_FRAME_LIMIT = 60;
// Android: frames an issued alignment scroll may sit still before it counts as canceled and
// is re-issued, and how many times it is re-issued before alignment gives up on it.
const KEYBOARD_SCROLL_STALL_FRAMES = 3;
const KEYBOARD_SCROLL_MAX_REISSUES = 3;
const INPUT_TAP_MOVE_THRESHOLD = 10;
const INPUT_TAP_HIT_SLOP = 16;
const KEYBOARD_INPUT_TYPES = new Set([
  'email',
  'number',
  'password',
  'search',
  'tel',
  'text',
  'url',
]);

// Snapshot of a scroll container's relevant styles taken before keyboard slack is
// applied. The string fields are the exact inline values to restore on cleanup;
// the parsed numbers are the computed baselines that slack is added on top of.
interface ScrollAdjustment {
  readonly element: HTMLElement;
  readonly overflowAnchor: string;
  readonly paddingBottom: string;
  readonly scrollPaddingBottom: string;
  readonly computedPaddingBottom: number;
  readonly computedScrollPaddingBottom: number;
}

interface KeyboardVisualViewport {
  readonly top: number;
  readonly bottom: number;
  // The browser is still resizing the layout viewport to the visual viewport.
  readonly resizing: boolean;
}

type TextareaSelection = [start: number, end: number] | null;

interface KeyboardTouchTarget {
  readonly focusTarget: HTMLElement;
  readonly clickTarget: HTMLElement;
}

// Returned by the point-based resolver when the lift point lands on another
// interactive/label element. It signals that the tap was intentionally rejected, so the
// caller must NOT fall back to the touchstart target (`touchend.target` stays at the
// touchstart node on mobile) — doing so would steal a tap meant for that element.
const KEYBOARD_TAP_BLOCKED = Symbol('KeyboardTapBlocked');

/**
 * Provides keyboard-aware focus and scroll handling for bottom-sheet drawers with form fields.
 *
 * Documentation: [Base UI Drawer](https://base-ui.com/react/components/drawer)
 */
export function DrawerVirtualKeyboardProvider(props: DrawerVirtualKeyboardProvider.Props) {
  const { children, scrollBehavior = 'smooth' } = props;

  const store = useDialogRootContext();

  const open = store.useState('open');
  const mounted = store.useState('mounted');
  const modal = store.useField('modal');
  const nestedOpenDialogCount = store.useField('nestedOpenDialogCount');
  const viewportElement = store.useField('viewportElement');

  // The provider requires a `<Drawer.Viewport>` to act as the measurement and containment
  // root and to host the keyboard inset variable; `<Drawer.Popup>` already warns when the
  // viewport is missing, so there is no need to fall back to the popup element here.
  const rootElement = viewportElement;
  const nestedDrawerOpen = nestedOpenDialogCount > 0;

  const scrollBehaviorRef = useValueAsRef(scrollBehavior);
  const pendingKeyboardFocusMovedRef = React.useRef(false);
  const keyboardTouchStartRef = React.useRef<{
    x: number;
    y: number;
    selection: TextareaSelection;
  } | null>(null);
  const focusedKeyboardTargetRef = React.useRef<HTMLElement | null>(null);
  const keyboardScrollAdjustmentRef = React.useRef<ScrollAdjustment | null>(null);
  const programmaticKeyboardFocusRef = React.useRef(false);
  const getKeyboardViewportRef = React.useRef<(() => KeyboardVisualViewport | null) | null>(null);
  const keyboardFocusFrame = useAnimationFrame();
  const keyboardRealignTimeout = useTimeout();

  const restoreKeyboardScrollAdjustment = useStableCallback(() => {
    const adjustment = keyboardScrollAdjustmentRef.current;
    if (!adjustment) {
      return;
    }
    adjustment.element.style.overflowAnchor = adjustment.overflowAnchor;
    adjustment.element.style.paddingBottom = adjustment.paddingBottom;
    adjustment.element.style.scrollPaddingBottom = adjustment.scrollPaddingBottom;
    keyboardScrollAdjustmentRef.current = null;
  });

  const setKeyboardScrollSlack = useStableCallback((element: HTMLElement, slack: number) => {
    const roundedSlack = Math.max(0, Math.ceil(slack));
    let adjustment = keyboardScrollAdjustmentRef.current;

    if (roundedSlack === 0) {
      restoreKeyboardScrollAdjustment();
      return;
    }

    if (adjustment && (!adjustment.element.isConnected || adjustment.element !== element)) {
      restoreKeyboardScrollAdjustment();
      adjustment = null;
    }

    if (!adjustment) {
      const styles = getComputedStyle(element);
      adjustment = {
        element,
        overflowAnchor: element.style.overflowAnchor,
        paddingBottom: element.style.paddingBottom,
        scrollPaddingBottom: element.style.scrollPaddingBottom,
        computedPaddingBottom: Number.parseFloat(styles.paddingBottom) || 0,
        computedScrollPaddingBottom: Number.parseFloat(styles.scrollPaddingBottom) || 0,
      };
      keyboardScrollAdjustmentRef.current = adjustment;
    }

    element.style.overflowAnchor = 'none';
    // The baseline below the content is at least the visibility margin, so the last field
    // never ends flush against the keyboard when the container's own padding is smaller.
    element.style.paddingBottom = `${
      roundedSlack + Math.max(adjustment.computedPaddingBottom, KEYBOARD_VISIBILITY_MARGIN)
    }px`;
    element.style.scrollPaddingBottom = `${
      adjustment.computedScrollPaddingBottom + KEYBOARD_VISIBILITY_MARGIN
    }px`;
  });

  const resetTouchTrackingState = useStableCallback(() => {
    pendingKeyboardFocusMovedRef.current = false;
    keyboardTouchStartRef.current = null;
  });

  React.useEffect(() => {
    if (!mounted || !open) {
      focusedKeyboardTargetRef.current = null;
      restoreKeyboardScrollAdjustment();
      keyboardFocusFrame.cancel();
      return undefined;
    }

    if (!rootElement) {
      restoreKeyboardScrollAdjustment();
      return undefined;
    }

    const doc = ownerDocument(rootElement);
    const win = ownerWindow(rootElement);
    const visualViewport = win.visualViewport;

    // Alignment scroll bookkeeping: destination stability, whether a scroll was issued,
    // and the last observed progress so delayed passes can distinguish moving from stalled.
    let keyboardScrollElement: HTMLElement | null = null;
    let keyboardScrollDestination = 0;
    let keyboardScrollChecks = 0;
    let keyboardScrollObserved = -1;
    let keyboardScrollStalledFrames = 0;
    let keyboardScrollReissues = 0;
    // Visual viewport height last seen while the keyboard overlapped the layout viewport.
    let keyboardVisualHeight = -1;
    // Android: tallest layout viewport height seen at the current width.
    let tallestLayoutHeight = win.innerHeight;
    let layoutWidth = win.innerWidth;
    let smallViewportProbe: HTMLElement | null = null;

    // New Chrome on iOS shrinks `svh` for the keyboard, then the layout viewport down to the
    // visual viewport, moving fixed content itself. Remembering the keyboard's visual height
    // keeps it detected once the overlap is gone; a substantial change in visual height clears it.
    const getKeyboardViewport = (): KeyboardVisualViewport | null => {
      if (!visualViewport || visualViewport.scale !== 1) {
        return null;
      }

      const layoutHeight = win.innerHeight;
      const visualHeight = visualViewport.height;

      // A keyboard that resizes the layout viewport (`interactive-widget=resizes-content`,
      // resizing WebViews) shrinks both heights together, so no overlap is ever seen; detect
      // it as a drop from the tallest layout viewport instead. Android only: iOS Safari's
      // toolbar changes the layout viewport height by about as much.
      let layoutShrunk = false;
      if (platform.os.android) {
        if (win.innerWidth !== layoutWidth) {
          layoutWidth = win.innerWidth;
          tallestLayoutHeight = layoutHeight;
        }
        tallestLayoutHeight = Math.max(tallestLayoutHeight, layoutHeight);
        layoutShrunk = tallestLayoutHeight - layoutHeight > KEYBOARD_RESIZE_THRESHOLD;
      }

      if (layoutHeight - visualHeight > KEYBOARD_RESIZE_THRESHOLD || layoutShrunk) {
        keyboardVisualHeight = visualHeight;
      } else if (Math.abs(visualHeight - keyboardVisualHeight) > KEYBOARD_RESIZE_THRESHOLD) {
        keyboardVisualHeight = -1;
        return null;
      }

      if (!smallViewportProbe) {
        smallViewportProbe = doc.createElement('div');
        smallViewportProbe.style.cssText = 'position:fixed;top:0;height:100svh;visibility:hidden';
        doc.body.appendChild(smallViewportProbe);
      }

      const layoutFollowsKeyboard =
        smallViewportProbe.offsetHeight - visualHeight <= KEYBOARD_RESIZE_THRESHOLD;
      const top = Math.max(0, visualViewport.offsetTop);

      return {
        top,
        // Fixed content already sits above the keyboard, so an inset would lift it twice.
        bottom: layoutFollowsKeyboard ? layoutHeight : Math.min(layoutHeight, top + visualHeight),
        resizing: layoutFollowsKeyboard && Math.abs(layoutHeight - visualHeight) >= 1,
      };
    };

    getKeyboardViewportRef.current = getKeyboardViewport;

    const setDrawerKeyboardInset = (inset: number) => {
      rootElement.style.setProperty(
        DrawerViewportCssVars.keyboardInset,
        `${Math.max(0, Math.ceil(inset))}px`,
      );
    };

    // WebKit's native reveal scroll can move the page even while the scroll lock hides
    // overflow (e.g. when the software keyboard's previous/next field arrows move focus).
    // While the drawer is modal, any window scroll during keyboard interaction is spurious,
    // so pin the page to the position it had when the drawer opened.
    const baseScrollX = win.scrollX;
    const baseScrollY = win.scrollY;

    const restoreWindowScroll = (): boolean => {
      if (
        modal !== true ||
        nestedDrawerOpen ||
        !focusedKeyboardTargetRef.current ||
        (win.scrollX === baseScrollX && win.scrollY === baseScrollY) ||
        getKeyboardViewport() == null
      ) {
        return false;
      }

      // Force an instant jump: the two-argument form defaults `behavior` to `auto`, which
      // obeys the page's `scroll-behavior`, so a global `scroll-behavior: smooth` would
      // animate the restore. The measurements that follow assume the page is already back
      // at rest, and a smooth restore also re-emits `scroll`, re-entering this handler.
      win.scrollTo({ left: baseScrollX, top: baseScrollY, behavior: 'instant' });
      return true;
    };

    // Focus moved by the drawer itself goes through `focusKeyboardInputWithoutPageScroll`,
    // but native focus changes (the iOS keyboard's previous/next field arrows) commit
    // WebKit's reveal scroll before `focusin` reaches us — cancelling it afterwards
    // visibly jitters the sheet. `focusout` on the outgoing field fires before focus
    // lands, so override the incoming field's geometry there and restore it in `focusin`.
    let restorePreemptedFocus: (() => void) | null = null;

    const consumePreemptedFocus = () => {
      restorePreemptedFocus?.();
      restorePreemptedFocus = null;
    };

    const preemptFocusReveal = (target: HTMLElement, keyboardViewport: KeyboardVisualViewport) => {
      consumePreemptedFocus();

      // Native focus carries no preventScroll, so a fake off-screen rect would make WebKit
      // scroll the drawer's own scroll containers thousands of pixels chasing it. Presenting
      // the field as already centered in the visible band above the keyboard instead makes
      // both the in-page reveal and the viewport pan no-ops.
      const rect = target.getBoundingClientRect();

      restorePreemptedFocus = overrideGeometryDuringFocus(
        target,
        (keyboardViewport.top + keyboardViewport.bottom - rect.top - rect.bottom) / 2,
      );
    };

    const alignFocusedKeyboardTarget = () => {
      // If focus never lands on a preempted target, the focusout-scheduled alignment still
      // restores it on the next frame before paint.
      consumePreemptedFocus();

      const target = focusedKeyboardTargetRef.current;
      // If the focused field is removed from the DOM without firing `focusout` (e.g. it is
      // conditionally rendered away), any applied scroll slack is restored here on the next
      // focus/viewport event or when the drawer closes. This self-corrects rather than
      // tracking each field's lifecycle.
      if (nestedDrawerOpen || !target || !contains(rootElement, target)) {
        setDrawerKeyboardInset(0);
        restoreKeyboardScrollAdjustment();
        return;
      }

      // Undo any reveal scroll WebKit applied to the locked page before measuring, so the
      // keyboard inset and alignment are computed against the resting viewport.
      restoreWindowScroll();

      const keyboardViewport = getKeyboardViewport();
      if (!keyboardViewport) {
        setDrawerKeyboardInset(0);
        restoreKeyboardScrollAdjustment();
        return;
      }

      setDrawerKeyboardInset(win.innerHeight - keyboardViewport.bottom);

      const scrollTarget = findKeyboardScrollTarget(target, rootElement);
      if (!scrollTarget) {
        restoreKeyboardScrollAdjustment();
        return;
      }

      const scrollTargetRect = scrollTarget.getBoundingClientRect();
      const clippedBottom = Math.min(scrollTargetRect.bottom, keyboardViewport.bottom);
      // A sub-pixel overlap is rounding, not the keyboard covering anything.
      const overlap = scrollTargetRect.bottom - keyboardViewport.bottom;
      setKeyboardScrollSlack(scrollTarget, overlap > 1 ? overlap : 0);

      const maxScrollTop = Math.max(0, scrollTarget.scrollHeight - scrollTarget.clientHeight);
      if (maxScrollTop <= 0) {
        return;
      }

      const clippedTop = Math.max(scrollTargetRect.top, keyboardViewport.top);
      const visibleTop = clippedTop + KEYBOARD_VISIBILITY_MARGIN;
      const visibleBottom = clippedBottom - KEYBOARD_VISIBILITY_MARGIN;
      if (visibleBottom <= visibleTop) {
        return;
      }

      // The field is centered in the visible band, matching iOS. Android scroll views instead
      // reveal a covered field by the minimum distance and leave a visible one in place;
      // centering there re-scrolls on every focus move and every IME suggestion-strip toggle,
      // which older Chrome turns into overshoot and pull-back against its own viewport pan.
      const android = platform.os.android;
      const targetRect = target.getBoundingClientRect();
      let offset = (targetRect.top + targetRect.bottom - visibleTop - visibleBottom) / 2;
      if (android) {
        // The margin shrinks to the slack a tall field leaves so revealing it never pushes
        // its far edge out of view.
        const margin = clamp(
          (clippedBottom - clippedTop - targetRect.height) / 2,
          0,
          KEYBOARD_VISIBILITY_MARGIN,
        );
        offset = 0;
        if (targetRect.top < clippedTop) {
          offset = targetRect.top - clippedTop - margin;
        } else if (targetRect.bottom > clippedBottom) {
          // A field taller than the visible band aligns its top.
          offset = Math.min(
            targetRect.bottom - clippedBottom + margin,
            targetRect.top - clippedTop - margin,
          );
        }
      }
      const destination = Math.round(clamp(scrollTarget.scrollTop + offset, 0, maxScrollTop));

      if (android && Math.abs(scrollTarget.scrollTop - destination) <= 1) {
        keyboardScrollElement = null;
        return;
      }

      // WebKit restarts a smooth scroll re-issued while the layout viewport resizes.
      const settled =
        keyboardScrollElement === scrollTarget &&
        !keyboardViewport.resizing &&
        Math.abs(keyboardScrollDestination - destination) <= 1;

      if (!settled) {
        // Commit the scroll only once the destination holds across two consecutive checks.
        // Layout may still be reacting to the focus change (e.g. a footer sized by
        // `:focus-within` resizing over a transition), and scrolling toward a
        // mid-transition destination overshoots, then visibly pulls back once corrected.
        // The destination is scroll-position-invariant, so an in-flight scroll of the
        // container itself never defers the commit.
        const checks = keyboardScrollElement === scrollTarget ? keyboardScrollChecks + 1 : 1;
        keyboardScrollElement = scrollTarget;
        keyboardScrollDestination = destination;
        keyboardScrollChecks = checks;
        keyboardScrollObserved = -1;
        keyboardScrollReissues = 0;
        // Re-check next frame; give up and scroll anyway if layout never settles.
        if (checks <= KEYBOARD_SETTLE_FRAME_LIMIT) {
          keyboardFocusFrame.request(alignFocusedKeyboardTarget);
          return;
        }
      } else if (keyboardScrollObserved >= 0) {
        // A scroll toward this destination is already out. Leave it alone while it has
        // arrived or is still progressing — re-issuing restarts the smooth-scroll easing
        // curve, a visible stutter on every realign pass — and re-issue only when it
        // stalled short (WebKit cancels in-flight smooth scrolls when its native reveal
        // for the focus resolves).
        const current = scrollTarget.scrollTop;
        if (!android) {
          if (Math.abs(current - destination) <= 1) {
            return;
          }
          if (current !== keyboardScrollObserved) {
            keyboardScrollObserved = current;
            return;
          }
        } else {
          // Chrome cancels it the same way when its focused-editable reveal lands after a
          // native focus move. Watch it every frame so a stall is re-issued within a few
          // frames instead of on the next delayed pass, ~300ms later.
          if (current !== keyboardScrollObserved) {
            keyboardScrollObserved = current;
            keyboardScrollStalledFrames = 0;
            keyboardFocusFrame.request(alignFocusedKeyboardTarget);
            return;
          }
          keyboardScrollStalledFrames += 1;
          if (keyboardScrollStalledFrames < KEYBOARD_SCROLL_STALL_FRAMES) {
            keyboardFocusFrame.request(alignFocusedKeyboardTarget);
            return;
          }
          if (keyboardScrollReissues >= KEYBOARD_SCROLL_MAX_REISSUES) {
            return;
          }
          keyboardScrollReissues += 1;
        }
      }

      keyboardScrollElement = scrollTarget;
      keyboardScrollDestination = destination;
      keyboardScrollChecks = 0;
      keyboardScrollObserved = scrollTarget.scrollTop;
      keyboardScrollStalledFrames = 0;
      animateKeyboardScroll(scrollTarget, destination, scrollBehaviorRef.current);
      if (android) {
        keyboardFocusFrame.request(alignFocusedKeyboardTarget);
      }
    };

    const scheduleKeyboardFocusAlignment = () => {
      keyboardFocusFrame.request(alignFocusedKeyboardTarget);
    };

    // When focus moves with the keyboard already up, no viewport resize events follow to
    // re-run alignment, and the single frame-scheduled pass is unreliable: WebKit resolves
    // the reveal for the focus asynchronously (a UI-process round trip) and cancels any
    // in-flight scroll the pass started when it lands, and layout reacting to the focus
    // change (e.g. a footer sized by `:focus-within` and the keyboard inset) settles only
    // after its transition, so the pass measures stale geometry. Re-align on an interval
    // until both settle; the alignment's scroll bookkeeping observes before re-issuing,
    // so passes that find the scroll on course are inert.
    const scheduleDelayedKeyboardRealign = () => {
      let remainingPasses = KEYBOARD_REALIGN_MAX_PASSES;
      const realign = () => {
        alignFocusedKeyboardTarget();
        remainingPasses -= 1;
        if (remainingPasses > 0) {
          keyboardRealignTimeout.start(KEYBOARD_REALIGN_INTERVAL, realign);
        }
      };
      keyboardRealignTimeout.start(KEYBOARD_REALIGN_INTERVAL, realign);
    };

    // A tap's compatibility mousedown moves focus before mouseup/click hit-test the same
    // point. Defer releasing the inset and slack so the target stays under the finger.
    const releaseFocusedKeyboardTarget = () => {
      focusedKeyboardTargetRef.current = null;
      keyboardVisualHeight = -1;
      keyboardRealignTimeout.clear();
      scheduleKeyboardFocusAlignment();
    };

    const captureFocusedKeyboardTarget = (eventTarget: EventTarget | null) => {
      if (nestedDrawerOpen) {
        return false;
      }

      // Resolve through the same path as taps so contentEditable hosts (and labelled
      // controls) are normalized identically for the focus and touch paths.
      const target = resolveKeyboardInputTarget(eventTarget);
      if (!target || !contains(rootElement, target)) {
        return false;
      }

      // A new field starts a fresh alignment; the scroll bookkeeping must not carry
      // over from the previous field's scroll.
      if (focusedKeyboardTargetRef.current !== target) {
        keyboardScrollElement = null;
      }
      focusedKeyboardTargetRef.current = target;
      return true;
    };

    const handleFocus = (event: FocusEvent) => {
      const target = focusedKeyboardTargetRef.current;
      // iOS 27 dispatches focus before recording the native focus options. Reapply
      // preventScroll here, before focusin, so keyboard-arrow navigation retains it.
      if (restorePreemptedFocus && target && target === getTarget(event)) {
        target.focus({ preventScroll: true });
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      // The programmatic transition is over once focus lands, which happens before
      // `.focus()` returns. Any later `focusout` is the consumer's own — an `onFocus`
      // handler that blurs or moves focus — and must be reconciled rather than
      // suppressed, so stop suppressing here instead of waiting for `.focus()` to return.
      programmaticKeyboardFocusRef.current = false;

      consumePreemptedFocus();

      if (!captureFocusedKeyboardTarget(getTarget(event))) {
        // Focus landed outside any drawer keyboard input. The `focusout` on the previous
        // field normally clears the tracked target, but the tap path suppresses that
        // `focusout` via `programmaticKeyboardFocusRef`, so a consumer `onFocus` handler that
        // redirects focus out of the drawer would otherwise leave a stale target holding its
        // inset, slack, and pending realign. Reconcile against the real focus here.
        // A handler that ends focus entirely emits no `focusin` to reconcile from; that case
        // is covered by clearing the suppression flag above so its `focusout` is handled.
        releaseFocusedKeyboardTarget();
        return;
      }

      // Covers every way focus can land with the keyboard already up: native moves (the
      // keyboard's previous/next arrows) and the tap path (which suppresses `focusout`
      // handling via the programmatic flag).
      if (getKeyboardViewport() != null) {
        scheduleDelayedKeyboardRealign();
      }

      scheduleKeyboardFocusAlignment();
    };

    const handleFocusOut = (event: FocusEvent) => {
      // The blur inside `focusKeyboardInputWithoutPageScroll` is followed synchronously by
      // a re-focus; handling it here would run the reveal against the off-screen geometry.
      if (programmaticKeyboardFocusRef.current) {
        return;
      }

      if (captureFocusedKeyboardTarget(event.relatedTarget)) {
        const target = focusedKeyboardTargetRef.current;
        const keyboardViewport = getKeyboardViewport();
        // The delayed realign passes are scheduled by the `focusin` that follows once
        // focus lands on the captured target.
        if (target && keyboardViewport) {
          preemptFocusReveal(target, keyboardViewport);
        }
        scheduleKeyboardFocusAlignment();
        return;
      }

      releaseFocusedKeyboardTarget();
    };

    const handleViewportUpdate = () => {
      if (focusedKeyboardTargetRef.current || captureFocusedKeyboardTarget(activeElement(doc))) {
        scheduleKeyboardFocusAlignment();
      }
    };

    const cleanupListeners: Array<() => void> = [];

    if (visualViewport) {
      cleanupListeners.push(
        addEventListener(visualViewport, 'resize', handleViewportUpdate),
        addEventListener(visualViewport, 'scroll', handleViewportUpdate),
        // Chrome can keep resizing the layout viewport after visual viewport events stop.
        addEventListener(win, 'resize', handleViewportUpdate),
      );
    }

    const handleWindowScroll = () => {
      if (restoreWindowScroll()) {
        // Recompute the keyboard inset once the page is back at rest; measurements taken
        // mid-reveal (a non-zero visual viewport offset) inflate it and push the popup up.
        scheduleKeyboardFocusAlignment();
      }
    };

    // Once the user puts a finger down they own the scroll position. Stop both the frame settle
    // loop, which can center after changing layout settles, and the delayed passes, which can't
    // distinguish a user scroll from a reveal scroll WebKit canceled. A later focus or viewport
    // change reschedules alignment if it's still needed.
    const cancelKeyboardRealignOnPointerDown = () => {
      // Preserve a pending cleanup when focus has already left the keyboard input.
      if (focusedKeyboardTargetRef.current) {
        keyboardFocusFrame.cancel();
      }
      keyboardRealignTimeout.clear();
      keyboardScrollElement = null;
    };

    cleanupListeners.push(
      addEventListener(doc, 'focus', handleFocus, true),
      addEventListener(doc, 'focusin', handleFocusIn, true),
      addEventListener(doc, 'focusout', handleFocusOut, true),
      addEventListener(win, 'scroll', handleWindowScroll),
      addEventListener(doc, 'pointerdown', cancelKeyboardRealignOnPointerDown, true),
    );

    if (captureFocusedKeyboardTarget(activeElement(doc))) {
      scheduleKeyboardFocusAlignment();
    }

    return () => {
      cleanupListeners.forEach((cleanup) => cleanup());
      consumePreemptedFocus();
      focusedKeyboardTargetRef.current = null;
      restoreKeyboardScrollAdjustment();
      keyboardFocusFrame.cancel();
      keyboardRealignTimeout.clear();
      getKeyboardViewportRef.current = null;
      smallViewportProbe?.remove();
      rootElement.style.removeProperty(DrawerViewportCssVars.keyboardInset);
    };
  }, [
    keyboardFocusFrame,
    keyboardRealignTimeout,
    modal,
    mounted,
    nestedDrawerOpen,
    open,
    restoreKeyboardScrollAdjustment,
    rootElement,
    scrollBehaviorRef,
    setKeyboardScrollSlack,
  ]);

  const onTouchStart = useStableCallback((event: React.TouchEvent<Element>) => {
    const touch = event.touches[0];
    const target = getTarget(event.nativeEvent);
    pendingKeyboardFocusMovedRef.current = false;
    keyboardTouchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      selection:
        target instanceof ownerWindow(event.currentTarget).HTMLTextAreaElement &&
        activeElement(target) === target
          ? [target.selectionStart, target.selectionEnd]
          : null,
    };
  });

  const onTouchMove = useStableCallback((event: TouchEvent) => {
    const touch = event.touches[0];
    const touchStart = keyboardTouchStartRef.current;

    if (!touch || !touchStart || pendingKeyboardFocusMovedRef.current) {
      return;
    }

    // Treat the gesture as a scroll/swipe (not a tap-to-focus) once the finger
    // moves past the threshold, so we don't open the keyboard on a drag.
    if (
      Math.abs(touch.clientX - touchStart.x) > INPUT_TAP_MOVE_THRESHOLD ||
      Math.abs(touch.clientY - touchStart.y) > INPUT_TAP_MOVE_THRESHOLD
    ) {
      pendingKeyboardFocusMovedRef.current = true;
    }
  });

  // Focuses the keyboard input under a tap synchronously, so iOS opens the software keyboard.
  function focusTappedKeyboardInput(event: React.TouchEvent<Element>) {
    const touchStart = keyboardTouchStartRef.current;
    if (
      !open ||
      !mounted ||
      nestedDrawerOpen ||
      !rootElement ||
      !touchStart ||
      pendingKeyboardFocusMovedRef.current
    ) {
      return;
    }

    const touch = event.changedTouches[0] ?? event.touches[0];
    const root = rootElement.getRootNode();
    const nativeEventTarget = getTarget(event.nativeEvent);
    const pointTarget = touch
      ? resolveKeyboardTouchTargetFromPoint(root, touch.clientX, touch.clientY)
      : null;

    // The lift point landed on another interactive/label element; let its native tap
    // through instead of stealing it for the touchstart input.
    if (pointTarget === KEYBOARD_TAP_BLOCKED) {
      return;
    }

    const keyboardTarget = touch && (pointTarget ?? resolveKeyboardTouchTarget(nativeEventTarget));

    if (
      !keyboardTarget ||
      !contains(rootElement, keyboardTarget.focusTarget) ||
      !contains(rootElement, keyboardTarget.clickTarget)
    ) {
      return;
    }

    const { clickTarget: keyboardClickTarget, focusTarget: keyboardFocusTarget } = keyboardTarget;
    const win = ownerWindow(keyboardFocusTarget);

    // While pinch-zoomed, keyboard alignment is suspended; let native behavior
    // handle focus and caret placement instead of blurring and re-focusing.
    if (win.visualViewport && win.visualViewport.scale !== 1) {
      return;
    }

    const alreadyFocused = activeElement(keyboardFocusTarget) === keyboardFocusTarget;
    // Already focused with the keyboard up: let the native tap through so it can
    // reposition the caret, rather than blurring and re-focusing the same input.
    // Android re-shows a dismissed keyboard on a native tap, so always let it through there.
    if (
      alreadyFocused &&
      (platform.os.android || !win.visualViewport || getKeyboardViewportRef.current?.() != null)
    ) {
      return;
    }

    // iOS only opens the software keyboard when focus happens synchronously
    // inside the touch gesture. The flag suppresses the `focusout` handling the
    // intermediate blur would otherwise trigger, so it doesn't measure the input
    // while its geometry is overridden off-screen. It is cleared by the
    // `focusin` that lands, so only that blur is suppressed; the `finally` is the
    // backstop for a target that never takes focus.
    event.preventDefault();
    // Use the tapped element so a label doesn't move its control's caret.
    const cleanupCaretPlacement =
      keyboardClickTarget instanceof win.HTMLTextAreaElement
        ? placeTextareaCaretOnFocus(
            keyboardClickTarget,
            touch,
            alreadyFocused,
            touchStart.selection,
          )
        : undefined;
    programmaticKeyboardFocusRef.current = true;
    try {
      focusKeyboardInputWithoutPageScroll(keyboardFocusTarget, alreadyFocused);
    } finally {
      cleanupCaretPlacement?.();
      programmaticKeyboardFocusRef.current = false;
    }
    // Preventing the touchend default also suppresses the compatibility mouse
    // events, including `click`; redispatch an untrusted replacement on the
    // original tap target so click handlers still run with the tap coordinates.
    dispatchKeyboardClick(keyboardClickTarget, touch);
    // Refocus the now-focused input without blurring or undoing a consumer's focus change:
    // - iOS 27 doesn't show the keyboard when focus moves to an input after the user
    //   dismissed it natively (e.g. by tapping the browser UI), leaving every tap dead; a
    //   refocus of the already-focused input brings it back.
    // - Label activation refocuses its control without preventScroll, and while the
    //   keyboard is opening WebKit replaces the pending focus options; this restores them.
    if (activeElement(keyboardFocusTarget) === keyboardFocusTarget) {
      keyboardFocusTarget.focus({ preventScroll: true });
    }
  }

  const onTouchEnd = useStableCallback((event: React.TouchEvent<Element>) => {
    focusTappedKeyboardInput(event);
    resetTouchTrackingState();
  });

  const contextValue = React.useMemo<DrawerVirtualKeyboardContextValue>(
    () => ({
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: resetTouchTrackingState,
    }),
    [onTouchEnd, onTouchMove, onTouchStart, resetTouchTrackingState],
  );

  return (
    <DrawerVirtualKeyboardContext.Provider value={contextValue}>
      {children}
    </DrawerVirtualKeyboardContext.Provider>
  );
}

export interface DrawerVirtualKeyboardProviderState {}

export interface DrawerVirtualKeyboardProviderProps {
  children?: React.ReactNode;
  /**
   * The scroll behavior used to keep the focused field visible above the software keyboard.
   * When reduced motion is preferred, `'smooth'` is treated as `'auto'`.
   * @default 'smooth'
   */
  scrollBehavior?: ScrollBehavior | undefined;
}

export namespace DrawerVirtualKeyboardProvider {
  export type State = DrawerVirtualKeyboardProviderState;
  export type Props = DrawerVirtualKeyboardProviderProps;
}

function isKeyboardInputElement(element: HTMLElement): boolean {
  if (element.isContentEditable) {
    return true;
  }

  const win = ownerWindow(element);

  if (
    element instanceof win.HTMLTextAreaElement ||
    (element instanceof win.HTMLInputElement && KEYBOARD_INPUT_TYPES.has(element.type))
  ) {
    // Disabled controls can't focus or open the keyboard, so tap-to-focus must skip them —
    // otherwise the dispatched click fires handlers a native tap on a disabled control never would.
    return !element.matches(':disabled');
  }

  return false;
}

function resolveKeyboardInputTarget(target: EventTarget | null): HTMLElement | null {
  if (!isHTMLElement(target)) {
    return null;
  }

  if (isKeyboardInputElement(target)) {
    return target.isContentEditable ? getContentEditableHost(target) : target;
  }

  const label = closest(target, 'label');
  const control = label?.control ?? null;

  return isHTMLElement(control) && isKeyboardInputElement(control) ? control : null;
}

function resolveKeyboardTouchTarget(target: EventTarget | null): KeyboardTouchTarget | null {
  if (!isHTMLElement(target)) {
    return null;
  }

  const focusTarget = resolveKeyboardInputTarget(target);
  if (!focusTarget) {
    return null;
  }

  return {
    focusTarget,
    clickTarget: target,
  };
}

// Inherited-editable descendants (no `contenteditable` attribute of their own) are not
// focusable, so focusing them is a no-op; resolve taps on them to the editing host.
function getContentEditableHost(element: HTMLElement): HTMLElement {
  let host = element;
  while (host.parentElement?.isContentEditable) {
    host = host.parentElement;
  }
  return host;
}

function resolveKeyboardTouchTargetFromPoint(
  root: Node,
  clientX: number,
  clientY: number,
): KeyboardTouchTarget | typeof KEYBOARD_TAP_BLOCKED | null {
  const exactTarget = getElementAtPoint(root, clientX, clientY);
  const exactKeyboardTarget = resolveKeyboardTouchTarget(exactTarget);
  if (exactKeyboardTarget) {
    return exactKeyboardTarget;
  }

  // Probing nearby points compensates for iOS retargeting taps while the page reacts
  // to the keyboard, but it must not steal a tap that lands on another interactive
  // element — that would suppress its click and focus a neighboring field instead.
  // `closest('label')` covers labels of non-keyboard controls (e.g. checkboxes).
  // Returning the blocked sentinel (rather than `null`) stops the caller from falling
  // back to the touchstart target, which would re-steal the very tap rejected here.
  if (isInteractiveElement(exactTarget) || closest(exactTarget, 'label') != null) {
    return KEYBOARD_TAP_BLOCKED;
  }

  for (const [offsetX, offsetY] of [
    [0, INPUT_TAP_HIT_SLOP],
    [0, -INPUT_TAP_HIT_SLOP],
    [INPUT_TAP_HIT_SLOP, 0],
    [-INPUT_TAP_HIT_SLOP, 0],
  ]) {
    const keyboardTarget = resolveKeyboardInputTarget(
      getElementAtPoint(root, clientX + offsetX, clientY + offsetY),
    );

    if (keyboardTarget) {
      return {
        focusTarget: keyboardTarget,
        clickTarget: keyboardTarget,
      };
    }
  }

  return null;
}

function dispatchKeyboardClick(target: HTMLElement, touch: Pick<Touch, 'clientX' | 'clientY'>) {
  const win = ownerWindow(target);
  const ClickEvent = win.PointerEvent ?? win.MouseEvent;

  target.dispatchEvent(
    new ClickEvent('click', {
      bubbles: true,
      cancelable: true,
      clientX: touch.clientX,
      clientY: touch.clientY,
      detail: 1,
      view: win,
    }),
  );
}

function animateKeyboardScroll(
  element: HTMLElement,
  scrollTop: number,
  scrollBehavior: ScrollBehavior,
) {
  const win = ownerWindow(element);
  const behavior =
    scrollBehavior === 'smooth' && win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      ? 'auto'
      : scrollBehavior;

  element.scrollTo({ top: scrollTop, behavior });
}

function placeTextareaCaretOnFocus(
  target: HTMLTextAreaElement,
  touch: Pick<Touch, 'clientX' | 'clientY'>,
  focused: boolean,
  previous: TextareaSelection,
) {
  const { value, selectionStart, selectionEnd } = target;
  // A long press can focus the textarea and select a word before touchend. Only collapse a
  // selection that was there before the touch.
  if (
    focused &&
    selectionStart !== selectionEnd &&
    (selectionStart !== previous?.[0] || selectionEnd !== previous[1])
  ) {
    return undefined;
  }

  const root = target.getRootNode();
  const shadowRoot = isShadowRoot(root) ? root : null;
  // WebKit reports line-relative offsets for text with line breaks. When the tap position
  // is unknown, use the previous selection end. Treat 0 as an untouched field and append.
  const position =
    platform.engine.webkit && value.includes('\n')
      ? null
      : ownerDocument(target).caretPositionFromPoint?.(touch.clientX, touch.clientY, {
          shadowRoots: shadowRoot ? [shadowRoot] : [],
        });
  const offset = position?.offsetNode === target ? position.offset : selectionEnd || value.length;

  // Set the caret during focus (doing it earlier focuses the field on iOS 18), before
  // document and React handlers. Focus moving within a shadow root never reaches the window.
  return addEventListener(
    shadowRoot ?? ownerWindow(target),
    'focus',
    (event) => {
      // The previous field's blur handler may have changed the text.
      if (event.target === target && target.value === value) {
        target.setSelectionRange(offset, offset);
      }
    },
    true,
  );
}

function focusKeyboardInputWithoutPageScroll(target: HTMLElement, wasFocused: boolean) {
  // iOS Safari can still scroll the page for transformed sheets even with preventScroll.
  // Move the input off-screen only for the synchronous focus call; `preventScroll`
  // suppresses the in-page ancestor scrolling that would otherwise chase the fake rect.
  const restoreStyles = overrideGeometryDuringFocus(target, -2000);
  try {
    if (wasFocused) {
      target.blur();
    }
    target.focus({ preventScroll: true });
  } finally {
    restoreStyles();
  }
}

// Overrides the painted geometry WebKit samples when an element gains focus. The rect is
// hidden (opacity) rather than detached so layout is unaffected; the caller must restore
// synchronously before the next paint.
function overrideGeometryDuringFocus(target: HTMLElement, translateY: number): () => void {
  const previousOpacity = target.style.opacity;
  const previousTransform = target.style.transform;
  const previousTransition = target.style.transition;

  target.style.transition = 'none';
  target.style.opacity = '0';
  target.style.transform = `translateY(${translateY}px)`;

  return () => {
    target.style.opacity = previousOpacity;
    target.style.transform = previousTransform;
    target.style.transition = previousTransition;
  };
}

function findKeyboardScrollTarget(target: HTMLElement, root: HTMLElement): HTMLElement | null {
  // Start at the parent: scrolling the focused field's own content (an overflowing
  // textarea is scrollable itself) can never move its box out from under the keyboard.
  // `getParentNode` crosses shadow boundaries so an input inside a shadow root still reaches
  // the drawer body scroller. Prefer an already-scrollable ancestor, then fall back to one
  // that only becomes scrollable once keyboard slack is added (overflow intent without
  // current overflow).
  const scrollStart = getParentNode(target);
  return (
    findScrollableTouchTarget(scrollStart, root, 'vertical') ??
    findScrollableTouchTarget(scrollStart, root, 'vertical', true)
  );
}
