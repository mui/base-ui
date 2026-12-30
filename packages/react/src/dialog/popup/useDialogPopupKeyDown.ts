'use client';
import * as React from 'react';
import { closest } from '@base-ui/utils/shadowDom';
import { COMPOSITE_KEYS } from '../../internals/composite/composite';
import { COMPOSITE_ROOT_ATTRIBUTE } from '../../internals/composite/constants';
import { getNavigationKey } from '../../utils/popups/event';
import { MenuPositionerContext } from '../../menu/positioner/MenuPositionerContext';

export function useDialogPopupKeyDown() {
  const insideMenu = React.useContext(MenuPositionerContext) != null;

  return function onKeyDown(event: React.KeyboardEvent) {
    const key = getNavigationKey(event);
    if (!COMPOSITE_KEYS.has(key)) {
      return;
    }

    // Menus handle keys from portaled children. Composite roots only handle keys from their DOM,
    // and only menubars treat Ctrl+N and Ctrl+P as navigation keys.
    const selector =
      key === event.key
        ? `[${COMPOSITE_ROOT_ATTRIBUTE}]`
        : `[${COMPOSITE_ROOT_ATTRIBUTE}][role="menubar"]`;
    if (insideMenu || closest(event.currentTarget, selector)) {
      event.stopPropagation();
    }
  };
}
