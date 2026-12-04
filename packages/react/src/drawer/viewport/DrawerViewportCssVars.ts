/**
 * The software keyboard inset, measured from the bottom edge of the layout viewport.
 * Set by `<Drawer.VirtualKeyboardProvider>` once a field in the drawer takes focus, so use it with a fallback such as `var(--drawer-keyboard-inset, 0px)`.
 * @type {CSS length}
 */
export const keyboardInset = '--drawer-keyboard-inset';
