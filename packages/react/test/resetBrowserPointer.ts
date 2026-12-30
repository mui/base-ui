import { isJSDOM } from '@base-ui/utils/testUtils';

interface Point {
  x: number;
  y: number;
}

// Captured because tests may have faked timers by the time of the call.
const requestFrame = globalThis.requestAnimationFrame;

let isParked = false;
let isParking = false;
let parkedAt: Point | null = null;

function trackPointer(event: PointerEvent | MouseEvent) {
  // Only the browser's own pointer produces trusted events.
  if (!event.isTrusted) {
    return;
  }
  if (isParking) {
    parkedAt = { x: event.clientX, y: event.clientY };
  } else if (event.clientX !== parkedAt?.x || event.clientY !== parkedAt.y) {
    // Events at the parked position come from layout changing under the resting pointer.
    isParked = false;
  }
}

if (!isJSDOM) {
  for (const type of ['pointerover', 'pointermove', 'mouseover', 'mousemove'] as const) {
    window.addEventListener(type, trackPointer, { capture: true });
  }
  // The center of the viewport moves away from the pointer.
  window.addEventListener('resize', () => {
    isParked = false;
  });
}

/**
 * Resets the Playwright/WebDriver pointer state that persists between browser tests by parking
 * the pointer at the center of the viewport.
 *
 * Call it before each test in files that open popups on hover. The pointer otherwise rests over
 * the top-left corner, where the first fixture element renders: headless Chromium on Linux (CI)
 * starts every page with the pointer at (0, 0), and the test iframe's body has no margin.
 * Chromium hovers whatever renders under the pointer on the next frame, with trusted events.
 *
 * Moving the pointer takes about 45 ms, so it is skipped while the pointer still rests where the
 * previous call in this file parked it. Waiting for a frame then keeps what the move also does:
 * starting the test right after a frame, so popups that move focus on the next one do it at a
 * predictable point.
 *
 * Call it before a file's first real browser input, too. On a busy machine, that `click` or `keyboard`
 * can otherwise be sent to the iframe of the previous file, and fail with "Frame was detached".
 */
export async function resetBrowserPointer() {
  if (isJSDOM) {
    return;
  }
  if (isParked) {
    await new Promise((resolve) => {
      requestFrame(resolve);
    });
    return;
  }

  const { userEvent } = await import('vitest/browser');
  isParking = true;
  try {
    await userEvent.unhover(document.body);
  } finally {
    isParking = false;
  }
  isParked = true;
}
