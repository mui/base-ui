/**
 * The software keyboard inset, measured from the bottom edge of the layout viewport.
 * Use it with a fallback, such as `var(--drawer-keyboard-inset, 0px)`, since it's unset until
 * a field is focused in a drawer wrapped in `<Drawer.VirtualKeyboardProvider>`.
 * @type {CSS length}
 */
export const keyboardInset = '--drawer-keyboard-inset';
