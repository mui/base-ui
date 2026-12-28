'use client';
import * as React from 'react';
import type { BaseUIEvent } from '../../internals/types';

export const MenuSubmenuRootContext = React.createContext<MenuSubmenuRootContext | undefined>(
  undefined,
);

export interface MenuSubmenuRootContext {
  /** The element that receives focus when the submenu closes; `false` leaves focus where it is. */
  getReturnElement?: (() => HTMLElement | null | false) | undefined;
  onTriggerKeyDown?: ((event: BaseUIEvent<React.KeyboardEvent<HTMLElement>>) => void) | undefined;
  onPopupKeyDown?: ((event: React.KeyboardEvent) => void) | undefined;
  /** Whether a `<Menu.SubmenuPanel>` is mounted inside this submenu root. */
  isInline?: boolean | undefined;
  /** Registers an inline `<Menu.SubmenuPanel>` so the trigger defaults to non-hover activation. */
  registerInlinePanel?: (() => () => void) | undefined;
}

export function useMenuSubmenuRootContext(): MenuSubmenuRootContext | undefined {
  return React.useContext(MenuSubmenuRootContext);
}
