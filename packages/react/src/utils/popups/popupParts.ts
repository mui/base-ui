'use client';
import type * as React from 'react';
import type { ReactStore, Store } from '@base-ui/utils/store';
import type { Align, Side } from '../../internals/useAnchorPositioning';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { useOpenChangeComplete } from '../../internals/useOpenChangeComplete';
import { useRenderElement } from '../../internals/useRenderElement';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { useRegisteredLabelId } from '../useRegisteredLabelId';
import { useStoreIdSetter } from '../useStoreIdSetter';
import { popupStateMapping, popupTransitionStateMapping } from './popupStateMapping';
import type { PopupStoreContext, PopupStoreSelectors, PopupStoreState } from './store';

function getElementProps<ElementType extends React.ElementType, State>(
  componentProps: BaseUIComponentProps<ElementType, State>,
) {
  const { render, className, style, ...elementProps } = componentProps;
  return elementProps;
}

interface PopupArrowPositionerContext<SideType extends Side | 'none' = Side> {
  side: SideType;
  align: Align;
  arrowRef: React.Ref<Element>;
  arrowUncentered: boolean;
  arrowStyles: React.CSSProperties;
}

interface PopupArrowBaseState<SideType extends Side | 'none' = Side> {
  open: boolean;
  side: SideType;
  align: Align;
  uncentered: boolean;
}

interface UsePopupArrowOptions<Extra extends Record<string, any> = {}> {
  state?: Extra | undefined;
  extraProps?: HTMLProps<HTMLDivElement> | undefined;
}

export function usePopupArrow<
  SideType extends Side | 'none',
  Extra extends Record<string, any> = {},
>(
  componentProps: BaseUIComponentProps<'div', NoInfer<PopupArrowBaseState<SideType> & Extra>>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
  open: boolean,
  positioner: PopupArrowPositionerContext<SideType>,
  options?: UsePopupArrowOptions<Extra>,
) {
  const { arrowRef, side, align, arrowUncentered, arrowStyles } = positioner;
  const state: PopupArrowBaseState<SideType> & Extra = {
    open,
    side,
    align,
    uncentered: arrowUncentered,
    ...(options?.state as Extra),
  };

  return useRenderElement('div', componentProps, {
    state,
    ref: [arrowRef, forwardedRef],
    props: [
      { style: arrowStyles, 'aria-hidden': true },
      options?.extraProps,
      getElementProps(componentProps),
    ],
    stateAttributesMapping: popupStateMapping,
  });
}

interface PopupBackdropState {
  open: boolean;
  transitionStatus: TransitionStatus;
}

interface UsePopupBackdropOptions {
  ref?: React.Ref<HTMLDivElement> | undefined;
  style?: React.CSSProperties | undefined;
  enabled?: boolean | undefined;
}

export function usePopupBackdrop(
  componentProps: BaseUIComponentProps<'div', PopupBackdropState>,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
  store: Pick<
    ReactStore<PopupStoreState<unknown>, PopupStoreContext<never>, PopupStoreSelectors>,
    'useState'
  >,
  options?: UsePopupBackdropOptions,
) {
  return useRenderElement('div', componentProps, {
    state: {
      open: store.useState('open'),
      transitionStatus: store.useState('transitionStatus'),
    },
    ref: [options?.ref, forwardedRef],
    stateAttributesMapping: popupTransitionStateMapping,
    props: [
      {
        role: 'presentation',
        hidden: !store.useState('mounted'),
        style: {
          userSelect: 'none',
          WebkitUserSelect: 'none',
          ...options?.style,
        },
      },
      getElementProps(componentProps),
    ],
    enabled: options?.enabled,
  });
}

export function usePopupOpenChangeComplete(
  store: {
    readonly context: {
      readonly popupRef: React.RefObject<HTMLElement | null>;
      readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined;
    };
  },
  open: boolean,
) {
  useOpenChangeComplete({
    open,
    ref: store.context.popupRef,
    onComplete() {
      if (open) {
        store.context.onOpenChangeComplete?.(true);
      }
    },
  });
}

interface PopupLabelStoreState {
  titleElementId: string | undefined;
  descriptionElementId: string | undefined;
}

export function usePopupLabelElement<StoreState extends PopupLabelStoreState>(
  tag: 'h2',
  componentProps: BaseUIComponentProps<'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6', {}>,
  forwardedRef: React.ForwardedRef<HTMLHeadingElement>,
  store: Store<StoreState>,
  key: 'titleElementId' | 'descriptionElementId',
): React.ReactElement;
export function usePopupLabelElement<StoreState extends PopupLabelStoreState>(
  tag: 'p',
  componentProps: BaseUIComponentProps<'p', {}>,
  forwardedRef: React.ForwardedRef<HTMLParagraphElement>,
  store: Store<StoreState>,
  key: 'titleElementId' | 'descriptionElementId',
): React.ReactElement;
export function usePopupLabelElement<StoreState extends PopupLabelStoreState>(
  tag: 'h2' | 'p',
  componentProps: BaseUIComponentProps<'h2' | 'p', {}>,
  forwardedRef: React.ForwardedRef<HTMLHeadingElement | HTMLParagraphElement>,
  store: Store<StoreState>,
  key: 'titleElementId' | 'descriptionElementId',
) {
  const { render, className, style, id: idProp, ...elementProps } = componentProps;
  const setLabelId = useStoreIdSetter(store as Store<PopupLabelStoreState>, key);
  const id = useRegisteredLabelId(componentProps, setLabelId);

  return useRenderElement(tag, componentProps, {
    ref: forwardedRef,
    props: [{ id }, elementProps],
  });
}
