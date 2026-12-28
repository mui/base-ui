'use client';
import {
  getComputedStyle,
  getParentNode,
  isHTMLElement,
  isLastTraversableNode,
  isNode,
  isOverflowElement,
} from '@floating-ui/utils/dom';
import { addEventListener } from './addEventListener';
import { NOOP } from './empty';
import { mergeCleanups } from './mergeCleanups';
import { platform } from './platform';
import { ownerDocument, ownerWindow } from './owner';
import { activeElement, getTarget } from './shadowDom';
import { useIsoLayoutEffect } from './useIsoLayoutEffect';
import { Timeout } from './useTimeout';
import { AnimationFrame } from './useAnimationFrame';

let lockCount = 0;
let restore: (() => void) | null = null;
const timeout = Timeout.create();

const HIDDEN_OVERFLOW = { overflowY: 'hidden', overflowX: 'hidden' };
const AXIS_LOCK_SLOP = 6;

interface TouchWithType extends Touch {
  readonly touchType?: string | undefined;
}

function isStylusTouch(touch: Touch): boolean {
  return (touch as TouchWithType).touchType === 'stylus';
}

function isRangeInput(target: EventTarget | null): boolean {
  return (
    isHTMLElement(target) &&
    target.localName === 'input' &&
    (target as HTMLInputElement).type === 'range'
  );
}

function isTouchOnRangeInput(event: TouchEvent): boolean {
  const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
  if (path.length > 0) {
    return path.some(isRangeInput);
  }

  return isRangeInput(getTarget(event));
}

function hasActiveTextSelection(doc: Document): boolean {
  const activeEl = activeElement(doc);
  if (activeEl && (activeEl.localName === 'input' || activeEl.localName === 'textarea')) {
    const { selectionStart, selectionEnd } = activeEl as HTMLInputElement | HTMLTextAreaElement;
    if (selectionStart != null && selectionEnd != null && selectionStart < selectionEnd) {
      return true;
    }
  }

  const selection = doc.getSelection?.();
  return Boolean(selection && !selection.isCollapsed);
}

function isScrollableOverflow(overflow: string, allowAutoFallback: boolean): boolean {
  if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') {
    return true;
  }

  return allowAutoFallback && overflow !== 'hidden' && overflow !== 'clip';
}

function canElementScrollOnAxis(
  element: HTMLElement,
  axis: 'horizontal' | 'vertical',
  delta: number,
): boolean {
  const style = getComputedStyle(element);

  if (axis === 'vertical') {
    const isTextarea = element.localName === 'textarea';
    if (!isScrollableOverflow(style.overflowY, isTextarea)) {
      return false;
    }

    const maxScroll = element.scrollHeight - element.clientHeight;
    if (element.clientHeight <= 0 || maxScroll <= 0) {
      return false;
    }

    if (delta === 0) {
      return true;
    }

    const reversed = style.flexDirection === 'column-reverse' && style.display.includes('flex');
    const offset = reversed ? -element.scrollTop : element.scrollTop;
    const movingTowardEnd = reversed ? delta > 0 : delta < 0;
    return movingTowardEnd ? Math.ceil(offset) < maxScroll : offset > 0;
  }

  const isInput = element.localName === 'input';
  const isTextarea = element.localName === 'textarea';
  const canOverflowX = isInput
    ? style.overflowX !== 'hidden'
    : isScrollableOverflow(style.overflowX, isTextarea);
  if (!canOverflowX) {
    return false;
  }

  const maxScroll = element.scrollWidth - element.clientWidth;
  if (element.clientWidth <= 0 || maxScroll <= 0) {
    return false;
  }

  if (delta === 0) {
    return true;
  }

  const reversed = style.flexDirection === 'row-reverse' && style.display.includes('flex');
  const originOnRight = (style.direction === 'rtl') !== reversed;
  const offset = originOnRight ? -element.scrollLeft : element.scrollLeft;
  const movingTowardEnd = originOnRight ? delta > 0 : delta < 0;
  return movingTowardEnd ? Math.ceil(offset) < maxScroll : offset > 0;
}

function canAnyAncestorScroll(
  target: EventTarget | null,
  axis: 'horizontal' | 'vertical',
  delta: number,
): boolean {
  let node: Node | null = isNode(target) ? target : null;

  while (node && !isLastTraversableNode(node)) {
    if (isHTMLElement(node) && canElementScrollOnAxis(node, axis, delta)) {
      return true;
    }
    const parent = getParentNode(node);
    if (parent === node) {
      break;
    }
    node = parent;
  }

  return false;
}

function preventTouchScroll(doc: Document, win: typeof window) {
  // Set by a pen `pointerdown` until that pointer ends or its compatibility `touchstart` arrives,
  // so Apple Pencil taps and gestures are never intercepted.
  let ignoreNextTouchStartFromPen = false;
  let activeGesture: {
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    ignored: boolean;
  } | null = null;

  function handlePointerDown(event: PointerEvent) {
    ignoreNextTouchStartFromPen = event.pointerType === 'pen';
  }

  function handlePointerEnd() {
    ignoreNextTouchStartFromPen = false;
  }

  function handleTouchStart(event: TouchEvent) {
    if (ignoreNextTouchStartFromPen) {
      ignoreNextTouchStartFromPen = false;
      activeGesture = { startX: 0, startY: 0, lastX: 0, lastY: 0, ignored: true };
      return;
    }

    const touch = event.touches[0];
    if (
      event.touches.length !== 1 ||
      !touch ||
      isStylusTouch(touch) ||
      isTouchOnRangeInput(event)
    ) {
      activeGesture = { startX: 0, startY: 0, lastX: 0, lastY: 0, ignored: true };
      return;
    }

    activeGesture = {
      startX: touch.clientX,
      startY: touch.clientY,
      lastX: touch.clientX,
      lastY: touch.clientY,
      ignored: false,
    };
  }

  function handleTouchMove(event: TouchEvent) {
    if (event.defaultPrevented || !event.cancelable) {
      return;
    }

    if ((win.visualViewport?.scale ?? 1) !== 1) {
      return;
    }

    if (event.touches.length !== 1) {
      if (activeGesture) {
        activeGesture.ignored = true;
      }
      return;
    }

    const touch = event.touches[0];
    if (!touch || isStylusTouch(touch) || isTouchOnRangeInput(event)) {
      if (activeGesture) {
        activeGesture.ignored = true;
      }
      return;
    }

    if (activeGesture?.ignored) {
      return;
    }

    if (hasActiveTextSelection(doc)) {
      return;
    }

    const target = getTarget(event);

    if (!activeGesture) {
      // Touch started before the lock engaged or without a preceding `touchstart`.
      // Only prevent immediately when no ancestor can scroll on either axis.
      activeGesture = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastY: touch.clientY,
        ignored: false,
      };
      if (
        !canAnyAncestorScroll(target, 'vertical', 0) &&
        !canAnyAncestorScroll(target, 'horizontal', 0)
      ) {
        event.preventDefault();
      }
      return;
    }

    const deltaX = touch.clientX - activeGesture.lastX;
    const deltaY = touch.clientY - activeGesture.lastY;
    activeGesture.lastX = touch.clientX;
    activeGesture.lastY = touch.clientY;

    // Ignore stationary touchmoves (e.g. force/tilt updates during a tap).
    if (deltaX === 0 && deltaY === 0) {
      return;
    }

    const isHorizontal = Math.abs(deltaX) > Math.abs(deltaY);
    const primaryAxis = isHorizontal ? 'horizontal' : 'vertical';
    const primaryDelta = isHorizontal ? deltaX : deltaY;

    if (canAnyAncestorScroll(target, primaryAxis, primaryDelta)) {
      return;
    }

    // If a cross-axis scroll container exists under the finger and total travel hasn't crossed
    // the axis-lock slop yet, leave the move alone: on iOS, preventing the first cancelable
    // touchmove cancels native scrolling for the entire gesture.
    const totalX = Math.abs(touch.clientX - activeGesture.startX);
    const totalY = Math.abs(touch.clientY - activeGesture.startY);
    if (totalX < AXIS_LOCK_SLOP && totalY < AXIS_LOCK_SLOP) {
      const crossAxis = isHorizontal ? 'vertical' : 'horizontal';
      if (canAnyAncestorScroll(target, crossAxis, 0)) {
        return;
      }
    }

    event.preventDefault();
  }

  function handleTouchEnd(event: TouchEvent) {
    if (event.touches.length === 0) {
      activeGesture = null;
    }
  }

  const unsubscribers = [
    addEventListener(doc, 'pointerdown', handlePointerDown, { passive: true, capture: true }),
    addEventListener(doc, 'pointerup', handlePointerEnd, { passive: true, capture: true }),
    addEventListener(doc, 'pointercancel', handlePointerEnd, { passive: true, capture: true }),
    addEventListener(doc, 'touchstart', handleTouchStart, { passive: true, capture: true }),
    addEventListener(doc, 'touchmove', handleTouchMove, { passive: false }),
    addEventListener(doc, 'touchend', handleTouchEnd, { passive: true, capture: true }),
    addEventListener(doc, 'touchcancel', handleTouchEnd, { passive: true, capture: true }),
  ];

  return () => {
    // Sometimes this cleanup can run after test teardown because it is called
    // in a `setTimeout(fn, 0)`. Guard the returned cleanup to avoid calling
    // `removeEventListener` when it is no longer available in tests.
    if (typeof doc.removeEventListener === 'function') {
      for (let i = 0; i < unsubscribers.length; i += 1) {
        unsubscribers[i]();
      }
    }
  };
}

// The viewport's overflow comes from <html> when it establishes its own scroll container, and
// propagates from <body> otherwise. An `overflow` style on the other element doesn't lock the page.
function getViewportScroller(html: HTMLElement, body: HTMLElement) {
  return isOverflowElement(html) ? html : body;
}

/**
 * Returns a function that sets the inline styles in `styles` back to their current values.
 */
function saveStyles<Property extends keyof CSSStyleDeclaration>(
  { style }: HTMLElement,
  styles: Pick<CSSStyleDeclaration, Property>,
) {
  const values = {} as typeof styles;

  (Object.keys(styles) as Property[]).forEach((property) => {
    values[property] = style[property];
  });

  return () => {
    Object.assign(style, values);
  };
}

function supportsStableScrollbarGutter(html: HTMLElement, scroller: HTMLElement) {
  if (typeof CSS === 'undefined' || !CSS.supports?.('scrollbar-gutter', 'stable')) {
    return false;
  }

  const { scrollbarGutter } = html.style;
  const { overflowY } = scroller.style;

  html.style.scrollbarGutter = 'stable';

  scroller.style.overflowY = 'scroll';
  const width = scroller.offsetWidth;

  scroller.style.overflowY = 'hidden';
  const isStable = scroller.offsetWidth === width;

  scroller.style.overflowY = overflowY;
  html.style.scrollbarGutter = scrollbarGutter;

  return isStable;
}

function preventScrollInsetScrollbars(win: typeof window, html: HTMLElement, body: HTMLElement) {
  // Pinch-zoom in Safari causes a shift. Just don't lock scroll if there's any pinch-zoom.
  if (platform.engine.webkit && (win.visualViewport?.scale ?? 1) !== 1) {
    return NOOP;
  }

  function lockScroll() {
    /* DOM reads: */

    const htmlStyles = win.getComputedStyle(html);
    const bodyStyles = win.getComputedStyle(body);

    const { scrollTop, scrollLeft } = html;
    const { scrollBehavior } = html.style;

    // Values can be negative in Firefox
    const scrollbarWidth = Math.max(0, win.innerWidth - body.clientWidth);
    const scrollbarHeight = Math.max(0, win.innerHeight - body.clientHeight);

    // Avoid shift due to the default <body> margin. This does cause elements to be clipped
    // with whitespace. Warn if <body> has margins?
    const marginY = parseFloat(bodyStyles.marginTop) + parseFloat(bodyStyles.marginBottom);
    const marginX = parseFloat(bodyStyles.marginLeft) + parseFloat(bodyStyles.marginRight);

    const htmlLock = {
      scrollbarGutter: htmlStyles.scrollbarGutter?.includes('both-edges')
        ? 'stable both-edges'
        : 'stable',
      overflowY:
        html.scrollHeight > html.clientHeight ||
        htmlStyles.overflowY === 'scroll' ||
        bodyStyles.overflowY === 'scroll'
          ? 'scroll'
          : 'hidden',
      overflowX:
        html.scrollWidth > html.clientWidth ||
        htmlStyles.overflowX === 'scroll' ||
        bodyStyles.overflowX === 'scroll'
          ? 'scroll'
          : 'hidden',
    };

    const bodyLock = {
      position: 'relative',
      height:
        marginY || scrollbarHeight ? `calc(100dvh - ${marginY + scrollbarHeight}px)` : '100dvh',
      width: marginX || scrollbarWidth ? `calc(100vw - ${marginX + scrollbarWidth}px)` : '100vw',
      boxSizing: 'border-box',
      ...HIDDEN_OVERFLOW,
      scrollBehavior: 'unset',
    };

    const restoreHtml = saveStyles(html, htmlLock);
    const restoreBody = saveStyles(body, bodyLock);

    const scroller = getViewportScroller(html, body);
    const updateGutterOnly = supportsStableScrollbarGutter(html, scroller);

    /*
     * DOM writes:
     * Do not read the DOM past this point!
     */

    if (updateGutterOnly) {
      html.style.scrollbarGutter = htmlLock.scrollbarGutter;
      Object.assign(scroller.style, HIDDEN_OVERFLOW);
    } else {
      Object.assign(html.style, htmlLock);
      Object.assign(body.style, bodyLock);

      body.scrollTop = scrollTop;
      body.scrollLeft = scrollLeft;

      html.setAttribute('data-base-ui-scroll-locked', '');
      html.style.scrollBehavior = 'unset';
    }

    return () => {
      restoreHtml();
      restoreBody();

      if (!updateGutterOnly) {
        html.scrollTop = scrollTop;
        html.scrollLeft = scrollLeft;

        html.removeAttribute('data-base-ui-scroll-locked');
        html.style.scrollBehavior = scrollBehavior;
      }
    };
  }

  let unlockScroll = lockScroll();

  const resizeFrame = AnimationFrame.create();
  const unsubscribeResize = addEventListener(win, 'resize', () => {
    unlockScroll();

    resizeFrame.request(() => {
      unlockScroll = lockScroll();
    });
  });

  return () => {
    resizeFrame.cancel();
    unlockScroll();

    // Sometimes this cleanup can run after test teardown because it is called
    // in a `setTimeout(fn, 0)`. Guard the returned cleanup to avoid calling
    // `removeEventListener` when it is no longer available in tests.
    if (typeof win.removeEventListener === 'function') {
      unsubscribeResize();
    }
  };
}

function lock(referenceElement: Element | null) {
  // Applying a lock can run code that replaces its owner, which schedules another one.
  if (lockCount === 0 || restore) {
    return;
  }

  const doc = ownerDocument(referenceElement);
  const html = doc.documentElement;
  const body = doc.body;
  const win = ownerWindow(html);

  const isPageScrollLocked = () =>
    /hidden|clip/.test(win.getComputedStyle(getViewportScroller(html, body)).overflowY);

  // The page is already locked, either by the site author or by a non-Base UI overlay that
  // hasn't cleaned up yet. Leave it alone and wait for the lock to clear before taking over,
  // otherwise we'd snapshot the locked state and restore it after our own lock is released.
  if (isPageScrollLocked()) {
    const observer = new win.MutationObserver(() => {
      if (!isPageScrollLocked()) {
        observer.disconnect();
        restore = null;
        lock(referenceElement);
      }
    });

    // Watch every attribute: locks are applied through inline styles, classes, or attributes
    // paired with a stylesheet (`data-scroll-locked` in react-remove-scroll, for example).
    const options: MutationObserverInit = { attributes: true };

    observer.observe(html, options);
    observer.observe(body, options);

    restore = () => observer.disconnect();

    return;
  }

  // On iOS, hiding the overflow alone does not stop touch pans while the visual viewport is
  // smaller than the layout viewport (for example, when the software keyboard is open — WebKit
  // bugs 240860 & 332417) or before iOS 26.4 while the browser toolbar is collapsed.
  // Pair the overflow lock with a non-passive `touchmove` guard that cancels drags when nothing
  // under the finger can scroll.
  if (
    platform.os.ios ||
    typeof document === 'undefined' ||
    ownerWindow(doc).innerWidth <= html.clientWidth
  ) {
    // If an `overflow` style is present on <html>, we need to lock it, because a lock on <body>
    // won't have any effect.
    // But if <body> has an `overflow` style (like `overflow-x: hidden`), we need to lock it
    // instead, as sticky elements shift otherwise.
    const scroller = getViewportScroller(html, body);

    const restoreStyles = saveStyles(scroller, HIDDEN_OVERFLOW);
    Object.assign(scroller.style, HIDDEN_OVERFLOW);
    restore = platform.os.ios
      ? mergeCleanups(restoreStyles, preventTouchScroll(doc, win))
      : restoreStyles;
  } else {
    restore = preventScrollInsetScrollbars(win, html, body);
  }
}

function unlock() {
  if (lockCount === 0 && restore) {
    restore();
    restore = null;
  }
}

function release() {
  lockCount -= 1;

  if (lockCount === 0 && restore) {
    timeout.start(0, unlock);
  }
}

/**
 * Locks the scroll of the document when enabled.
 *
 * @param enabled - Whether to enable the scroll lock.
 * @param referenceElement - Element to use as a reference for lock calculations.
 */
export function useScrollLock(enabled: boolean = true, referenceElement: Element | null = null) {
  useIsoLayoutEffect(() => {
    if (!enabled) {
      return undefined;
    }

    lockCount += 1;

    if (lockCount === 1 && !restore) {
      timeout.start(0, () => lock(referenceElement));
    }

    return release;
  }, [enabled, referenceElement]);
}
