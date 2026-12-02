'use client';
import type * as React from 'react';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import type { BaseUIComponentProps } from '../../internals/types';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { useMenuRootContext } from '../root/MenuRootContext';
import type { MenuItem } from './MenuItem';
import { REGULAR_ITEM, useMenuItem } from './useMenuItem';

export function useRegularMenuItem<State>(
  componentProps: BaseUIComponentProps<'div', State> &
    Pick<MenuItem.Props, 'label' | 'disabled' | 'nativeButton' | 'closeOnClick'>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
  defaultCloseOnClick: boolean,
  groupDisabled = false,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    label,
    disabled: disabledProp,
    nativeButton = false,
    closeOnClick = defaultCloseOnClick,
    ...elementProps
  } = componentProps;
  const { store } = useMenuRootContext();
  const listItem = useCompositeListItem({ guess: true, label });
  const id = useBaseUiId(idProp);
  const rootDisabled = store.useState('disabled');
  const highlighted = store.useState('isActive', listItem.index);
  const nodeId = store.useState('popupNodeId');
  const itemProps = store.useState('itemProps');
  const disabled = disabledProp || groupDisabled || rootDisabled;
  const { getItemProps, itemRef } = useMenuItem({
    closeOnClick,
    disabled,
    highlighted,
    id,
    store,
    nativeButton,
    nodeId,
    itemMetadata: REGULAR_ITEM,
  });

  const ref: React.Ref<HTMLElement>[] = [itemRef, forwardedRef, listItem.ref];
  return { disabled, highlighted, itemProps, elementProps, getItemProps, ref };
}
