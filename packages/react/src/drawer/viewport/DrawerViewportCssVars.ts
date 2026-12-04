/**
 * The software keyboard inset, measured from the bottom edge of the layout viewport.
 * Set only inside `<Drawer.VirtualKeyboardProvider>`, and not at all times, so read it with a fallback:
 * `var(--drawer-keyboard-inset, 0px)`.
 * @type {CSS length}
 */
export const keyboardInset = '--drawer-keyboard-inset';
