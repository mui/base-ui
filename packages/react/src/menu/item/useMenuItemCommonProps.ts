'use client';
import type * as React from 'react';
import { platform } from '@base-ui/utils/platform';
import type { HTMLProps } from '../../internals/types';
import { REASONS } from '../../internals/reasons';
import { useContextMenuRootContext } from '../../context-menu/root/ContextMenuRootContext';
import { useMenuRootContext } from '../root/MenuRootContext';
import { dispatchClickWithModifiers } from '../../utils/dispatchClickWithModifiers';
import { getMenuTreeEvents } from '../utils/menuTreeEvents';

function preventMouseDownDefault(event: React.MouseEvent) {
  event.preventDefault();
}

export interface UseMenuItemCommonPropsParameters {
  /**
   * Whether to close the menu when the item is clicked.
   */
  closeOnClick: boolean;
  /**
   * Determines if the menu item is highlighted.
   */
  highlighted: boolean;
  /**
   * The id of the menu item.
   */
  id: string | undefined;
  /**
   * Ref to the item element.
   */
  itemRef: React.RefObject<HTMLElement | null>;
  /**
   * Whether the item opens a submenu.
   */
  isSubmenuTrigger?: boolean | undefined;
}

/**
 * Returns common props shared by all menu item types.
 * This hook extracts the shared logic for id, role, tabIndex, and interaction handlers.
 */
export function useMenuItemCommonProps(params: UseMenuItemCommonPropsParameters): HTMLProps {
  const { closeOnClick, highlighted, id, itemRef, isSubmenuTrigger } = params;

  const rootContext = useMenuRootContext();
  const contextMenuContext = useContextMenuRootContext(true);
  const { store } = rootContext;

  // A submenu trigger is an item of the parent menu's list, so it follows that list's focus model.
  const virtualFocus = isSubmenuTrigger ? rootContext.parentVirtualFocus : rootContext.virtualFocus;
  const listStore =
    isSubmenuTrigger && rootContext.parent.type === 'menu' ? rootContext.parent.store : store;
  const ariaSelected = listStore.useState('webkitAriaSelected', highlighted);
  const typingRef = listStore.context.typingRef;

  const highlightedWhileOpen = store.useState('highlightedWhileOpen', highlighted);

  // `-1` rather than omitting it, which leaves links and buttons in the tab order.
  const tabIndex = !virtualFocus && highlightedWhileOpen ? 0 : -1;

  return {
    id,
    role: 'menuitem',
    tabIndex,
    'aria-selected': ariaSelected,
    // Real focus stays on the input or list that owns virtual navigation.
    onMouseDown: virtualFocus ? preventMouseDownDefault : undefined,
    onKeyDown(event: React.KeyboardEvent) {
      if (event.key === ' ' && typingRef.current) {
        event.preventDefault();
      }
    },
    onMouseMove(event: React.MouseEvent) {
      const nodeId = listStore.select('popupNodeId');
      if (!nodeId) {
        return;
      }

      // Inform the floating tree that a menu item within this menu was hovered/moved over
      // so unrelated descendant submenus can be closed.
      getMenuTreeEvents(store.select('popupTree')).emit('nodeItemHover', {
        nodeId,
        target: event.currentTarget,
      });
    },
    onClick(event: React.MouseEvent) {
      if (closeOnClick) {
        getMenuTreeEvents(store.select('popupTree')).emit('treeClose', {
          domEvent: event.nativeEvent,
          reason: REASONS.itemPress,
        });
      }
    },
    onMouseUp(event: React.MouseEvent) {
      if (contextMenuContext) {
        const initialCursorPoint = contextMenuContext.initialCursorPointRef.current;
        contextMenuContext.initialCursorPointRef.current = null;
        if (
          initialCursorPoint &&
          Math.abs(event.clientX - initialCursorPoint.x) <= 1 &&
          Math.abs(event.clientY - initialCursorPoint.y) <= 1
        ) {
          return;
        }

        // On non-macOS platforms, this mouseup belongs to the right-click gesture
        // that opened the context menu, so it must not activate an item.
        if (!platform.os.mac && event.button === 2) {
          return;
        }
      }

      if (
        itemRef.current &&
        !isSubmenuTrigger &&
        store.context.allowMouseUpTriggerRef.current &&
        (!contextMenuContext || event.button === 2)
      ) {
        // Drag release has no mousedown on this item. Focus it before activation so
        // arrow navigation continues from it when the menu stays open.
        if (!virtualFocus) {
          itemRef.current.focus({ preventScroll: true });
        }
        // The press started on the trigger and was released over the item, so the item
        // needs a synthetic click. Its `closeOnClick` preference still applies.
        // `detail: 1` and `pointerType: 'mouse'` mark this as a mouse-gesture click so
        // MenuRoot and FloatingFocusManager don't treat it as a keyboard activation.
        dispatchClickWithModifiers(itemRef.current, event, {
          detail: 1,
          pointerType: 'mouse',
        });
      }
    },
  };
}

export interface UseMenuItemCommonPropsState {}
