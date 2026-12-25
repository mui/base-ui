'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useToastLabelPart } from '../utils/useToastLabelPart';

/**
 * A heading that labels the toast.
 * Shows the `title` of the toast unless it has children of its own.
 * Renders an `<h2>` element.
 *
 * Documentation: [Base UI Toast](https://base-ui.com/react/components/toast)
 */
export const ToastTitle = React.forwardRef(function ToastTitle(
  componentProps: ToastTitle.Props,
  forwardedRef: React.ForwardedRef<HTMLHeadingElement>,
) {
  return useToastLabelPart(componentProps, forwardedRef, 'h2');
});

export interface ToastTitleState {
  /**
   * The type of the toast, from its `type` option.
   * It's `undefined` when the toast has no type.
   */
  type: string | undefined;
}

export interface ToastTitleProps extends BaseUIComponentProps<'h2', ToastTitleState> {}

export namespace ToastTitle {
  export type State = ToastTitleState;
  export type Props = ToastTitleProps;
}
