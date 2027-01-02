'use client';
import * as React from 'react';
import type { BaseUIComponentProps, HTMLProps } from '../../internals/types';
import { useSelectRootContext } from '../root/SelectRootContext';
import { useSelectPositionerContext } from '../positioner/SelectPositionerContext';
import { useRenderElement } from '../../internals/useRenderElement';
import { styleDisableScrollbar } from '../../utils/styles';
import { LIST_FUNCTIONAL_STYLES } from '../popup/utils';
import { useSelectFilterImpl } from '../filter-root/SelectFilterContext';
import { useLabelableContext } from '../../internals/labelable-provider/LabelableContext';
import { resolveAriaLabelledBy } from '../../utils/resolveAriaLabelledBy';
import { resolvePopupLabel } from '../../internals/resolvePopupLabel';

export const SelectListPlain = React.forwardRef(function SelectList(
  componentProps: SelectList.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const store = useSelectRootContext();
  const multiple = store.useState('multiple');
  const readOnly = store.useField('readOnly');
  const { alignItemWithTriggerActive } = useSelectPositionerContext();
  const { labelId: fieldLabelId } = useLabelableContext();

  const hasScrollArrows = store.useField('hasScrollArrows');
  const openMethod = store.useField('openMethod');
  const id = store.useField('id');
  const labelId = store.useField('labelId');
  const triggerElement = store.useField('triggerElement');

  const defaultProps: HTMLProps = {
    id: `${id}-list`,
    role: 'listbox',
    'aria-multiselectable': multiple || undefined,
    'aria-readonly': readOnly || undefined,
    'aria-labelledby': resolvePopupLabel(
      componentProps,
      null,
      resolveAriaLabelledBy(fieldLabelId, labelId) ?? triggerElement?.id ?? null,
    ),
    onScroll(event) {
      store.context.scrollHandlerRef.current?.(event.currentTarget);
    },
    ...(alignItemWithTriggerActive && {
      style: LIST_FUNCTIONAL_STYLES,
    }),
    className:
      hasScrollArrows && openMethod !== 'touch' ? styleDisableScrollbar.className : undefined,
  };

  const setListElement = store.useStateSetter('listElement');

  return useRenderElement('div', componentProps, {
    ref: [forwardedRef, setListElement],
    props: [defaultProps, componentProps],
  });
});

/**
 * A container for the select items.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Select](https://base-ui.com/react/components/select)
 */
export const SelectList = React.forwardRef(function SelectList(
  props: SelectList.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const List = useSelectFilterImpl()?.List ?? SelectListPlain;
  return <List {...props} ref={forwardedRef} />;
});

export interface SelectListProps extends BaseUIComponentProps<'div', SelectListState> {}

export interface SelectListState {}

export namespace SelectList {
  export type Props = SelectListProps;
  export type State = SelectListState;
}
