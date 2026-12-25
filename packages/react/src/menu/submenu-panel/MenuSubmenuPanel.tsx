'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { inertValue } from '@base-ui/utils/inertValue';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { contains, activeElement } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { useMenuRootContext } from '../root/MenuRootContext';
import type { MenuRoot } from '../root/MenuRoot';
import { useMenuSubmenuRootContext } from '../submenu-root/MenuSubmenuRootContext';
import {
  MenuDrilldownDepthContext,
  useMenuDrilldownContext,
  useMenuDrilldownDepth,
} from '../drilldown/MenuDrilldownContext';
import { PopupTreeNode, usePopupTree } from '../../utils/popups/tree/PopupTree';
import { CompositeList } from '../../internals/composite/list/CompositeList';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import { popupStateMapping } from '../../utils/popups/popupStateMapping';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useRenderedId } from '../../internals/resolveRenderedId';
import { resolvePopupLabel } from '../../internals/resolvePopupLabel';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { getMenuTreeEvents } from '../utils/menuTreeEvents';
import type { MenuNodeOpenChangeDetails } from '../utils/menuTreeEvents';

/**
 * Renders an inline, non-cascading submenu panel inside the enclosing menu's popup.
 * Use inside `<Menu.SubmenuRoot>` instead of `<Menu.Portal>`, `<Menu.Positioner>`, and `<Menu.Popup>`.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Menu](https://base-ui.com/react/components/menu)
 */
export const MenuSubmenuPanel = React.forwardRef(function MenuSubmenuPanel(
  componentProps: MenuSubmenuPanel.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    keepMounted = false,
    children,
    ...elementProps
  } = componentProps;

  const rootContext = useMenuRootContext(true);
  if (rootContext?.parent.type !== 'menu') {
    throw new Error('Base UI: <Menu.SubmenuPanel> must be placed in <Menu.SubmenuRoot>.');
  }

  const { store, parent, generatedPopupId, setRenderedPopupId, orientation, syncHighlightedItem } =
    rootContext;
  const parentMenuStore = parent.store;

  const submenuRootContext = useMenuSubmenuRootContext();
  const drilldown = useMenuDrilldownContext();
  const depth = useMenuDrilldownDepth() + 1;
  const tree = usePopupTree();

  const open = store.useState('open');
  const popupProps = store.useField('popupProps');
  const activeTriggerElement = store.useState('activeTriggerElement');
  const activeTriggerId = store.useState('activeTriggerId');
  const rootId = store.useState('rootId');
  const floatingTreeRoot = store.useState('popupTree');
  const floatingNodeId = store.useState('popupNodeId');
  const floatingParentNodeId = store.useState('popupParentNodeId');
  const listElement = store.useField('listElement');

  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const setPopupElement = store.useStateSetter('popupElement');
  const setPositionerElement = store.useStateSetter('positionerElement');

  useOpenChangeComplete({
    open,
    ref: store.context.popupRef,
    onComplete() {
      if (open) {
        store.context.onOpenChangeComplete?.(true);
      }
    },
  });

  const [id, registerIdRef] = useRenderedId(componentProps, generatedPopupId, setRenderedPopupId);

  const ariaLabelledBy = resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId);

  const entryId = floatingNodeId ?? id ?? '';

  // Register this submenu as inline so its trigger defaults to click/keyboard opening instead of
  // hover, and so the enclosing popup/viewport mounts the drilldown host even while closed.
  const { registerDrilldownSubmenu, registerEntry } = drilldown;
  const registerInlinePanel = submenuRootContext?.registerInlinePanel;

  useIsoLayoutEffect(() => {
    const unregisterDrilldown = registerDrilldownSubmenu();
    const unregisterInline = registerInlinePanel?.();
    return () => {
      unregisterDrilldown();
      unregisterInline?.();
    };
  }, [registerDrilldownSubmenu, registerInlinePanel]);

  useIsoLayoutEffect(() => {
    if (!entryId) {
      return undefined;
    }
    return registerEntry({
      id: entryId,
      depth,
      store,
      parentStore: parentMenuStore,
    });
  }, [entryId, depth, store, parentMenuStore, registerEntry]);

  const menuEvents = getMenuTreeEvents(floatingTreeRoot);

  // Close when a leaf item with `closeOnClick` is pressed anywhere in the menu tree.
  React.useEffect(() => {
    function handleClose(event: {
      domEvent: Event | undefined;
      reason: MenuRoot.ChangeEventReason;
    }) {
      store.setOpen(false, createChangeEventDetails(event.reason, event.domEvent));
    }

    menuEvents.on('treeClose', handleClose);
    return () => {
      menuEvents.off('treeClose', handleClose);
    };
  }, [menuEvents, store]);

  // Close when a sibling submenu opens or when the parent menu closes.
  React.useEffect(() => {
    function onMenuOpenChange(details: MenuNodeOpenChangeDetails) {
      if (details.open) {
        if (
          details.nodeId !== floatingNodeId &&
          details.parentNodeId === store.select('popupParentNodeId') &&
          (store.state.open || store.state.openProp)
        ) {
          store.setOpen(false, createChangeEventDetails(REASONS.siblingOpen));
        }
        return;
      }

      if (
        details.nodeId === store.select('popupParentNodeId') &&
        (store.state.open || store.state.openProp)
      ) {
        const reason: MenuRoot.ChangeEventReason = details.reason ?? REASONS.siblingOpen;
        store.setOpen(false, createChangeEventDetails(reason));
      }
    }

    menuEvents.on('nodeOpenChange', onMenuOpenChange);
    return () => {
      menuEvents.off('nodeOpenChange', onMenuOpenChange);
    };
  }, [menuEvents, store, floatingNodeId]);

  React.useEffect(() => {
    const eventDetails: MenuNodeOpenChangeDetails = {
      open,
      nodeId: floatingNodeId,
      parentNodeId: floatingParentNodeId,
      reason: store.select('lastOpenChangeReason'),
    };
    menuEvents.emit('nodeOpenChange', eventDetails);
  }, [menuEvents, open, store, floatingNodeId, floatingParentNodeId]);

  const shouldRender = open || keepMounted;
  const isTopmostActive = open && drilldown.activeDepth === depth;
  const isHidden = !isTopmostActive;

  // Populate the popup tree node context that `useDismiss` / `PopupTreeRegistry.hasBlockingChild`
  // reads (normally populated by `useAnchorPositioning`).
  useIsoLayoutEffect(() => {
    const panelElement = panelRef.current;
    const context = {
      open,
      placement: 'right-start' as const,
      elements: {
        floating: panelElement,
        domReference: activeTriggerElement,
      },
      refs: {
        floating: { current: panelElement },
      },
      rootStore: store,
    };
    store.context.positioning = context;

    const node = tree?.getNode(store.select('popupNodeId'));
    if (node) {
      node.context = context;
    }
  });

  // Clear `positionerElement` when unmounted so `useListNavigation` tracks mounted state accurately.
  useIsoLayoutEffect(() => {
    if (!shouldRender) {
      setPopupElement(null);
      setPositionerElement(null);
    }
  }, [shouldRender, setPopupElement, setPositionerElement]);

  // Focus the panel when opened by pointer so focus never drops to `document.body` when the parent
  // trigger is hidden. Keyboard opens highlight and focus the first item via `useListNavigation`.
  const wasTopmostActiveRef = React.useRef(false);
  useIsoLayoutEffect(() => {
    const wasTopmost = wasTopmostActiveRef.current;
    wasTopmostActiveRef.current = isTopmostActive;

    if (!isTopmostActive || wasTopmost) {
      return;
    }

    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    if (store.state.keyboardOpen) {
      return;
    }

    const currentActive = activeElement(ownerDocument(panel));
    if (!contains(panel, currentActive)) {
      const target = isHTMLElement(listElement) ? listElement : panel;
      target.focus({ preventScroll: true });
    }
  }, [isTopmostActive, store, listElement]);

  const state: MenuSubmenuPanelState = {
    open,
    nested: true,
  };

  const element = useRenderElement('div', componentProps, {
    state,
    ref: [
      forwardedRef,
      panelRef,
      store.context.popupRef,
      setPopupElement,
      setPositionerElement,
      registerIdRef,
    ],
    stateAttributesMapping: popupStateMapping,
    props: [
      popupProps,
      {
        id,
        style: isHidden ? { display: 'none' } : undefined,
        inert: inertValue(isHidden),
        tabIndex: -1,
        ...(listElement
          ? { role: 'presentation' }
          : {
              role: 'menu',
              'aria-orientation': orientation === 'horizontal' ? 'horizontal' : undefined,
              'aria-labelledby': ariaLabelledBy,
            }),
        onKeyDown(event) {
          submenuRootContext?.onPopupKeyDown?.(event);
        },
        children,
      },
      elementProps,
      { 'data-rootownerid': rootId } as Record<string, string>,
    ],
  });

  if (!shouldRender || !drilldown.hostElement) {
    return null;
  }

  return ReactDOM.createPortal(
    <MenuDrilldownDepthContext.Provider value={depth}>
      <PopupTreeNode id={floatingNodeId}>
        <CompositeList
          elementsRef={store.context.itemDomElements}
          labelsRef={store.context.itemLabels}
          onMapChange={syncHighlightedItem}
        >
          {element}
        </CompositeList>
      </PopupTreeNode>
    </MenuDrilldownDepthContext.Provider>,
    drilldown.hostElement,
  );
});

export interface MenuSubmenuPanelState {
  /**
   * Whether the submenu panel is currently open.
   */
  open: boolean;
  /**
   * Whether the panel is nested inside a parent menu.
   */
  nested: boolean;
}

export interface MenuSubmenuPanelProps extends BaseUIComponentProps<'div', MenuSubmenuPanelState> {
  /**
   * Whether to keep the panel mounted in the DOM while closed.
   * @default false
   */
  keepMounted?: boolean | undefined;
  /**
   * @ignore
   */
  id?: string | undefined;
  /**
   * The content of the submenu panel.
   */
  children?: React.ReactNode;
}

export namespace MenuSubmenuPanel {
  export type Props = MenuSubmenuPanelProps;
  export type State = MenuSubmenuPanelState;
}
