'use client';
import * as React from 'react';
import { useDialogRootContext } from '../../dialog/root/DialogRootContext';
import type { TransitionStatus } from '../../internals/useTransitionStatus';
import { usePopupBackdrop } from '../../utils/popups/usePopupBackdrop';
import type { BaseUIComponentProps } from '../../internals/types';
import * as DrawerPopupCssVars from '../popup/DrawerPopupCssVars';
import * as DrawerBackdropCssVars from './DrawerBackdropCssVars';

function getBackdropStyle({ open }: { open: boolean }) {
  return {
    pointerEvents: !open ? 'none' : undefined,
    [DrawerBackdropCssVars.swipeProgress]: '0',
    [DrawerPopupCssVars.swipeStrength]: '1',
  } as React.CSSProperties;
}

/**
 * An overlay displayed beneath the popup.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Drawer](https://base-ui.com/react/components/drawer)
 */
export const DrawerBackdrop = React.forwardRef(function DrawerBackdrop(
  componentProps: DrawerBackdrop.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { forceRender = false, ...elementProps } = componentProps;

  const store = useDialogRootContext();
  const nested = store.useField('nested');

  return usePopupBackdrop(
    store,
    elementProps,
    [store.context.backdropRef, forwardedRef],
    getBackdropStyle,
    forceRender || !nested,
  );
});

export interface DrawerBackdropProps extends BaseUIComponentProps<'div', DrawerBackdropState> {
  /**
   * Whether the backdrop is forced to render even when nested.
   * @default false
   */
  forceRender?: boolean | undefined;
}

export interface DrawerBackdropState {
  /**
   * Whether the drawer is currently open.
   */
  open: boolean;
  /**
   * The transition status of the component.
   */
  transitionStatus: TransitionStatus;
}

export namespace DrawerBackdrop {
  export type Props = DrawerBackdropProps;
  export type State = DrawerBackdropState;
}
