import * as DrawerBackdropCssVars from '../backdrop/DrawerBackdropCssVars';
import * as DrawerPopupCssVars from '../popup/DrawerPopupCssVars';

/**
 * Writes the swipe progress to an element that animates with the drawer. The height is removed
 * when it is `0`.
 */
export function setSwipeProgressStyles(
  element: HTMLElement | null,
  swipeProgress: number,
  frontmostHeight: number,
) {
  element?.style.setProperty(DrawerBackdropCssVars.swipeProgress, `${swipeProgress}`);
  element?.style.setProperty(
    DrawerPopupCssVars.height,
    frontmostHeight > 0 ? `${frontmostHeight}px` : '',
  );
}
