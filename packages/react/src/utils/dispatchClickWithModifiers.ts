import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';

const pointerClickActivatesInput = new WeakMap<Window, boolean>();

function supportsPointerClickActivation(target: Element) {
  const win = ownerWindow(target);
  let supported = pointerClickActivatesInput.get(win);
  if (supported === undefined) {
    // Older Firefox accepts constructed PointerEvents but does not activate
    // checkboxes or radios with them. Probe a detached input once per realm.
    const input = ownerDocument(target).createElement('input');
    input.type = 'checkbox';
    input.dispatchEvent(new win.PointerEvent('click', { bubbles: true, cancelable: true }));
    supported = input.checked;
    pointerClickActivatesInput.set(win, supported);
  }
  return supported;
}

interface ModifierState {
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

/**
 * Dispatches a constructed click on the target so it carries the source event's
 * modifier state, which `click()` always reports as unpressed. Like `click()`,
 * the untrusted click still runs native activation behavior (form submission,
 * link navigation).
 * `detail` defaults to 0 and `pointerType` to `''` (the native convention for
 * keyboard-generated clicks). When the click represents a mouse gesture, pass
 * `detail: 1` and `pointerType: 'mouse'` so consumers don't classify it as a
 * keyboard activation.
 */
export function dispatchClickWithModifiers(
  target: Element,
  sourceEvent: ModifierState,
  {
    detail = 0,
    pointerType = '',
  }: { detail?: number | undefined; pointerType?: string | undefined } = {},
) {
  const win = ownerWindow(target);
  const isCheckableInput =
    target instanceof win.HTMLInputElement &&
    (target.type === 'checkbox' || target.type === 'radio');
  const ClickEvent =
    isCheckableInput && !supportsPointerClickActivation(target) ? win.MouseEvent : win.PointerEvent;

  target.dispatchEvent(
    new ClickEvent('click', {
      bubbles: true,
      cancelable: true,
      composed: true,
      detail,
      pointerType,
      shiftKey: sourceEvent.shiftKey,
      ctrlKey: sourceEvent.ctrlKey,
      altKey: sourceEvent.altKey,
      metaKey: sourceEvent.metaKey,
    }),
  );
}
