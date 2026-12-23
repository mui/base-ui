'use client';
import * as React from 'react';
import {
  PopupTreeNode,
  PopupTree,
  usePopupNodeId,
  usePopupTree,
} from '../utils/popups/tree/PopupTree';
import type { MenuRoot } from '../menu/root/MenuRoot';
import type { BaseUIComponentProps } from '../internals/types';
import { MenubarContext } from './MenubarContext';
import type { MenubarProviderValue } from './MenubarContext';
import { MenubarTrigger } from './MenubarTrigger';
import { CompositeRoot } from '../internals/composite/root/CompositeRoot';
import { getNavigationKey } from '../utils/popups/event';
import { useBaseUiId } from '../internals/useBaseUiId';
import { getMenuTreeEvents } from '../menu/utils/menuTreeEvents';
import type { MenuNodeOpenChangeDetails } from '../menu/utils/menuTreeEvents';
import type { StateAttributesMapping } from '../internals/getStateAttributesProps';
import * as MenubarDataAttributes from './MenubarDataAttributes';
import { REASONS } from '../internals/reasons';

const menubarStateAttributesMapping: StateAttributesMapping<MenubarState> = {
  hasSubmenuOpen(value) {
    return value ? { [MenubarDataAttributes.hasSubmenuOpen]: '' } : null;
  },
};

/**
 * The container for menus.
 *
 * Documentation: [Base UI Menubar](https://base-ui.com/react/components/menubar)
 */
export const Menubar = React.forwardRef(function Menubar(
  props: Menubar.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    orientation = 'horizontal',
    loopFocus = true,
    render,
    className,
    modal = true,
    disabled = false,
    id: idProp,
    style,
    ...elementProps
  } = props;

  const [contentElement, setContentElement] = React.useState<HTMLElement | null>(null);
  const [hasSubmenuOpen, setHasSubmenuOpen] = React.useState(false);

  const id = useBaseUiId(idProp);

  const state: MenubarState = {
    orientation,
    modal,
    hasSubmenuOpen,
  };

  const allowMouseUpTriggerRef = React.useRef(false);

  const context = React.useMemo<MenubarProviderValue>(
    () => ({
      Trigger: MenubarTrigger,
      parent: {
        type: 'menubar',
        context: {
          contentElement,
          setContentElement,
          setHasSubmenuOpen,
          hasSubmenuOpen,
          modal,
          disabled,
          orientation,
          allowMouseUpTriggerRef,
          rootId: id,
        },
      },
    }),
    [contentElement, hasSubmenuOpen, modal, disabled, orientation, id],
  );

  return (
    <MenubarContext.Provider value={context}>
      <PopupTree>
        <MenubarContent setHasSubmenuOpen={setHasSubmenuOpen}>
          <CompositeRoot
            render={render}
            className={className}
            style={style}
            state={state}
            stateAttributesMapping={menubarStateAttributesMapping}
            refs={[forwardedRef, setContentElement]}
            props={[{ role: 'menubar', id, 'aria-orientation': orientation }, elementProps]}
            orientation={orientation}
            loopFocus={loopFocus}
            enableHomeAndEndKeys
            getNavigationKey={getNavigationKey}
            highlightItemOnHover={hasSubmenuOpen}
          />
        </MenubarContent>
      </PopupTree>
    </MenubarContext.Provider>
  );
});

function MenubarContent(
  props: React.PropsWithChildren<{ setHasSubmenuOpen: (open: boolean) => void }>,
) {
  const { setHasSubmenuOpen } = props;
  const nodeId = usePopupNodeId();
  const menuEvents = getMenuTreeEvents(usePopupTree()!);

  React.useEffect(() => {
    function onSubmenuOpenChange(details: MenuNodeOpenChangeDetails) {
      if (!details.nodeId || details.parentNodeId !== nodeId) {
        return;
      }

      if (details.open) {
        setHasSubmenuOpen(true);
      } else if (
        details.reason !== REASONS.siblingOpen &&
        details.reason !== REASONS.listNavigation
      ) {
        setHasSubmenuOpen(false);
      }
    }

    menuEvents.on('nodeOpenChange', onSubmenuOpenChange);

    return () => {
      menuEvents.off('nodeOpenChange', onSubmenuOpenChange);
    };
  }, [menuEvents, nodeId, setHasSubmenuOpen]);

  return <PopupTreeNode id={nodeId}>{props.children}</PopupTreeNode>;
}

export interface MenubarState {
  /**
   * The orientation of the menubar.
   */
  orientation: MenuRoot.Orientation;
  /**
   * Whether the menubar is modal.
   */
  modal: boolean;
  /**
   * Whether any submenu within the menubar is open.
   */
  hasSubmenuOpen: boolean;
}

export interface MenubarProps extends BaseUIComponentProps<'div', MenubarState> {
  /**
   * Whether the menubar is modal.
   * @default true
   */
  modal?: boolean | undefined;
  /**
   * Whether the whole menubar is disabled.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * The orientation of the menubar.
   * @default 'horizontal'
   */
  orientation?: MenuRoot.Orientation | undefined;
  /**
   * Whether to loop keyboard focus back to the first item
   * when the end of the list is reached while using the arrow keys.
   * @default true
   */
  loopFocus?: boolean | undefined;
}

export namespace Menubar {
  export type State = MenubarState;
  export type Props = MenubarProps;
}
