'use client';
import * as React from 'react';
import { isElement } from '@floating-ui/utils/dom';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { mergeObjects } from '@base-ui/utils/mergeObjects';
import { useAnchorPositioning } from '../../internals/useAnchorPositioning';
import type {
  Side,
  Align,
  UseAnchorPositioningSharedParameters,
} from '../../internals/useAnchorPositioning';
import type { BaseUIComponentProps } from '../../internals/types';
import { POPUP_COLLISION_AVOIDANCE } from '../../internals/constants';
import { ToastPositionerContext } from './ToastPositionerContext';
import { useFloatingRootStore } from '../../utils/popups/floating-root/useFloatingRootStore';
import { NOOP } from '../../internals/noop';
import { mergeProps } from '../../merge-props';
import { mergeClassNames } from '../../merge-props/mergeProps';
import { resolveClassName } from '../../utils/resolveClassName';
import { resolveStyle } from '../../utils/resolveStyle';
import type { ToastObject } from '../useToastManager';
import { useToastProviderContext } from '../provider/ToastProviderContext';
import { usePositioner } from '../../utils/popups/positioning/usePositioner';
import * as ToastRootCssVars from '../root/ToastRootCssVars';

/**
 * Positions the toast against the anchor.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Toast](https://base-ui.com/react/components/toast)
 */
export const ToastPositioner = React.forwardRef(function ToastPositioner(
  componentProps: ToastPositioner.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { toast, ...props } = componentProps;

  const store = useToastProviderContext();

  const {
    anchor: toastAnchor,
    positionMethod: toastPositionMethod,
    side: toastSide,
    align: toastAlign,
    sideOffset: toastSideOffset,
    alignOffset: toastAlignOffset,
    collisionBoundary: toastCollisionBoundary,
    collisionPadding: toastCollisionPadding,
    arrowPadding: toastArrowPadding,
    sticky: toastSticky,
    disableAnchorTracking: toastDisableAnchorTracking,
    collisionAvoidance: toastCollisionAvoidance,
    render: toastRender,
    className: toastClassName,
    style: toastStyle,
    ...toastElementProps
  } = (toast.positionerProps ?? EMPTY_OBJECT) as NonNullable<typeof toast.positionerProps>;

  const {
    anchor: anchorProp = toastAnchor,
    positionMethod = toastPositionMethod,
    side = toastSide ?? 'top',
    align = toastAlign ?? 'center',
    sideOffset = toastSideOffset,
    alignOffset = toastAlignOffset,
    collisionBoundary = toastCollisionBoundary,
    collisionPadding = toastCollisionPadding,
    arrowPadding = toastArrowPadding,
    sticky = toastSticky,
    disableAnchorTracking = toastDisableAnchorTracking,
    collisionAvoidance = toastCollisionAvoidance ?? POPUP_COLLISION_AVOIDANCE,
    render = toastRender,
    className,
    style,
    ...elementProps
  } = props;

  const [positionerElement, setPositionerElement] = React.useState<HTMLDivElement | null>(null);

  const domIndex = store.useState('toastIndex', toast.id);
  const visibleIndex = store.useState('toastVisibleIndex', toast.id);

  const anchor = isElement(anchorProp) ? anchorProp : null;

  const floatingRootStore = useFloatingRootStore({
    open: true,
    onOpenChange: NOOP,
    elements: {
      positionerElement,
      anchor,
    },
  });

  const positioning = useAnchorPositioning({
    anchor,
    positionMethod,
    interactionStore: floatingRootStore,
    mounted: true,
    side,
    sideOffset,
    align,
    alignOffset,
    collisionBoundary,
    collisionPadding,
    sticky,
    arrowPadding,
    disableAnchorTracking,
    collisionAvoidance,
  });

  const state: ToastPositionerState = {
    side: positioning.side,
    align: positioning.align,
    anchorHidden: positioning.anchorHidden,
  };

  const mergedProps = {
    ...mergeProps<'div'>(toastElementProps, elementProps),
    render,
    className: mergeClassNames(
      resolveClassName(toastClassName, state),
      resolveClassName(className, state),
    ),
    style: mergeObjects(resolveStyle(toastStyle, state), resolveStyle(style, state)),
  };

  const element = usePositioner(mergedProps, state, {
    styles: {
      ...positioning.positionerStyles,
      [ToastRootCssVars.index as string]:
        toast.transitionStatus === 'ending' ? domIndex : visibleIndex,
    },
    transitionStatus: toast.transitionStatus,
    refs: [forwardedRef, setPositionerElement],
  });

  return (
    <ToastPositionerContext.Provider value={positioning}>{element}</ToastPositionerContext.Provider>
  );
});

export interface ToastPositionerState {
  /**
   * The side of the anchor the component is placed on.
   */
  side: Side;
  /**
   * The alignment of the component relative to the anchor.
   */
  align: Align;
  /**
   * Whether the anchor element is hidden.
   */
  anchorHidden: boolean;
}

export interface ToastPositionerProps
  extends
    BaseUIComponentProps<'div', ToastPositionerState>,
    Omit<UseAnchorPositioningSharedParameters, 'side' | 'anchor'> {
  /**
   * An element to position the toast against.
   */
  anchor?: Element | null | undefined;
  /**
   * Which side of the anchor element to align the toast against.
   * May automatically change to avoid collisions.
   * @default 'top'
   */
  side?: Side | undefined;
  /**
   * The toast object associated with the positioner.
   */
  toast: ToastObject<any>;
}

export namespace ToastPositioner {
  export type State = ToastPositionerState;
  export type Props = ToastPositionerProps;
}
