'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useToastLabelPart } from '../utils/useToastLabelPart';

/**
 * A paragraph with additional information about the toast.
 * Shows the `description` of the toast unless it has children of its own.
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
   * The type of the toast, from its `type` option.
   * It's `undefined` when the toast has no type.
   */
  type: string | undefined;
}

export interface ToastDescriptionProps extends BaseUIComponentProps<'p', ToastDescriptionState> {}

export namespace ToastDescription {
  export type State = ToastDescriptionState;
  export type Props = ToastDescriptionProps;
}
