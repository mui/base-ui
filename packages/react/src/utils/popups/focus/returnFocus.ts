import { getNodeName, isHTMLElement } from '@floating-ui/utils/dom';
import { ownerWindow } from '@base-ui/utils/owner';
import { platform } from '@base-ui/utils/platform';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { closest, getTarget } from '@base-ui/utils/shadowDom';
import { REASONS } from '../../../internals/reasons';
import type { CloseRequest } from './closeRequest';
import { isTypeableElement } from '../element';
import { isVirtualClick, isVirtualPointerEvent } from '../event';
import { isTabbable, tabbable } from './tabbable';

/*
 * The focus return policy of `FloatingFocusManager`: what a close meant, where focus goes and
 * whether it goes there. Plain functions over facts the caller samples; the caller schedules the
 * return and moves focus. The facts are only right if the caller keeps these React orderings:
 * - `FloatingPortal` renders its node after its children, so a same-commit deletion runs the
 *   manager's layout cleanup (which samples `ownedFocusAtClose`) before the DOM is detached;
 * - the `aria-hidden` (`markOthers`) effect is a layout effect, so its cleanup has run when the
 *   return is decided in the microtask after the close commit;
 * - the close's facts are snapshotted in the layout cleanup, before passive cleanups remove the
 *   listeners that track them.
 */

// How long the return waits after an outside press (`CloseIntent['settle']`).
/** One task. */
export const SETTLE_TASK = 1;
/** Until the press is released, then one task. */
export const SETTLE_RELEASE = 2;

export interface CloseIntent {
  /** `focusVisible` on return iff 'keyboard'. */
  type: InteractionType;
  /**
   * Focus was moved away by the user or a guard. Applies while focus is outside, or hasn't moved
   * since the request.
   */
  handoff: boolean;
  tab: boolean;
  /** Focus moved after the request was made. */
  moved: boolean;
  /** Hover-leave, sibling open, or an outside press without `preventScroll`: never return. */
  suppress: boolean;
  /**
   * An outside press closes before the press is done moving focus, so the return waits one task:
   * after the press is released (`SETTLE_RELEASE`) or right away (`SETTLE_TASK`).
   */
  settle: typeof SETTLE_TASK | typeof SETTLE_RELEASE | undefined;
}

/** What the manager knew when its popup opened. */
export interface ReturnFocusSession {
  reference: Element | null;
  /** The element focused before the popup opened. */
  before: Element | null;
  /** A programmatic open: `before` is preferred over `reference`. */
  preferBefore: boolean;
  /** False for a passive session (a hover-opened Popover): focus returns only from inside. */
  managed: boolean;
  /** The closest ancestor manager's return target once that one has closed (the parent link). */
  parent: { readonly current: (() => Element | null) | null } | null;
}

export type ReturnFocusValue = boolean | HTMLElement | null | void;

/** Focus the element with the options, or blur it when there are none. */
export type ReturnFocusAction = [element: HTMLElement, focusOptions?: FocusOptions] | null;

function isBody(element: Element | null) {
  return element != null && getNodeName(element) === 'body';
}

// On outside press, only return focus to the reference when the browser supports the
// `focus({ preventScroll })` option; without it, restoring focus scrolls the page.
// Chrome on Android and Samsung Internet still don't support `preventScroll`
// (https://issues.chromium.org/issues/41453122).
// Not cached: tests stub `HTMLElement.prototype.focus` per test to toggle support.
export function isPreventScrollSupported(doc: Document) {
  let supported = false;
  doc.createElement('div').focus({
    get preventScroll() {
      supported = true;
      return false;
    },
  });
  return supported;
}

function getEventType(event: Event, lastInteractionType?: InteractionType): InteractionType {
  const win = ownerWindow(getTarget(event));
  if (event instanceof win.KeyboardEvent) {
    return 'keyboard';
  }
  if (event instanceof win.FocusEvent) {
    // Focus events can be caused by a preceding pointer interaction (e.g., focusout on outside press).
    // Prefer the last known pointer type if provided, else treat as keyboard.
    return lastInteractionType || 'keyboard';
  }
  if ('pointerType' in event) {
    // A trusted click without a pointerType is keyboard/AT; only synthesized
    // clicks (e.g. a test harness) pair an empty pointerType with a click count.
    return (
      (event.pointerType as InteractionType) ||
      (isVirtualClick(event as PointerEvent) ? 'keyboard' : lastInteractionType || 'mouse')
    );
  }
  if ('touches' in event) {
    return 'touch';
  }
  if (event instanceof win.MouseEvent) {
    // Only a click without a click count can represent keyboard activation.
    return event.type === 'click'
      ? lastInteractionType || (event.detail === 0 ? 'keyboard' : 'mouse')
      : 'mouse';
  }
  return '';
}

/**
 * What the close meant for focus. `null` when the close made no request (a prop-driven close, or
 * a component-local one that doesn't dispatch): the defaults apply.
 *
 * @param interactionType The last pointer or keyboard interaction while open.
 * @param pressed Whether a pointer was pressed when the close committed.
 * @param preventScroll Whether `focus({ preventScroll })` is supported; probed only when needed.
 */
export function getCloseIntent(
  request: CloseRequest | undefined,
  interactionType: InteractionType,
  pressed: boolean,
  preventScroll: () => boolean,
): CloseIntent | null {
  if (!request) {
    return null;
  }
  const { event, reason, nested } = request;
  const tab = event.type === 'keydown' && (event as KeyboardEvent).key === 'Tab';
  const outsidePress = reason === REASONS.outsidePress;
  let settle: CloseIntent['settle'];
  if (outsidePress) {
    // An outside press closes before the press is done moving focus: a sloppy press before its
    // default focus, an intentional one before the pressed element's own click handlers. Only a
    // close made by the press itself (sloppy mouse `pointerdown`) has a release to wait for.
    // Touch closes on `touchend`/compatibility `mousedown`, after `pointerup`.
    settle = pressed && event.type === 'pointerdown' ? SETTLE_RELEASE : SETTLE_TASK;
  }
  return {
    type: getEventType(event, interactionType),
    // FFM's own focusout, a trigger guard, the portal's outside guard, or a submenu trigger:
    // focus already moved, and its destination wins even over an explicit `finalFocus`.
    handoff:
      (reason === REASONS.focusOut && event instanceof ownerWindow(getTarget(event)).FocusEvent) ||
      tab,
    tab,
    moved: !!request.moved,
    suppress:
      (reason === REASONS.triggerHover && event.type === 'mouseleave') ||
      // A sibling menu opened and its initial focus owns focus.
      (reason === REASONS.siblingOpen && !nested) ||
      (outsidePress &&
        !nested &&
        !isVirtualClick(event as MouseEvent) &&
        !isVirtualPointerEvent(event as PointerEvent) &&
        !preventScroll()),
    settle,
  };
}

// The focused-before history shared by every manager: the last resort of the return chain.
const LIST_LIMIT = 20;
let previouslyFocusedElements: WeakRef<Element>[] = [];

export function clearDisconnectedPreviouslyFocusedElements() {
  previouslyFocusedElements = previouslyFocusedElements.filter((entry) => {
    return entry.deref()?.isConnected;
  });
}

export function addPreviouslyFocusedElement(element: Element | null | undefined) {
  clearDisconnectedPreviouslyFocusedElements();
  if (element && !isBody(element)) {
    previouslyFocusedElements.push(new WeakRef(element));
    if (previouslyFocusedElements.length > LIST_LIMIT) {
      previouslyFocusedElements = previouslyFocusedElements.slice(-LIST_LIMIT);
    }
  }
}

// A return target must be focusable now: connected, and not inside a closing (inert) popup.
function isUsableReturnElement(element: Element | null | undefined): element is Element {
  return !!element?.isConnected && !closest(element, '[inert],[hidden]');
}

export function getPreviouslyFocusedElement(usableOnly?: boolean) {
  clearDisconnectedPreviouslyFocusedElements();
  for (let i = previouslyFocusedElements.length - 1; i >= 0; i -= 1) {
    const element = previouslyFocusedElements[i].deref();
    if (!usableOnly || isUsableReturnElement(element)) {
      return element;
    }
  }
  return undefined;
}

function getFirstTabbableElement(container: Element | null) {
  if (!container) {
    return null;
  }

  if (isTabbable(container)) {
    return container;
  }

  return tabbable(container)[0] || container;
}

/** Falls back from the resolved target to the session's default and then focus history. */
export function getReturnTarget(
  session: ReturnFocusSession,
  resolved: ReturnFocusValue,
): Element | null {
  if (resolved === undefined || resolved === false) {
    return null;
  }
  if (resolved !== true && isUsableReturnElement(resolved)) {
    return resolved;
  }

  const { reference, before, parent } = session;
  const referenceTarget = isUsableReturnElement(reference) ? reference : null;
  const beforeTarget = isUsableReturnElement(before) && !isBody(before) ? before : null;
  const target = session.preferBefore
    ? beforeTarget || referenceTarget
    : referenceTarget || beforeTarget;
  if (target) {
    return target;
  }
  // An ancestor that declined focus return also rules out a fallback from global history.
  if (parent?.current) {
    return parent.current();
  }
  if (!reference || (!parent && closest(reference, '[hidden],[inert]'))) {
    return getPreviouslyFocusedElement(true) ?? null;
  }
  return null;
}

/**
 * Decides what the return does once the close has committed and an outside press has settled.
 * The facts are positional to keep the call cheap; they are sampled when the return runs, except
 * those taken at the close.
 *
 * @param session What the manager knew when its popup opened.
 * @param intent What the close meant; `null` without a request.
 * @param returnFocus The `returnFocus` value when the popup closed.
 * @param explicit Whether `returnFocus` is an explicit consumer target.
 * @param activeEl The focused element.
 * @param ownsFocus Whether `activeEl` is in this popup's floating tree.
 * @param ownedFocusAtClose Whether focus was in the floating tree when the close committed,
 *   before a same-commit removal could drop it on the body.
 * @param open Whether the popup has opened again.
 * @param webkit Whether the engine is WebKit.
 */
export function getReturnFocusAction(
  session: ReturnFocusSession,
  intent: CloseIntent | null,
  returnFocus: ReturnFocusValue,
  explicit: boolean,
  activeEl: Element | null,
  ownsFocus: boolean,
  ownedFocusAtClose: boolean,
  open: boolean,
  webkit = platform.engine.webkit,
): ReturnFocusAction {
  // The popup reopened while an outside press settled: the new session owns focus.
  if (intent?.settle && open) {
    return null;
  }

  const atBody = isBody(activeEl);
  // A same-commit removal drops focus on body; the close's snapshot still knows it was ours.
  const inside = ownsFocus || (atBody && ownedFocusAtClose);
  // A virtual trigger can consume Tab without moving focus out of the closing popup.
  const handedOff =
    intent?.handoff && (intent.tab ? !atBody && !ownsFocus : !inside || !intent.moved);
  if (
    !intent?.suppress &&
    !handedOff &&
    (session.managed || inside) &&
    // A child whose focus already moved outside must leave its parent's return to the
    // parent. Resolving the parent's target here would claim it without focusing it.
    (inside || atBody || (!intent?.settle && (explicit || !session.parent?.current)))
  ) {
    // Only search for a tabbable descendant when the close can actually return focus.
    const target = getFirstTabbableElement(getReturnTarget(session, returnFocus));
    if (
      isHTMLElement(target) &&
      (explicit || target === activeEl || atBody || inside) &&
      // A new modal owns focus even before its initial focus runs. A reopened popup's
      // own outside hiding must not block its return.
      (open || !closest(target, '[aria-hidden="true"]'))
    ) {
      const options: FocusOptions = { preventScroll: true };
      if (intent?.type === 'keyboard') {
        options.focusVisible = true;
      }
      return [target, options];
    }
  }

  // Safari may randomly scroll to the bottom of the page if an input inside a popup has
  // focus when the popup unmounts from the DOM.
  if (webkit && inside && !open && isHTMLElement(activeEl) && isTypeableElement(activeEl)) {
    return [activeEl];
  }

  return null;
}
