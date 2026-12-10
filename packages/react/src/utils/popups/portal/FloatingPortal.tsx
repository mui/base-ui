'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { isNode } from '@floating-ui/utils/dom';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { mergeCleanups } from '@base-ui/utils/mergeCleanups';
import { useId } from '@base-ui/utils/useId';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { FocusGuard } from '../focus/FocusGuard';
import {
  enableFocusInside,
  disableFocusInside,
  getPreviousTabbable,
  getNextTabbable,
  isOutsideEvent,
} from '../focus/tabbable';
import { createChangeEventDetails } from '../../../internals/createBaseUIEventDetails';
import { REASONS } from '../../../internals/reasons';
import { createAttribute } from '../createAttribute';
import { useRenderElement } from '../../../internals/useRenderElement';
import type { UseRenderElementComponentProps } from '../../../internals/useRenderElement';
import { ownerVisuallyHidden } from '../../../internals/constants';
import type { BaseUIComponentProps } from '../../../internals/types';
import { createFlushBeforePaint } from '../../../internals/createFlushBeforePaint';

type FocusManagerState = null | {
  modal: boolean;
  open: boolean;
  onOpenChange(
    open: boolean,
    data?: { reason?: string | undefined; event?: Event | undefined },
  ): void;
  domReference: Element | null;
  closeOnFocusOut: boolean;
};

const PortalContext = React.createContext<null | {
  portalNode: HTMLElement | null;
  setFocusManagerState: React.Dispatch<React.SetStateAction<FocusManagerState>>;
  beforeInsideRef: React.RefObject<HTMLSpanElement | null>;
  afterInsideRef: React.RefObject<HTMLSpanElement | null>;
  beforeOutsideRef: React.RefObject<HTMLSpanElement | null>;
  afterOutsideRef: React.RefObject<HTMLSpanElement | null>;
}>(null);

export const usePortalContext = () => React.useContext(PortalContext);

const attr = createAttribute('portal');
// A separate queue: a shared batch could run an animation completion that removes the container
// before this read commits.
const flushContainerUpdates = createFlushBeforePaint();

function PortalContent(props: { node: HTMLElement | null; children: React.ReactNode }) {
  const { node } = props;
  // This mounts together with its portal element, whose ref sets `node` only after the commit.
  // When the portal element is replaced (a new `render` element or container), this remounts
  // while `node` still holds the old element, which is removed in the same commit. Portaling
  // into it would mount `children` there and remount them once the new ref is set, so a
  // `node` present at mount is skipped.
  const [staleNode] = React.useState(node);
  return node && node !== staleNode ? ReactDOM.createPortal(props.children, node) : null;
}

// Reports when a component portal element renders the content it receives as `children`.
function PortalSlot(props: { onMount: () => () => void; children: React.ReactNode }) {
  const { onMount } = props;
  useIsoLayoutEffect(() => onMount(), [onMount]);
  return props.children;
}

export interface UseFloatingPortalNodeProps {
  ref?: React.Ref<HTMLDivElement> | undefined;
  container?:
    HTMLElement | ShadowRoot | null | React.RefObject<HTMLElement | ShadowRoot | null> | undefined;
  componentProps: UseRenderElementComponentProps<any>;
  elementProps?: React.HTMLAttributes<HTMLDivElement> | undefined;
  children?: React.ReactNode;
}

export interface UseFloatingPortalNodeResult {
  node: HTMLElement | null;
  /**
   * The `id` attribute of the portal node. On React 17 it is `undefined` until the `useId`
   * polyfill assigns it in an effect after the node has been created.
   */
  nodeId: string | undefined;
  subtree: React.ReactElement | null;
}

export function useFloatingPortalNode(
  props: UseFloatingPortalNodeProps,
): UseFloatingPortalNodeResult {
  const { ref, container: containerProp, componentProps, elementProps, children } = props;

  const uniqueId = useId();
  const portalContext = usePortalContext();
  const parentPortalNode = portalContext?.portalNode;

  const [containerElement, setContainerElement] = React.useState<HTMLElement | ShadowRoot | null>(
    null,
  );
  const [portalNode, setPortalNode] = React.useState<HTMLElement | null>(null);
  const slotMountsRef = React.useRef(0);
  const [contentInside, setContentInside] = React.useState(false);
  const trackSlot = useStableCallback(() => {
    slotMountsRef.current += 1;
    return () => {
      slotMountsRef.current -= 1;
    };
  });
  const setPortalNodeRef = useStableCallback((node: HTMLElement | null) => {
    if (node !== null) {
      // the useIsoLayoutEffect below watching containerProp / parentPortalNode
      // sets setPortalNode(null) when the container becomes null or changes.
      // So even though the ref callback now ignores null, the portal node still gets cleared.
      setPortalNode(node);
      // Layout effects inside an element run before its ref attaches.
      setContentInside(slotMountsRef.current === 1);
    }
  });

  const containerRef = React.useRef<HTMLElement | ShadowRoot | null>(null);
  const [containerCheck, setContainerCheck] = React.useState(0);
  const pendingResolveRef = React.useRef<(() => void) | null>(null);

  // Must run before the effect below, or a mount would consume its own pending resolve.
  useIsoLayoutEffect(() => {
    const resolve = pendingResolveRef.current;
    if (resolve) {
      pendingResolveRef.current = null;
      // The retry committed, so refs are attached. Resolve after cascading layout updates.
      flushContainerUpdates(resolve);
    }
  }, [containerCheck]);

  useIsoLayoutEffect(() => {
    // Wait for the container to be resolved if explicitly `null`.
    if (containerProp === null) {
      if (containerRef.current) {
        containerRef.current = null;
        setPortalNode(null);
        setContainerElement(null);
      }
      return undefined;
    }

    let cancelled = false;
    function resolveContainer() {
      if (cancelled) {
        return;
      }

      const resolvedContainer =
        (containerProp && (isNode(containerProp) ? containerProp : containerProp.current)) ??
        parentPortalNode ??
        document.body;

      if (containerRef.current !== resolvedContainer) {
        containerRef.current = resolvedContainer;
        setPortalNode(null);
        setContainerElement(resolvedContainer);
      }
    }

    if (containerProp && !isNode(containerProp) && !containerProp.current) {
      // Ancestor and later sibling refs attach after this effect. Wait for the retry to commit:
      // React defers it while it prepares a ViewTransition, and flushSync would cancel that.
      pendingResolveRef.current = resolveContainer;
      setContainerCheck((value) => value + 1);
    } else {
      resolveContainer();
    }

    return () => {
      cancelled = true;
      // A hidden Activity or Suspense subtree can unmount effects before the retry commits.
      if (pendingResolveRef.current === resolveContainer) {
        pendingResolveRef.current = null;
      }
    };
  }, [containerProp, parentPortalNode]);

  const portalElement = useRenderElement('div', componentProps, {
    ref: [ref, setPortalNodeRef],
    props: [
      {
        id: uniqueId,
        [attr]: '',
      },
      elementProps,
    ],
  });

  const portalProps = React.isValidElement<React.HTMLAttributes<HTMLElement>>(portalElement)
    ? portalElement.props
    : null;

  const content = <PortalContent node={portalNode}>{children}</PortalContent>;

  let portalSubtree: React.ReactElement | null = null;
  if (containerElement && portalElement) {
    // This `createPortal` call injects `portalElement` into the `container`.
    if (portalProps && typeof portalElement.type === 'string' && attr in portalProps) {
      portalSubtree = ReactDOM.createPortal(
        // The content is portaled from inside `portalElement`: from outside, React dispatches
        // bubbling events to the ancestors twice. It is appended, as a `render` element's own
        // children replace a `children` prop.
        React.cloneElement(portalElement, undefined, portalProps.children, content),
        containerElement,
      );
    } else {
      // A component that received the portal props and has no own children gets the content as
      // `children`. The content is portaled from there only if the component renders it once,
      // so a component that drops `children` keeps the content outside.
      const passContent =
        portalProps != null && attr in portalProps && portalProps.children == null;
      portalSubtree = (
        <React.Fragment>
          {ReactDOM.createPortal(
            passContent
              ? React.cloneElement(
                  portalElement,
                  undefined,
                  <PortalSlot onMount={trackSlot}>
                    <PortalContent node={contentInside ? portalNode : null}>
                      {children}
                    </PortalContent>
                  </PortalSlot>,
                )
              : portalElement,
            containerElement,
          )}
          <PortalContent node={contentInside ? null : portalNode}>{children}</PortalContent>
        </React.Fragment>
      );
    }
  }

  return {
    node: portalNode,
    // `id` and `render` props can override or remove the generated ID. Use the exact
    // rendered value so `aria-owns` never points at an ID absent from the DOM.
    nodeId: portalProps?.id,
    subtree: portalSubtree,
  };
}

/**
 * Portals the floating element into a given container element — by default,
 * outside of the app root and into the body.
 * This is necessary to ensure the floating element can appear outside any
 * potential parent containers that cause clipping (such as `overflow: hidden`),
 * while retaining its location in the React tree.
 * @see https://floating-ui.com/docs/FloatingPortal
 * @internal
 */
export const FloatingPortal = React.forwardRef(function FloatingPortal(
  componentProps: FloatingPortal.Props<any>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, children, container, portalOwnerRole, ...elementProps } =
    componentProps;

  const {
    node: portalNode,
    nodeId: portalNodeId,
    subtree: portalSubtree,
  } = useFloatingPortalNode({
    container,
    ref: forwardedRef,
    componentProps,
    elementProps,
    children,
  });

  const beforeOutsideRef = React.useRef<HTMLSpanElement>(null);
  const afterOutsideRef = React.useRef<HTMLSpanElement>(null);
  const beforeInsideRef = React.useRef<HTMLSpanElement>(null);
  const afterInsideRef = React.useRef<HTMLSpanElement>(null);

  const [focusManagerState, setFocusManagerState] = React.useState<FocusManagerState>(null);
  const focusInsideDisabledRef = React.useRef(false);

  const modal = focusManagerState?.modal;
  const open = focusManagerState?.open;

  const shouldRenderGuards =
    !!focusManagerState && !focusManagerState.modal && focusManagerState.open && !!portalNode;

  // https://codesandbox.io/s/tabbable-portal-f4tng?file=/src/TabbablePortal.tsx
  React.useEffect(() => {
    if (!portalNode || modal) {
      return undefined;
    }

    // Make sure elements inside the portal element are tabbable only when the
    // portal has already been focused, either by tabbing into a focus trap
    // element outside or using the mouse.
    function onFocus(event: FocusEvent) {
      if (!portalNode || !isOutsideEvent(event)) {
        return;
      }

      if (event.type === 'focusin') {
        // Focus can also arrive without a related target, such as when a popup in a sibling
        // portal returns focus after its focused element was removed.
        if (focusInsideDisabledRef.current) {
          enableFocusInside(portalNode);
          focusInsideDisabledRef.current = false;
        }
      } else if (event.relatedTarget) {
        disableFocusInside(portalNode);
        focusInsideDisabledRef.current = true;
      }
    }

    // Listen to the event on the capture phase so they run before the focus
    // trap elements onFocus prop is called.
    return mergeCleanups(
      addEventListener(portalNode, 'focusin', onFocus, true),
      addEventListener(portalNode, 'focusout', onFocus, true),
    );
  }, [portalNode, modal]);

  useIsoLayoutEffect(() => {
    if (!portalNode || open !== true || !focusInsideDisabledRef.current) {
      return;
    }

    // Restore tabbability before the focus manager's queued focus-on-open step runs.
    enableFocusInside(portalNode);
    focusInsideDisabledRef.current = false;
  }, [open, portalNode]);

  const portalContextValue = React.useMemo(
    () => ({
      beforeOutsideRef,
      afterOutsideRef,
      beforeInsideRef,
      afterInsideRef,
      portalNode,
      setFocusManagerState,
    }),
    [portalNode],
  );

  return (
    <PortalContext.Provider value={portalContextValue}>
      {portalSubtree}
      {shouldRenderGuards && (
        <FocusGuard
          data-type="outside"
          ref={beforeOutsideRef}
          onFocus={(event) => {
            if (isOutsideEvent(event, portalNode)) {
              beforeInsideRef.current?.focus();
            } else {
              const domReference = focusManagerState.domReference;
              const prevTabbable = getPreviousTabbable(domReference);
              prevTabbable?.focus();
            }
          }}
        />
      )}
      {shouldRenderGuards && (
        <span role={portalOwnerRole} aria-owns={portalNodeId} style={ownerVisuallyHidden} />
      )}
      {shouldRenderGuards && (
        <FocusGuard
          data-type="outside"
          ref={afterOutsideRef}
          onFocus={(event) => {
            if (isOutsideEvent(event, portalNode)) {
              afterInsideRef.current?.focus();
            } else {
              const domReference = focusManagerState.domReference;
              const nextTabbable = getNextTabbable(domReference);
              nextTabbable?.focus();

              if (focusManagerState.closeOnFocusOut) {
                focusManagerState.onOpenChange(
                  false,
                  createChangeEventDetails(REASONS.focusOut, event.nativeEvent),
                );
              }
            }
          }}
        />
      )}
    </PortalContext.Provider>
  );
});

export interface FloatingPortalState {}

export namespace FloatingPortal {
  export type State = FloatingPortalState;
  export interface Props<TState> extends BaseUIComponentProps<'div', TState> {
    /**
     * A parent element to render the portal element into.
     */
    container?: UseFloatingPortalNodeProps['container'] | undefined;
    /**
     * @ignore
     * The role for the hidden `aria-owns` owner element.
     */
    portalOwnerRole?: React.AriaRole | undefined;
  }
}
