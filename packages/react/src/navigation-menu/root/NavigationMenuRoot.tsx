'use client';
import * as React from 'react';
import { isHTMLElement } from '@floating-ui/utils/dom';
import { useControlled } from '@base-ui/utils/useControlled';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { ownerDocument } from '@base-ui/utils/owner';
import { activeElement, contains } from '@base-ui/utils/shadowDom';
import {
  PopupTreeNode,
  PopupTree,
  usePopupNodeId,
  usePopupParentNodeId,
} from '../../utils/popups/tree/PopupTree';
import type { FloatingRootStore } from '../../utils/popups/floating-root/FloatingRootStore';
import { useRenderElement } from '../../internals/useRenderElement';
import {
  NavigationMenuRootContext,
  NavigationMenuTreeContext,
  useNavigationMenuRootContext,
} from './NavigationMenuRootContext';
import type { BaseUIComponentProps } from '../../internals/types';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useUnmountAfterClose } from '../../internals/useUnmountAfterClose';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import type { BaseUIChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';

const blockedReturnFocusReasons = new Set<string | undefined>([
  REASONS.triggerHover,
  REASONS.outsidePress,
  REASONS.focusOut,
]);

/**
 * Groups all parts of the navigation menu.
 * Renders a `<nav>` element at the root, or `<div>` element when nested.
 *
 * Documentation: [Base UI Navigation Menu](https://base-ui.com/react/components/navigation-menu)
 */
export const NavigationMenuRoot = React.forwardRef(function NavigationMenuRoot<Value = any>(
  componentProps: NavigationMenuRoot.Props<Value>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    defaultValue = null,
    value: valueParam,
    onValueChange,
    actionsRef,
    delay = 50,
    closeDelay = 50,
    orientation = 'horizontal',
    onOpenChangeComplete,
    ...elementProps
  } = componentProps;

  const parentRootContext = useNavigationMenuRootContext(true);
  const nested = parentRootContext != null;
  const popupParentNodeId = usePopupParentNodeId();

  const [value, setValueUnwrapped] = useControlled({
    controlled: valueParam,
    default: defaultValue,
    name: 'NavigationMenu',
    state: 'value',
  });

  // Derive open state from value being non-nullish
  const open = value != null;

  const closeReasonRef = React.useRef<NavigationMenuRoot.ChangeEventReason | undefined>(undefined);
  const rootRef = React.useRef<HTMLDivElement | null>(null);

  const [positionerElement, setPositionerElement] = React.useState<HTMLElement | null>(null);
  const [popupElement, setPopupElement] = React.useState<HTMLElement | null>(null);
  const [viewportElement, setViewportElementState] = React.useState<HTMLElement | null>(null);
  const [viewportTargetElement, setViewportTargetElementState] = React.useState<HTMLElement | null>(
    null,
  );
  const viewportElementsRef = React.useRef<{
    viewport: HTMLElement | null;
    target: HTMLElement | null;
  }>({ viewport: null, target: null });
  const [portalContainer, setPortalContainer] = React.useState<HTMLElement | null>(null);
  const setViewportElement = useStableCallback((element: HTMLElement | null) => {
    viewportElementsRef.current.viewport = element;
    setViewportElementState(element);
    if (element) {
      setPortalContainer(viewportElementsRef.current.target || element);
    }
  });
  const setViewportTargetElement = useStableCallback((element: HTMLElement | null) => {
    viewportElementsRef.current.target = element;
    setViewportTargetElementState(element);
    if (element) {
      setPortalContainer(element);
    }
  });

  const releaseHiddenViewport = useStableCallback(() => {
    const { target, viewport } = viewportElementsRef.current;
    // The viewport can reattach in the same commit.
    setPortalContainer(target || viewport);
  });

  // Attach immediately, but only clear the portal container after a visible Root commit, and
  // only once the viewport has left the document. Suspense and Activity detach refs but keep the
  // hidden viewport in place, so pending content stays mounted in it.
  // Read refs because descendant refs can reattach after this render during a reveal.
  useIsoLayoutEffect(() => {
    const elements = viewportElementsRef.current;
    const element = elements.target || elements.viewport;
    if (element || !portalContainer?.isConnected) {
      setPortalContainer(element);
    }
  }, [viewportElement, viewportTargetElement, portalContainer]);

  // Content still portals into a viewport that Suspense or Activity has hidden.
  const viewportHidden =
    portalContainer != null && viewportElement == null && viewportTargetElement == null;
  const [activationDirection, setActivationDirection] =
    React.useState<NavigationMenuRootContext['activationDirection']>(null);
  const [floatingRootStore, setFloatingRootStore] = React.useState<FloatingRootStore | undefined>(
    undefined,
  );
  const [viewportInert, setViewportInert] = React.useState(false);

  const prevTriggerElementRef = React.useRef<Element | null | undefined>(null);
  const currentContentRef = React.useRef<HTMLDivElement | null>(null);
  const beforeInsideRef = React.useRef<HTMLSpanElement | null>(null);
  const afterInsideRef = React.useRef<HTMLSpanElement | null>(null);
  const beforeOutsideRef = React.useRef<HTMLSpanElement | null>(null);
  const afterOutsideRef = React.useRef<HTMLSpanElement | null>(null);

  const [preventUnmountOnClose, setPreventUnmountOnClose] = React.useState(false);
  const {
    mounted,
    transitionStatus,
    preventUnmountingOnClose,
    forceUnmount: handleUnmount,
  } = useUnmountAfterClose({
    open,
    ref: { current: popupElement },
    // Suspense detaches the popup while it hides it.
    attachedElement: popupElement,
    preventUnmountOnClose,
    setPreventUnmountOnClose,
    onUnmount() {
      const doc = ownerDocument(rootRef.current);
      const activeEl = activeElement(doc);

      if (
        !blockedReturnFocusReasons.has(closeReasonRef.current) &&
        isHTMLElement(prevTriggerElementRef.current) &&
        (activeEl === ownerDocument(popupElement).body || contains(popupElement, activeEl)) &&
        popupElement
      ) {
        prevTriggerElementRef.current.focus({ preventScroll: true });
        prevTriggerElementRef.current = undefined;
      }

      onOpenChangeComplete?.(false);
      setActivationDirection(null);
      setFloatingRootStore(undefined);

      currentContentRef.current = null;
      closeReasonRef.current = undefined;
    },
  });

  // The viewport target may be the animated element instead of the popup.
  useOpenChangeComplete({
    enabled: mounted && !open && !preventUnmountingOnClose,
    open,
    ref: { current: viewportTargetElement },
    restartKey: viewportTargetElement,
    onComplete() {
      if (!open) {
        handleUnmount();
      }
    },
  });

  React.useEffect(() => {
    setViewportInert(false);
  }, [value]);

  const setValue = useStableCallback(
    (
      nextValue: NavigationMenuRoot.Value<Value>,
      eventDetails: Omit<NavigationMenuRoot.ChangeEventDetails, 'preventUnmountOnClose'>,
    ) => {
      if (nextValue == null) {
        closeReasonRef.current = eventDetails.reason;
      }

      const changeEventDetails = eventDetails as NavigationMenuRoot.ChangeEventDetails;
      // Navigation Menu only takes the request from `onValueChange` itself, not after an `await`.
      let unmountPrevented = false;
      changeEventDetails.preventUnmountOnClose = () => {
        unmountPrevented = true;
      };

      if (nextValue !== value) {
        onValueChange?.(nextValue, changeEventDetails);
      }

      if (eventDetails.isCanceled) {
        return;
      }

      if (nextValue == null) {
        // A redundant close (for example the trigger's blur after an imperative close) skips
        // `onValueChange`, so it can't opt out again and must not discard the recorded opt-out.
        if (value != null) {
          setPreventUnmountOnClose(unmountPrevented);
        }
        setActivationDirection(null);
        setFloatingRootStore(undefined);
      }

      setValueUnwrapped(nextValue);

      if (parentRootContext && nextValue == null && eventDetails.reason === REASONS.linkPress) {
        parentRootContext.setValue(null, eventDetails);
      }
    },
  );

  React.useImperativeHandle(
    actionsRef,
    () => ({
      unmount: handleUnmount,
      close: () => setValue(null, createChangeEventDetails(REASONS.imperativeAction)),
    }),
    [handleUnmount, setValue],
  );

  const contextActivationDirection = open ? activationDirection : null;

  const contextValue: NavigationMenuRootContext<Value> = React.useMemo(
    () => ({
      open,
      value,
      setValue,
      mounted,
      transitionStatus,
      positionerElement,
      setPositionerElement,
      popupElement,
      setPopupElement,
      viewportElement,
      setViewportElement,
      setViewportTargetElement,
      portalContainer,
      releaseHiddenViewport,
      viewportHidden,
      activationDirection: contextActivationDirection,
      setActivationDirection,
      floatingRootStore,
      setFloatingRootStore,
      currentContentRef,
      nested,
      rootRef,
      beforeInsideRef,
      afterInsideRef,
      beforeOutsideRef,
      afterOutsideRef,
      prevTriggerElementRef,
      delay,
      closeDelay,
      orientation,
      viewportInert,
      setViewportInert,
    }),
    [
      open,
      value,
      setValue,
      mounted,
      transitionStatus,
      positionerElement,
      popupElement,
      viewportElement,
      setViewportElement,
      setViewportTargetElement,
      portalContainer,
      releaseHiddenViewport,
      viewportHidden,
      contextActivationDirection,
      floatingRootStore,
      nested,
      delay,
      closeDelay,
      orientation,
      viewportInert,
    ],
  );

  const jsx = (
    <NavigationMenuRootContext.Provider value={contextValue}>
      <TreeContext componentProps={elementProps} forwardedRef={forwardedRef} />
    </NavigationMenuRootContext.Provider>
  );

  // Reuse the popup tree for nested menus and menus inside other popups.
  return nested || popupParentNodeId != null ? jsx : <PopupTree>{jsx}</PopupTree>;
}) as {
  <Value = any>(props: NavigationMenuRoot.Props<Value>): React.JSX.Element;
};

function TreeContext(props: {
  componentProps: BaseUIComponentProps<'nav', NavigationMenuRootState>;
  forwardedRef: React.ForwardedRef<HTMLElement>;
}) {
  const nodeId = usePopupNodeId();
  const { rootRef, nested, open } = useNavigationMenuRootContext();

  const state: NavigationMenuRootState = { open, nested };

  const element = useRenderElement(nested ? 'div' : 'nav', props.componentProps, {
    state,
    ref: [props.forwardedRef, rootRef],
    props: props.componentProps,
  });

  return (
    <NavigationMenuTreeContext.Provider value={nodeId}>
      <PopupTreeNode id={nodeId}>{element}</PopupTreeNode>
    </NavigationMenuTreeContext.Provider>
  );
}

export interface NavigationMenuRootState {
  /**
   * If `true`, the popup is open.
   */
  open: boolean;
  /**
   * Whether the navigation menu is nested.
   */
  nested: boolean;
}

export interface NavigationMenuRootProps<Value = any> extends BaseUIComponentProps<
  'nav',
  NavigationMenuRootState
> {
  /**
   * A ref to imperative actions.
   * - `unmount`: Ends the closing phase of the navigation menu popup after an externally controlled closing animation finishes.
   * Call `preventUnmountOnClose()` in `onValueChange` first, otherwise the navigation menu popup completes closing on its own.
   * Whether it leaves the DOM is decided by `keepMounted` on the portal.
   * - `close`: Closes the navigation menu imperatively when called.
   */
  actionsRef?: React.RefObject<NavigationMenuRoot.Actions | null> | undefined;
  /**
   * Event handler called after any animations complete when the navigation menu is closed.
   */
  onOpenChangeComplete?: ((open: boolean) => void) | undefined;
  /**
   * The controlled value of the navigation menu item that should be currently open.
   * When non-nullish, the menu will be open. When nullish, the menu will be closed.
   *
   * To render an uncontrolled navigation menu, use the `defaultValue` prop instead.
   * @default null
   */
  value?: Value | null | undefined;
  /**
   * The uncontrolled value of the item that should be initially selected.
   *
   * To render a controlled navigation menu, use the `value` prop instead.
   * @default null
   */
  defaultValue?: Value | null | undefined;
  /**
   * Callback fired when the value changes.
   */
  onValueChange?:
    | ((value: Value | null, eventDetails: NavigationMenuRoot.ChangeEventDetails) => void)
    | undefined;
  /**
   * How long to wait before opening the navigation popup. Specified in milliseconds.
   * @default 50
   */
  delay?: number | undefined;
  /**
   * How long to wait before closing the navigation popup. Specified in milliseconds.
   * @default 50
   */
  closeDelay?: number | undefined;
  /**
   * The orientation of the navigation menu.
   * @default 'horizontal'
   */
  orientation?: 'horizontal' | 'vertical' | undefined;
}

export interface NavigationMenuRootActions {
  unmount: () => void;
  close: () => void;
}

export type NavigationMenuRootChangeEventReason =
  | typeof REASONS.triggerPress
  | typeof REASONS.triggerHover
  | typeof REASONS.outsidePress
  | typeof REASONS.listNavigation
  | typeof REASONS.focusOut
  | typeof REASONS.escapeKey
  | typeof REASONS.linkPress
  | typeof REASONS.imperativeAction
  | typeof REASONS.none;

export type NavigationMenuRootChangeEventDetails =
  BaseUIChangeEventDetails<NavigationMenuRoot.ChangeEventReason> & {
    /** Prevents the popup from unmounting until the `unmount` action is called. */
    preventUnmountOnClose: () => void;
  };

export namespace NavigationMenuRoot {
  export type State = NavigationMenuRootState;
  export type Props<TValue = any> = NavigationMenuRootProps<TValue>;
  export type Value<TValue = any> = TValue | null;
  export type Actions = NavigationMenuRootActions;
  export type ChangeEventReason = NavigationMenuRootChangeEventReason;
  export type ChangeEventDetails = NavigationMenuRootChangeEventDetails;
}
