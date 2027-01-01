import type { Dimensions } from '@floating-ui/utils';
import * as NavigationMenuPopupCssVars from '../popup/NavigationMenuPopupCssVars';
import * as NavigationMenuPositionerCssVars from '../positioner/NavigationMenuPositionerCssVars';

export function setPopupSize(popup: HTMLElement, { width, height }: Dimensions) {
  popup.style.setProperty(NavigationMenuPopupCssVars.popupWidth, `${width}px`);
  popup.style.setProperty(NavigationMenuPopupCssVars.popupHeight, `${height}px`);
}

export function setPositionerSize(positioner: HTMLElement, { width, height }: Dimensions) {
  positioner.style.setProperty(NavigationMenuPositionerCssVars.positionerWidth, `${width}px`);
  positioner.style.setProperty(NavigationMenuPositionerCssVars.positionerHeight, `${height}px`);
}

export function setSharedFixedSize(popup: HTMLElement, positioner: HTMLElement, size: Dimensions) {
  setPopupSize(popup, size);
  setPositionerSize(positioner, size);
}
