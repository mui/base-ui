'use client';
import { isOverflowElement } from '@floating-ui/utils/dom';
import { addEventListener } from './addEventListener';
import { NOOP } from './empty';
import { platform } from './platform';
import { ownerDocument, ownerWindow } from './owner';
import { useIsoLayoutEffect } from './useIsoLayoutEffect';
import { Timeout } from './useTimeout';
import { AnimationFrame } from './useAnimationFrame';

let lockCount = 0;
let restore: (() => void) | null = null;
const timeout = new Timeout();

const HIDDEN = { overflowX: 'hidden', overflowY: 'hidden' };

// The viewport's overflow comes from <html> when it establishes its own scroll container, and
// propagates from <body> otherwise. An `overflow` style on the other element doesn't lock the page.
function getViewportScroller(html: HTMLElement, body: HTMLElement) {
  return isOverflowElement(html) ? html : body;
}

function setStyles(element: HTMLElement, styles: Partial<CSSStyleDeclaration>) {
  const originalStyles: Partial<CSSStyleDeclaration> = {};
  (Object.keys(styles) as Array<'overflowX'>).forEach((key) => {
    originalStyles[key] = element.style[key];
  });
  Object.assign(element.style, styles);
  return () => {
    Object.assign(element.style, originalStyles);
  };
}

// On iOS, scroll locking does not work if the navbar is collapsed. Due to numerous
// side effects and bugs that arise on iOS, it must be researched extensively before
// being enabled to ensure it doesn't cause the following issues:
// - Textboxes must scroll into view when focused, nor cause a glitchy scroll animation.
// - The navbar must not force itself into view and cause layout shift.
// - Scroll containers must not flicker upon closing a popup when it has an exit animation.
function preventScroll(win: typeof window, html: HTMLElement, body: HTMLElement) {
  const hasInsetScrollbar = () => !platform.os.ios && win.innerWidth > html.clientWidth;
  const lockPage = () =>
    hasInsetScrollbar()
      ? preventInsetScroll(win, html, body)
      : setStyles(getViewportScroller(html, body), HIDDEN);

  if (!hasInsetScrollbar()) {
    return lockPage();
  }

  // Pinch-zoom in Safari causes a shift. Just don't lock scroll if there's any pinch-zoom.
  if (platform.engine.webkit && (win.visualViewport?.scale ?? 1) !== 1) {
    return NOOP;
  }

  // A resize can change which element scrolls and the sizes used below, so lock again.
  let unlock = lockPage();
  const frame = AnimationFrame.create();
  const unsubscribe = addEventListener(win, 'resize', () => {
    unlock();
    unlock = NOOP;
    frame.request(() => {
      unlock = lockPage();
    });
  });

  return () => {
    unsubscribe();
    frame.cancel();
    unlock();
  };
}

function preventInsetScroll(win: typeof window, html: HTMLElement, body: HTMLElement) {
  // Read first, as the page can wrap differently without its scrollbar, which moves its scroll
  // position.
  const position: ScrollToOptions = {
    top: html.scrollTop,
    left: html.scrollLeft,
    behavior: 'instant',
  };
  const scrollbarHeight = win.innerHeight - html.clientHeight;
  const { scrollbarGutter } = win.getComputedStyle(html);

  const restoreGutter = setStyles(html, {
    scrollbarGutter: scrollbarGutter?.includes('both-edges') ? scrollbarGutter : 'stable',
  });
  const scroller = getViewportScroller(html, body);
  // Read with the gutter, as it makes `100vw` narrower.
  const { offsetWidth } = scroller;
  const restoreOverflow = setStyles(scroller, HIDDEN);

  if (scroller.offsetWidth === offsetWidth) {
    return () => {
      restoreGutter();
      restoreOverflow();
    };
  }

  // The gutter has no effect in older Safari versions, nor on custom scrollbars where the system
  // ones are overlaid. Safari also gives it the width of the system scrollbar when a custom one is
  // narrower. Keep the scrollbars there, and scroll <body> to where the page was instead.
  restoreOverflow();

  const { marginTop, marginBottom } = win.getComputedStyle(body);
  const restoreHtml = setStyles(html, {
    overflowX: scrollbarHeight > 0 ? 'scroll' : 'hidden',
    overflowY: 'scroll',
  });
  const restoreBody = setStyles(body, {
    ...HIDDEN,
    position: 'relative',
    boxSizing: 'border-box',
    minHeight: '0',
    height: `calc(100dvh - ${marginTop} - ${marginBottom} - ${Math.max(0, scrollbarHeight)}px)`,
  });
  body.scrollTo(position);

  return () => {
    restoreBody();
    restoreHtml();
    restoreGutter();
    html.scrollTo(position);
  };
}

function lock(referenceElement: Element | null) {
  const doc = ownerDocument(referenceElement);
  const html = doc.documentElement;
  const body = doc.body;
  const win = ownerWindow(html);

  const isPageLocked = () =>
    /hidden|clip/.test(win.getComputedStyle(getViewportScroller(html, body)).overflowY);

  if (!isPageLocked()) {
    restore = preventScroll(win, html, body);
    return;
  }

  // The page is already locked, either by the site author or by a non-Base UI overlay that
  // hasn't cleaned up yet. Leave it alone and wait for the lock to clear before taking over,
  // otherwise we'd snapshot the locked state and restore it after our own lock is released.
  const observer = new win.MutationObserver(() => {
    if (!isPageLocked()) {
      observer.disconnect();
      restore = null;
      // The popup can close in the same task as the other lock clears.
      if (lockCount > 0) {
        lock(referenceElement);
      }
    }
  });

  // Watch every attribute: locks are applied through inline styles, classes, or attributes
  // paired with a stylesheet (`data-scroll-locked` in react-remove-scroll, for example).
  observer.observe(html, { attributes: true });
  observer.observe(body, { attributes: true });
  restore = () => observer.disconnect();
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

    // Deferred so that a popup that opens as another closes takes over its lock.
    function update() {
      timeout.start(0, () => {
        if (lockCount > 0 && !restore) {
          lock(referenceElement);
        } else if (lockCount === 0 && restore) {
          restore();
          restore = null;
        }
      });
    }

    lockCount += 1;
    update();

    return () => {
      lockCount -= 1;
      update();
    };
  }, [enabled, referenceElement]);
}
