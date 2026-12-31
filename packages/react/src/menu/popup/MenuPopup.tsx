'use client';
import * as React from 'react';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { ownerWindow } from '@base-ui/utils/owner';
import type { InteractionType } from '@base-ui/utils/useEnhancedClickHandler';
import { isEventFromNestedPopup } from '../../utils/popups/element';
import { FloatingFocusManager } from '../../utils/popups/focus/FloatingFocusManager';
import { usePopupOpenComplete } from '../../utils/popups/popupStoreUtils';
import { useHoverPopupInteraction } from '../../utils/popups/interactions/useHoverPopupInteraction';
import type { FloatingFocusManagerProps } from '../../utils/popups/focus/FloatingFocusManager';
import { useMenuRootContext } from '../root/MenuRootContext';
import type { MenuRoot } from '../root/MenuRoot';
import { useMenuPositionerContext } from '../positioner/MenuPositionerContext';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps } from '../../internals/types';
import type { Side, Align } from '../../internals/useAnchorPositioning';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { popupTransitionStateMapping } from '../../utils/popups/popupStateMapping';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useToolbarRootContext } from '../../toolbar/root/ToolbarRootContext';
import { COMPOSITE_KEYS } from '../../internals/composite/composite';
import { getDisabledMountTransitionStyles } from '../../internals/getDisabledMountTransitionStyles';
import { useMenuSubmenuRootContext } from '../submenu-root/MenuSubmenuRootContext';
import { useRenderedId } from '../../internals/resolveRenderedId';
import { resolvePopupLabel } from '../../internals/resolvePopupLabel';
import { MenuFilterImplContext, useMenuFilterImpl } from '../filter-root/MenuFilterContext';
import type { MenuFilterParentHandoff } from '../filter-root/MenuFilterContext';
import { getMenuTreeEvents } from '../utils/menuTreeEvents';

interface MenuPopupPlainProps extends MenuPopup.Props {
  /** A filter root's own initial focus target; the plain default focuses the popup or its list. */
  initialFocus?: FloatingFocusManagerProps['initialFocus'] | undefined;
}

/**
 * @internal
 */
export const MenuPopupPlain = React.forwardRef(function MenuPopupPlain(
  componentProps: MenuPopupPlainProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const {
    finalFocus,
    id: idProp,
    initialFocus: initialFocusProp,
    ...elementProps
  } = componentProps;

  const { store, generatedPopupId, setRenderedPopupId, virtualFocus, orientation } =
    useMenuRootContext();
  const inheritedSubmenuRootContext = useMenuSubmenuRootContext();
  const { side, align } = useMenuPositionerContext();
  const insideToolbar = useToolbarRootContext(true) != null;

  const open = store.useState('open');
  const transitionStatus = store.useState('transitionStatus');
  const popupProps = store.useField('popupProps');
  const mounted = store.useState('mounted');
  const instantType = store.useState('instantType');
  const activeTriggerElement = store.useState('activeTriggerElement');
  const parent = store.useField('parent');
  const rootId = store.useState('rootId');
  const floatingTreeRoot = store.useState('popupTree');
  const closeDelay = store.useField('closeDelay');
  const hoverEnabled = store.useField('hoverEnabled');
  const disabled = store.useState('disabled');
  const openMethod = store.useField('openMethod');
  const activeTriggerId = store.useState('activeTriggerId');
  const listElement = store.useField('listElement');

  const [id, registerIdRef] = useRenderedId(componentProps, generatedPopupId, setRenderedPopupId);

  const ariaLabelledBy = resolvePopupLabel(componentProps, activeTriggerElement, activeTriggerId);

  // A dialog's menu can render under a submenu provider; only the actual submenu inherits it.
  const submenuRootContext = parent.type === 'menu' ? inheritedSubmenuRootContext : undefined;
  const isContextMenu = parent.type === 'context-menu';

  let initialFocus: FloatingFocusManagerProps['initialFocus'] =
    initialFocusProp ?? parent.type !== 'menu';
  if (initialFocusProp === undefined && listElement && parent.type !== 'menu') {
    initialFocus = () => {
      // A keyboard or screen reader open highlights an item, which list navigation focuses.
      if (store.state.activeIndex !== null) {
        return false;
      }
      // The list holds the `menu` role, so a pointer open lands focus on it rather than on the
      // presentational popup.
      return listElement;
    };
  }

  usePopupOpenComplete(store, open);

  React.useEffect(() => {
    if (!isContextMenu || !open || disabled) {
      return undefined;
    }

    const win = ownerWindow(store.context.popupRef.current);
    return addEventListener(win, 'blur', (event) => {
      // Moving focus into an iframe also blurs the window. Firefox updates
      // document.hasFocus() only after the focus change finishes.
      queueMicrotask(() => {
        if (!win.document.hasFocus()) {
          store.setOpen(false, createChangeEventDetails(REASONS.focusOut, event));
        }
      });
    });
  }, [isContextMenu, open, disabled, store]);

  React.useEffect(() => {
    function handleClose(event: {
      domEvent: Event | undefined;
      reason: MenuRoot.ChangeEventReason;
    }) {
      store.setOpen(false, createChangeEventDetails(event.reason, event.domEvent));
    }

    const menuEvents = getMenuTreeEvents(floatingTreeRoot);
    menuEvents.on('treeClose', handleClose);

    return () => {
      menuEvents.off('treeClose', handleClose);
    };
  }, [floatingTreeRoot, store]);

  useHoverPopupInteraction(store, {
    enabled: hoverEnabled && !disabled && !isContextMenu && parent.type !== 'menubar',
    closeDelay,
  });

  const setPopupElement = store.useStateSetter('popupElement');

  // Only a menu under a filter root bundles the handoff to a filterable parent. Whether one is
  // above is fixed for a mounted popup, so the hook doesn't change between renders.
  const useParentHandoff =
    React.useContext(MenuFilterImplContext)?.useParentHandoff ?? useNoParentHandoff;
  const { parentVirtualFocusRef, handleFocus } = useParentHandoff(
    store,
    parent,
    open,
    virtualFocus,
  );

  const state: MenuPopupState = {
    transitionStatus,
    side,
    align,
    open,
    nested: parent.type === 'menu',
    instant: instantType,
  };

  const element = useRenderElement('div', elementProps, {
    state,
    ref: [forwardedRef, store.context.popupRef, setPopupElement, registerIdRef],
    stateAttributesMapping: popupTransitionStateMapping,
    props: [
      popupProps,
      {
        id,
        // A rendered `Menu.List` carries the `menu` semantics instead.
        ...(listElement
          ? { role: 'presentation' }
          : {
              role: 'menu',
              // `menu` is implicitly vertical, so only the non-default value needs to be
              // rendered.
              'aria-orientation': orientation === 'horizontal' ? 'horizontal' : undefined,
              'aria-labelledby': ariaLabelledBy,
            }),
        onKeyDown(event) {
          if (submenuRootContext?.onPopupKeyDown && !isEventFromNestedPopup(event)) {
            submenuRootContext.onPopupKeyDown(event);
          }
          // A portal `container` inside the toolbar or menubar puts the popup in its DOM, where the
          // keys can't be told apart from its own. A menubar still handles its menus' keys.
          if (
            COMPOSITE_KEYS.has(event.key) &&
            (insideToolbar || (parent.type === 'menubar' && isEventFromNestedPopup(event)))
          ) {
            event.stopPropagation();
          }
        },
        onFocus: handleFocus,
      },
      getDisabledMountTransitionStyles(transitionStatus),
      elementProps,
      { 'data-rootownerid': rootId } as Record<string, string>,
    ],
  });

  function getDefaultReturnFocus() {
    if (parent.type === 'menubar') {
      // The menu that opened takes focus. Returning it to this trigger can reopen this menu.
      const reason = store.select('lastOpenChangeReason');
      if (reason === REASONS.siblingOpen) {
        return false;
      }
      return activeTriggerElement != null || reason !== REASONS.outsidePress;
    }

    if (parent.type === 'menu') {
      // The trigger can disappear with the submenu or before its exit transition ends.
      if (parentVirtualFocusRef?.current) {
        return parentVirtualFocusRef.current;
      }
      if (isHTMLElement(activeTriggerElement) && activeTriggerElement.isConnected) {
        return submenuRootContext?.getReturnElement?.() ?? activeTriggerElement;
      }
      return parent.store.state.listElement ?? parent.store.context.popupRef.current ?? false;
    }
    return true;
  }

  return (
    <FloatingFocusManager
      store={store}
      openInteractionType={openMethod}
      modal={isContextMenu}
      disabled={!mounted}
      returnFocus={finalFocus}
      getDefaultReturnFocus={finalFocus === undefined ? getDefaultReturnFocus : undefined}
      initialFocus={initialFocus}
      restoreFocus
      getInsideElements={
        parent.type === undefined
          ? () => [store.context.beforeTriggerFocusGuardRef.current]
          : undefined
      }
      previousFocusableElement={activeTriggerElement as HTMLElement | null}
      nextFocusableElement={
        parent.type === undefined ? store.context.triggerFocusTargetRef : undefined
      }
      beforeContentFocusGuardRef={store.context.beforeContentFocusGuardRef}
    >
      {element}
    </FloatingFocusManager>
  );
});

const NO_PARENT_HANDOFF: MenuFilterParentHandoff = {
  parentVirtualFocusRef: undefined,
  handleFocus: undefined,
};

function useNoParentHandoff() {
  return NO_PARENT_HANDOFF;
}

/**
 * A container for the menu items.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Menu](https://base-ui.com/react/components/menu)
 */
export const MenuPopup = React.forwardRef(function MenuPopup(
  props: MenuPopup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const Popup = useMenuFilterImpl()?.Popup ?? MenuPopupPlain;
  return <Popup {...props} ref={forwardedRef} />;
});

export interface MenuPopupProps extends BaseUIComponentProps<'div', MenuPopupState> {
  children?: React.ReactNode;
  /**
   * @ignore
   */
  id?: string | undefined;
  /**
   * Determines the element to focus when the menu is closed.
   *
   * - `false`: Do not move focus.
   * - `true`: Move focus based on the default behavior (trigger or previously focused element).
   * - `RefObject`: Move focus to the ref element.
   * - `function`: Called with the interaction type (`mouse`, `touch`, `pen`, or `keyboard`).
   *   Return an element to focus, `true` to use the default behavior, or `false`/`undefined` to do nothing.
   *
   * If an outside press closes the popup and moves focus to another control or popup, focus stays there.
   */
  finalFocus?:
    | boolean
    | React.RefObject<HTMLElement | null>
    | ((closeType: InteractionType) => boolean | HTMLElement | null | void)
    | undefined;
}

export interface MenuPopupState {
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
  /**
   * The side of the anchor the component is placed on.
   */
  side: Side;
  /**
   * The alignment of the component relative to the anchor.
   */
  align: Align;
  /**
   * Whether the menu is currently open.
   */
  open: boolean;
  /**
   * Whether the component is nested.
   */
  nested: boolean;
  /**
   * Whether transitions should be skipped.
   */
  instant: 'dismiss' | 'click' | 'group' | 'trigger-change' | undefined;
}

export namespace MenuPopup {
  export type Props = MenuPopupProps;
  export type State = MenuPopupState;
}
