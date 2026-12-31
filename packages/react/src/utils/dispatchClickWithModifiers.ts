import { ownerWindow } from '@base-ui/utils/owner';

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
 * Like `click()`, it does nothing on a disabled form control.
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
  if (target.matches(':disabled')) {
    return;
  }

  const event = new (ownerWindow(target).MouseEvent)('click', {
    bubbles: true,
    cancelable: true,
    composed: true,
    detail,
    shiftKey: sourceEvent.shiftKey,
    ctrlKey: sourceEvent.ctrlKey,
    altKey: sourceEvent.altKey,
    metaKey: sourceEvent.metaKey,
  });

  // Firefox 128 and below don't run native activation for a constructed `PointerEvent` click.
  target.dispatchEvent(Object.assign(event, { pointerType }));
}
