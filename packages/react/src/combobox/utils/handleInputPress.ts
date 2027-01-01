import { isElement } from '@floating-ui/utils/dom';
import type * as React from 'react';
import { contains, getTarget } from '@base-ui/utils/shadowDom';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { isInteractiveElement } from '../../utils/popups/element';
import type { ComboboxStore } from '../store';

export function handleInputPress(
  event: React.MouseEvent<HTMLElement> & { baseUIHandlerPrevented?: boolean | undefined },
  store: ComboboxStore,
  disabled: boolean,
  shouldIgnoreTarget?: ((target: Element | null) => boolean) | undefined,
) {
  if (event.baseUIHandlerPrevented) {
    return;
  }

  const target = getTarget(event.nativeEvent);
  const targetElement = isElement(target) ? target : null;

  if (targetElement && !contains(event.currentTarget, targetElement)) {
    return;
  }

  if (
    targetElement !== event.currentTarget &&
    (shouldIgnoreTarget?.(targetElement) ||
      isInteractiveElement(targetElement, event.currentTarget))
  ) {
    return;
  }

  event.preventDefault();

  if (disabled || event.button !== 0) {
    return;
  }

  store.context.inputRef.current?.focus();

  if (store.state.openOnInputClick) {
    store.setOpen(true, createChangeEventDetails(REASONS.inputPress, event.nativeEvent));
  }
}
