'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useGroupLabelId } from '../../internals/virtualization/useGroupLabelId';
import { useVirtualizerGroupHeader } from '../../virtualizer/host';
import { useSelectGroupContext } from '../group/SelectGroupContext';
import { useRenderElement } from '../../internals/useRenderElement';

/**
 * An accessible label that is automatically associated with its parent group.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Select](https://base-ui.com/react/components/select)
 */
export const SelectGroupLabel = React.forwardRef(function SelectGroupLabel(
  componentProps: SelectGroupLabel.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { id: idProp, ...elementProps } = componentProps;

  // Inside a virtualizer, no `<Select.Group>` surrounds the label.
  const isVirtualized = useVirtualizerGroupHeader() != null;
  const groupContext = useSelectGroupContext(isVirtualized);
  const id = useGroupLabelId('Select', componentProps, groupContext?.setLabelId);

  return useRenderElement('div', elementProps, {
    ref: forwardedRef,
    props: [{ id, 'aria-hidden': true }, elementProps],
  });
});

export interface SelectGroupLabelState {}

export interface SelectGroupLabelProps extends BaseUIComponentProps<'div', SelectGroupLabelState> {}

export namespace SelectGroupLabel {
  export type State = SelectGroupLabelState;
  export type Props = SelectGroupLabelProps;
}
