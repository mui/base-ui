'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useToastLabelPart } from '../utils/useToastLabelPart';

/**
 * A paragraph with additional information about the toast,
 * or its whole message when it has no title.
 * Renders a `<p>` element.
 *
 * Documentation: [Base UI Toast](https://base-ui.com/react/components/toast)
 */
export const ToastDescription = React.forwardRef(function ToastDescription(
  componentProps: ToastDescription.Props,
  forwardedRef: React.ForwardedRef<HTMLParagraphElement>,
) {
  return useToastLabelPart(componentProps, forwardedRef, 'p');
});

export interface ToastDescriptionState {
  /**
   * The type of the toast.
   */
  type: string | undefined;
}

export interface ToastDescriptionProps extends BaseUIComponentProps<'p', ToastDescriptionState> {}

export namespace ToastDescription {
  export type State = ToastDescriptionState;
  export type Props = ToastDescriptionProps;
}
