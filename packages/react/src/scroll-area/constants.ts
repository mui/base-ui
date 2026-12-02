import * as ScrollAreaViewportCssVars from './viewport/ScrollAreaViewportCssVars';

export const SCROLL_TIMEOUT = 500;
export const MIN_THUMB_SIZE = 16;

/**
 * The CSS variables `<ScrollArea.Viewport>` updates on every scroll, in the order
 * x-start, x-end, y-start, y-end.
 */
export const OVERFLOW_EDGE_VARS = [
  ScrollAreaViewportCssVars.scrollAreaOverflowXStart,
  ScrollAreaViewportCssVars.scrollAreaOverflowXEnd,
  ScrollAreaViewportCssVars.scrollAreaOverflowYStart,
  ScrollAreaViewportCssVars.scrollAreaOverflowYEnd,
];
