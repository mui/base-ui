/**
 * The software keyboard inset, measured from the bottom edge of the layout viewport.
 * It's set only inside `<Drawer.VirtualKeyboardProvider>` and can be unset, so read it with a fallback:
 * `var(--drawer-keyboard-inset, 0px)`.
 * @type {CSS length}
 */
export const keyboardInset = '--drawer-keyboard-inset';
