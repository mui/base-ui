'use client';
import * as React from 'react';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useVirtualizedGroupWarning } from '../../internals/virtualization/useVirtualizedGroupWarning';
import { ListboxGroupContext } from './ListboxGroupContext';

/**
 * Groups related listbox items with the corresponding label.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Listbox](https://base-ui.com/react/components/listbox)
 */
export const ListboxGroup = React.forwardRef(function ListboxGroup(
  componentProps: ListboxGroup.Props,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;

  if (process.env.NODE_ENV !== 'production') {
    // The build-time environment never changes during a component's lifetime.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useVirtualizedGroupWarning('Listbox');
  }

  const [labelId, setLabelId] = React.useState<string | undefined>();

  const contextValue: ListboxGroupContext = React.useMemo(
    () => ({
      setLabelId,
    }),
    [setLabelId],
  );

  const element = useRenderElement('div', componentProps, {
    ref: forwardedRef,
    props: [
      {
        role: 'group',
        'aria-labelledby': labelId,
      },
      elementProps,
    ],
  });

  return (
    <ListboxGroupContext.Provider value={contextValue}>{element}</ListboxGroupContext.Provider>
  );
});

export interface ListboxGroupState {}
export interface ListboxGroupProps extends BaseUIComponentProps<'div', ListboxGroupState> {}

export namespace ListboxGroup {
  export type State = ListboxGroupState;
  export type Props = ListboxGroupProps;
}
