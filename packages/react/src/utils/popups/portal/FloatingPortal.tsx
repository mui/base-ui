'use client';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { isNode } from '@floating-ui/utils/dom';
import { NOOP } from '@base-ui/utils/empty';
import { useId } from '@base-ui/utils/useId';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { FocusGuard } from '../focus/FocusGuard';
import { createAttribute } from '../createAttribute';
import { useRenderElement } from '../../../internals/useRenderElement';
import type { UseRenderElementComponentProps } from '../../../internals/useRenderElement';
import { ownerVisuallyHidden } from '../../../internals/constants';
import type { BaseUIComponentProps } from '../../../internals/types';
import { createFlushBeforePaint } from '../../../internals/createFlushBeforePaint';

export type PortalGuardHandler = (event: React.FocusEvent, isAfter: boolean) => void;

const PortalContext = React.createContext<{
  portalNode: HTMLElement | null;
  /** The guards at the portal's place in the React tree, rendered while there is a handler. */
  beforeGuardRef: React.RefObject<HTMLSpanElement | null>;
  afterGuardRef: React.RefObject<HTMLSpanElement | null>;
  /** Sets how the guards move focus into and past a non-modal popup while it is open. */
  setGuardHandler: React.Dispatch<React.SetStateAction<PortalGuardHandler | null>>;
}>({
  portalNode: null,
  beforeGuardRef: { current: null },
  afterGuardRef: { current: null },
  setGuardHandler: NOOP,
});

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
  const parentPortalNode = usePortalContext().portalNode;

  const [containerElement, setContainerElement] = React.useState<HTMLElement | ShadowRoot | null>(
    null,
  );
  const [portalNode, setPortalNode] = React.useState<HTMLElement | null>(null);
  const setPortalNodeRef = useStableCallback((node: HTMLElement | null) => {
    if (node !== null) {
      // the useIsoLayoutEffect below watching containerProp / parentPortalNode
      // sets setPortalNode(null) when the container becomes null or changes.
      // So even though the ref callback now ignores null, the portal node still gets cleared.
      setPortalNode(node);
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
    portalSubtree =
      portalProps && typeof portalElement.type === 'string' && attr in portalProps ? (
        ReactDOM.createPortal(
          // The content is portaled from inside `portalElement`: from outside, React dispatches
          // bubbling events to the ancestors twice. It is appended, as a `render` element's own
          // children replace a `children` prop.
          React.cloneElement(portalElement, undefined, portalProps.children, content),
          containerElement,
        )
      ) : (
        // Only a host element that received the portal props is known to render the content as
        // its child, so the content stays outside anything else.
        <React.Fragment>
          {ReactDOM.createPortal(portalElement, containerElement)}
          {content}
        </React.Fragment>
      );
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

  const beforeGuardRef = React.useRef<HTMLSpanElement>(null);
  const afterGuardRef = React.useRef<HTMLSpanElement>(null);
  const [guardHandler, setGuardHandler] = React.useState<PortalGuardHandler | null>(null);

  const portalContextValue = React.useMemo(
    () => ({ portalNode, beforeGuardRef, afterGuardRef, setGuardHandler }),
    [portalNode],
  );

  return (
    <PortalContext.Provider value={portalContextValue}>
      {portalSubtree}
      {guardHandler && (
        <React.Fragment>
          <FocusGuard
            data-type="outside"
            ref={beforeGuardRef}
            onFocus={(event) => guardHandler(event, false)}
          />
          <span role={portalOwnerRole} aria-owns={portalNodeId} style={ownerVisuallyHidden} />
          <FocusGuard
            data-type="outside"
            ref={afterGuardRef}
            onFocus={(event) => guardHandler(event, true)}
          />
        </React.Fragment>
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
