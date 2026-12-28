'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { MenuRootInternal } from '../root/MenuRoot';
import type { MenuRoot } from '../root/MenuRoot';
import { useMenuRootContext } from '../root/MenuRootContext';
import { MenuSubmenuRootContext } from './MenuSubmenuRootContext';
import { MenuFilterProviderContext } from '../filter-provider/MenuFilterProviderContext';

// Kept for the exported types: `export type *` in `../index.ts` exposes it.
export type { useMenuSubmenuRootContext } from './MenuSubmenuRootContext';

/**
 * Groups all parts of a submenu.
 * Doesn't render its own HTML element.
 *
 * Documentation: [Base UI Menu](https://base-ui.com/react/components/menu)
 */
export function MenuSubmenuRoot(props: MenuSubmenuRoot.Props): React.JSX.Element {
  // Throws when the submenu isn't inside a menu.
  useMenuRootContext();
  const filterProvider = React.useContext(MenuFilterProviderContext);
  const inlinePanelCountRef = React.useRef(0);
  const [isInline, setIsInline] = React.useState(false);

  const registerInlinePanel = useStableCallback(() => {
    inlinePanelCountRef.current += 1;
    if (inlinePanelCountRef.current === 1) {
      setIsInline(true);
    }
    return () => {
      inlinePanelCountRef.current -= 1;
      if (inlinePanelCountRef.current === 0) {
        setIsInline(false);
      }
    };
  });

  const submenuRootContext = React.useMemo<MenuSubmenuRootContext>(
    () => ({ isInline, registerInlinePanel }),
    [isInline, registerInlinePanel],
  );

  if (filterProvider !== null) {
    const FilterSubmenuRoot = filterProvider.SubmenuRoot;

    return (
      <MenuFilterProviderContext.Provider value={null}>
        <FilterSubmenuRoot {...filterProvider.options} {...props} />
      </MenuFilterProviderContext.Provider>
    );
  }

  return (
    <MenuSubmenuRootContext.Provider value={submenuRootContext}>
      <MenuRootInternal {...props} isSubmenu />
    </MenuSubmenuRootContext.Provider>
  );
}

export interface MenuSubmenuRootProps extends Omit<
  MenuRoot.Props,
  | 'modal'
  | 'openOnHover'
  | 'onOpenChange'
  | 'handle'
  | 'triggerId'
  | 'defaultTriggerId'
  | 'children'
> {
  /**
   * Event handler called when the menu is opened or closed.
   */
  onOpenChange?:
    ((open: boolean, eventDetails: MenuSubmenuRoot.ChangeEventDetails) => void) | undefined;
  /**
   * When in a submenu, determines whether pressing the Escape key
   * closes the entire menu, or only the current child menu.
   * @default false
   */
  closeParentOnEsc?: boolean | undefined;
  /**
   * The content of the submenu.
   */
  children?: React.ReactNode;
}

export interface MenuSubmenuRootState {}

export type MenuSubmenuRootChangeEventReason = MenuRoot.ChangeEventReason;
export type MenuSubmenuRootChangeEventDetails = MenuRoot.ChangeEventDetails;

export namespace MenuSubmenuRoot {
  export type Props = MenuSubmenuRootProps;
  export type State = MenuSubmenuRootState;
  export type ChangeEventReason = MenuSubmenuRootChangeEventReason;
  export type ChangeEventDetails = MenuSubmenuRootChangeEventDetails;
}
