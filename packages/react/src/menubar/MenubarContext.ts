'use client';
import * as React from 'react';
import type { MenuRoot } from '../menu/root/MenuRoot';
import type { MenubarTrigger } from './MenubarTrigger';

export interface MenubarContext {
  modal: boolean;
  disabled: boolean;
  contentElement: HTMLElement | null;
  setContentElement: (element: HTMLElement | null) => void;
  hasSubmenuOpen: boolean;
  setHasSubmenuOpen: (open: boolean) => void;
  orientation: MenuRoot.Orientation;
  allowMouseUpTriggerRef: React.RefObject<boolean>;
  rootId: string | undefined;
}

// Share the parent metadata across the bar's menus. The trigger implementation
// stays separate because the metadata is part of the exported MenuParent type.
export interface MenubarProviderValue {
  Trigger: typeof MenubarTrigger;
  parent: { type: 'menubar'; context: MenubarContext };
}

export const MenubarContext = React.createContext<MenubarProviderValue | null>(null);
