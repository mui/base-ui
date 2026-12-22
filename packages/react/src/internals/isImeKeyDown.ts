/**
 * Safari fires `compositionend` before the keydown that ends a composition, so only the
 * key code identifies that one.
 */
export function isImeKeyDown(event: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
  return event.isComposing || event.keyCode === 229;
}
