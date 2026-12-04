/**
 * The virtual keyboard inset, measured from the bottom edge of the layout viewport.
 * Set by `<Drawer.VirtualKeyboardProvider>` once a field in the drawer receives focus, so read it with a fallback such as `var(--drawer-keyboard-inset, 0px)`.
 * @type {CSS length}
 */
export const keyboardInset = '--drawer-keyboard-inset';
