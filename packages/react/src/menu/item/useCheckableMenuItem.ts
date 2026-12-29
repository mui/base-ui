'use client';
import * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import type { BaseUIComponentProps, NonNativeButtonProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import type { MenuRoot } from '../root/MenuRoot';
import { itemMapping } from '../utils/stateAttributesMapping';
import { useRegularMenuItem } from './useMenuItem';

/**
 * Renders a checkbox or radio item. The part passes the props that are left once it has read its
 * own, such as `value`.
 */
export function useCheckableMenuItem(
  componentProps: CheckableMenuItemProps,
  forwardedRef: React.ForwardedRef<HTMLElement>,
  role: 'menuitemcheckbox' | 'menuitemradio',
  checked: boolean,
  onPress: (eventDetails: MenuRoot.ChangeEventDetails) => void,
) {
  const {
    render,
    className,
    id,
    label,
    nativeButton = false,
    disabled: disabledProp = false,
    closeOnClick = false,
    style,
    ...elementProps
  } = componentProps;

  const { disabled, highlighted, itemProps, getItemProps, ref } = useRegularMenuItem(
    { label, id, disabled: disabledProp, closeOnClick, nativeButton },
    forwardedRef,
  );

  const state: CheckableMenuItemState = React.useMemo(
    () => ({ disabled, highlighted, checked }),
    [disabled, highlighted, checked],
  );

  const element = useRenderElement('div', componentProps, {
    state,
    stateAttributesMapping: itemMapping,
    props: [
      itemProps,
      {
        role,
        'aria-checked': checked,
        onClick(event: React.MouseEvent) {
          onPress(
            createChangeEventDetails(REASONS.itemPress, event.nativeEvent, undefined, {
              preventUnmountOnClose: NOOP,
            }),
          );
        },
      },
      elementProps,
      getItemProps,
    ],
    ref,
  });

  return { element, state };
}

interface CheckableMenuItemState {
  disabled: boolean;
  highlighted: boolean;
  checked: boolean;
}

interface CheckableMenuItemProps
  extends NonNativeButtonProps, BaseUIComponentProps<'div', CheckableMenuItemState> {
  label?: string | undefined;
  disabled?: boolean | undefined;
  closeOnClick?: boolean | undefined;
}
