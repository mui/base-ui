'use client';
import { isOverflowElement } from '@floating-ui/utils/dom';
import { addEventListener } from './addEventListener';
import { NOOP } from './empty';
import { platform } from './platform';
import { ownerDocument, ownerWindow } from './owner';
import { useIsoLayoutEffect } from './useIsoLayoutEffect';
import { Timeout } from './useTimeout';
import { AnimationFrame } from './useAnimationFrame';

type Styles = Partial<CSSStyleDeclaration>;

let lockCount = 0;
let restore: (() => void) | null = null;
const timeout = Timeout.create();

const HIDDEN_OVERFLOW = { overflowY: 'hidden', overflowX: 'hidden' };

// The viewport's overflow comes from <html> when it establishes its own scroll container, and
// propagates from <body> otherwise. An `overflow` style on the other element doesn't lock the page.
function getViewportScroller(html: HTMLElement, body: HTMLElement) {
  return isOverflowElement(html) ? html : body;
}

/**
 * Returns a function that sets the inline styles in `styles` back to their current values.
 */
function saveStyles({ style }: HTMLElement, styles: Styles) {
  const values: Styles = {};
  (Object.keys(styles) as Array<'width'>).forEach((property) => {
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
  if (lockCount === 0) {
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

  // On iOS, only hide the overflow. Before iOS 26.4, this doesn't lock the page while the browser's
  // toolbar is collapsed. Anything stronger must be researched extensively before being enabled to
  // ensure it doesn't cause the following issues:
  // - Textboxes must scroll into view when focused, nor cause a glitchy scroll animation.
  // - The navbar must not force itself into view and cause layout shift.
  // - Scroll containers must not flicker upon closing a popup when it has an exit animation.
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
    restore = saveStyles(scroller, HIDDEN_OVERFLOW);
    Object.assign(scroller.style, HIDDEN_OVERFLOW);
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
