'use client';
import type * as React from 'react';
import { contains } from '@base-ui/utils/shadowDom';
import { usePopupTree } from '../../utils/popups/tree/PopupTree';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import {
  useNavigationMenuRootContext,
  useNavigationMenuTreeContext,
} from '../root/NavigationMenuRootContext';

/**
 * Returns a blur handler for triggers and links that closes the menu when focus leaves it.
 */
export function useFocusOutClose() {
  const { setValue, popupElement, positionerElement, rootRef } = useNavigationMenuRootContext();
  const nodeId = useNavigationMenuTreeContext();
  const tree = usePopupTree();

  return function handleBlur(event: React.FocusEvent<HTMLElement>) {
    const relatedTarget = event.relatedTarget as HTMLElement | null;

    if (
      positionerElement &&
      popupElement &&
      !contains(popupElement, event.currentTarget) &&
      !contains(popupElement, relatedTarget) &&
      !contains(rootRef.current, relatedTarget) &&
      !tree?.descendantContains(nodeId, relatedTarget)
    ) {
      setValue(null, createChangeEventDetails(REASONS.focusOut, event.nativeEvent));
    }
  };
}
