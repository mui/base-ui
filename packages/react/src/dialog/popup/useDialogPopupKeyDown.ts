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
    // Menus handle keys from portaled children. Composite roots only handle keys from their DOM.
    if (
      COMPOSITE_KEYS.has(getNavigationKey(event)) &&
      (insideMenu || closest(event.currentTarget, `[${COMPOSITE_ROOT_ATTRIBUTE}]`))
    ) {
      event.stopPropagation();
    }
  };
}
