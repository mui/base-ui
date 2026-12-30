import type * as React from 'react';
import { closest } from '@base-ui/utils/shadowDom';
import { COMPOSITE_KEYS } from '../../internals/composite/composite';
import { COMPOSITE_ROOT_ATTRIBUTE } from '../../internals/composite/constants';

export function handleDialogPopupKeyDown(event: React.KeyboardEvent) {
  // Composite roots only handle keys from their DOM.
  if (
    COMPOSITE_KEYS.has(event.key) &&
    closest(event.currentTarget, `[${COMPOSITE_ROOT_ATTRIBUTE}]`)
  ) {
    event.stopPropagation();
  }
}
