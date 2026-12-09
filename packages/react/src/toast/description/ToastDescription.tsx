'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useToastLabelElement, useToastLabelPart } from '../utils/useToastLabelPart';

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
  const {
    render,
    className,
    style,
    id: idProp,
    children: childrenProp,
    ...elementProps
  } = componentProps;

  const { id, children, type, setId } = useToastLabelPart(componentProps, 'description');

  const state: ToastDescriptionState = { type };

  const element = useRenderElement('p', componentProps, {
    ref: forwardedRef,
    state,
    props: { ...elementProps, id, children },
  });

  return useToastLabelElement(element, id, setId);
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
