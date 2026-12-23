'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useGroupLabelId } from '../../internals/virtualization/useGroupLabelId';
import { useComboboxGroupContext } from '../group/ComboboxGroupContext';
import { useVirtualizerGroupHeader } from '../../virtualizer/host';
import { useRenderElement } from '../../internals/useRenderElement';

/**
 * An accessible label that is automatically associated with its parent group.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Combobox](https://base-ui.com/react/components/combobox)
 */
export const ComboboxGroupLabel = React.forwardRef(function ComboboxGroupLabel(
  componentProps: ComboboxGroupLabel.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { render, className, style, id: idProp, ...elementProps } = componentProps;

  // Inside a virtualizer, no `<Combobox.Group>` surrounds the label.
  const isVirtualized = useVirtualizerGroupHeader() != null;
  const setLabelId = useComboboxGroupContext(isVirtualized);
  const id = useGroupLabelId('Combobox', componentProps, setLabelId);

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [{ id, 'aria-hidden': true }, elementProps],
  });

  return element;
});

export interface ComboboxGroupLabelState {}

export interface ComboboxGroupLabelProps extends BaseUIComponentProps<
  'div',
  ComboboxGroupLabelState
> {}

export namespace ComboboxGroupLabel {
  export type State = ComboboxGroupLabelState;
  export type Props = ComboboxGroupLabelProps;
}
