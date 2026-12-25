import { createEvent, fireEvent } from '@mui/internal-test-utils';

type Contact = Pick<Touch, 'identifier' | 'clientX' | 'clientY'> & { target?: EventTarget };

interface TouchLists {
  // Supply both lists when only some contacts change.
  touches?: Contact[];
  changedTouches?: Contact[];
}

// Firefox may fall back to Event and WebKit can expose a non-constructible Touch.
export function fireTouch(
  target: Node,
  type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
  init: Contact | TouchLists,
  { cancelable = type !== 'touchcancel' }: { cancelable?: boolean } = {},
) {
  const ended = type === 'touchend' || type === 'touchcancel';
  const lists = 'identifier' in init ? { changedTouches: [init] } : init;
  const changed = lists.changedTouches ?? lists.touches ?? [];
  const active = lists.touches ?? (ended ? [] : changed);
  const withTarget = (point: Contact) => ({ target, ...point });
  const touches = active.map(withTarget);
  const event = new Event(type, {
    bubbles: true,
    cancelable,
    composed: true,
  });
  return fireEvent(
    target,
    Object.assign(event, {
      touches,
      targetTouches: touches.filter((point) => point.target === target),
      changedTouches: changed.map(withTarget),
    }),
  );
}

// Testing Library's hover reports zero movement, which WebKit treats as a list
// scrolling under a stationary pointer. Keep the boundary events and model movement too.
export async function hoverItem(user: { hover(element: Element): Promise<void> }, item: Element) {
  await user.hover(item);
  fireEvent.pointerMove(item, { pointerType: 'mouse', movementX: 1 });
  fireEvent.mouseMove(item, { movementX: 1 });
}

export function enterWithMouse(element: HTMLElement, init?: MouseEventInit) {
  fireEvent.pointerEnter(element, { pointerType: 'mouse', ...init });
  fireEvent.mouseEnter(element, init);
  fireEvent.mouseMove(element, init);
}

export function moveMouse(from: HTMLElement, to: HTMLElement) {
  fireEvent.pointerLeave(from, {
    pointerType: 'mouse',
    relatedTarget: to,
  });
  fireEvent.mouseLeave(from, { relatedTarget: to });
  fireEvent.pointerEnter(to, {
    pointerType: 'mouse',
    relatedTarget: from,
  });
  fireEvent.mouseEnter(to, { relatedTarget: from });
  fireEvent.mouseMove(to);
}

// `timeStamp` is required: omitting it would leave the event stamped off the runner's real clock,
// which is the exact dependency these helpers exist to remove, and would do so silently.
type PointerInit = PointerEventInit & { timeStamp: number };

function firePointerEvent(
  type: 'pointerDown' | 'pointerMove' | 'pointerUp',
  element: Element,
  init: PointerInit,
) {
  const { timeStamp, ...eventInit } = init;

  if (!(timeStamp > 0)) {
    // React's synthetic event reads `event.timeStamp || Date.now()`, so a falsy stamp reaches
    // handlers as wall-clock time. `getValidTimeStamp` in `useSwipeDismiss` also rejects anything
    // <= 0, so a zero stamp can never express "time zero" — it only reintroduces the real-clock
    // dependency this helper exists to remove.
    throw new Error(`firePointer: timeStamp must be greater than 0, received ${timeStamp}.`);
  }

  const event = createEvent[type](element, eventInit);

  // `timeStamp` is read-only and not part of `PointerEventInit`, so passing it through `fireEvent`
  // drops it silently: jsdom then stamps the event off the (faked) clock, while real browsers stamp
  // it off the real monotonic clock. Velocity-sensitive logic would otherwise read whatever
  // wall-clock gap the runner happened to leave between calls, which differs from run to run.
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });

  return fireEvent(element, event);
}

/**
 * Fires pointer events that honor the `timeStamp` given to them, so that tests asserting on
 * gesture velocity describe a fixed timeline instead of inheriting the runner's real timing.
 */
export const firePointer = {
  down: (element: Element, init: PointerInit) => firePointerEvent('pointerDown', element, init),
  move: (element: Element, init: PointerInit) => firePointerEvent('pointerMove', element, init),
  up: (element: Element, init: PointerInit) => firePointerEvent('pointerUp', element, init),
};

/**
 * Presses an element the way a touch screen does before the click: a touch `pointerdown`
 * followed by the compatibility `mousedown`.
 */
export function pressWithTouch(element: HTMLElement) {
  fireEvent.pointerDown(element, { pointerType: 'touch' });
  fireEvent.mouseDown(element);
}

/**
 * Taps an element the way a touch screen does: touch pointer and touch events, then the
 * compatibility mouse events and the click.
 */
export function tapWithTouch(element: Element) {
  fireEvent.pointerDown(element, { pointerType: 'touch' });
  const point = { identifier: 0, clientX: 0, clientY: 0 };
  fireTouch(element, 'touchstart', { touches: [point] });
  fireEvent.pointerUp(element, { pointerType: 'touch' });
  fireTouch(element, 'touchend', { changedTouches: [point] });
  fireEvent.mouseDown(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element, { detail: 1 });
}

/**
 * Presses an element the way Chrome performs a screen reader activation (TalkBack, VoiceOver,
 * NVDA): a zero-pressure 1x1 mouse press with no buttons, followed by a `detail: 0` click.
 */
export function pressWithScreenReader(element: Element) {
  const pointerInit = { pointerType: 'mouse', width: 1, height: 1, pressure: 0 };
  fireEvent.pointerDown(element, { ...pointerInit, detail: 0, buttons: 0 });
  fireEvent.mouseDown(element, { detail: 0 });
  fireEvent.pointerUp(element, pointerInit);
  fireEvent.mouseUp(element, { detail: 0 });
  fireEvent.click(element, { detail: 0 });
}
