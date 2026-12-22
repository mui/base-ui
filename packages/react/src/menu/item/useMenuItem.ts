'use client';
import * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import { useMergedRefs } from '@base-ui/utils/useMergedRefs';
import { useCompositeListItem } from '../../internals/composite/list/useCompositeListItem';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';
import { useBaseUiId } from '../../internals/useBaseUiId';
import { useButton } from '../../internals/use-button';
import { useRenderElement } from '../../internals/useRenderElement';
import { mergeProps } from '../../merge-props';
import type { HTMLProps } from '../../internals/types';
import { useMenuRootContext } from '../root/MenuRootContext';
import { itemMapping } from '../utils/stateAttributesMapping';
import { useMenuItemCommonProps } from './useMenuItemCommonProps';
import type { UseMenuItemCommonPropsParameters } from './useMenuItemCommonProps';

export function useMenuItem(params: UseMenuItemParameters): UseMenuItemReturnValue {
  const { closeOnClick, disabled, highlighted, id, nativeButton, isSubmenuTrigger } = params;

  const itemRef = React.useRef<HTMLElement | null>(null);

  const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled: true,
    native: nativeButton,
    composite: true,
  });

  const commonProps = useMenuItemCommonProps({
    closeOnClick,
    highlighted,
    id,
    itemRef,
    isSubmenuTrigger,
  });

  function getItemProps(externalProps?: HTMLProps): HTMLProps {
    return mergeProps<'div'>(commonProps, externalProps, getButtonProps);
  }

  return { getItemProps, itemRef: useMergedRefs(itemRef, buttonRef) };
}

/**
 * `useMenuItem` for an item of the nearest menu, with the list registration and store state every
 * such item needs.
 */
export function useRegularMenuItem(
  params: UseRegularMenuItemParameters,
  forwardedRef: React.ForwardedRef<HTMLElement>,
): UseRegularMenuItemReturnValue {
  const { store } = useMenuRootContext();

  const listItem = useCompositeListItem({ guess: true, label: params.label });
  const id = useBaseUiId(params.id);

  const rootDisabled = store.useState('disabled');
  const highlighted = store.useState('isActive', listItem.index);
  const itemProps = store.useState('itemProps');

  const disabled = params.disabled || rootDisabled;

  const { getItemProps, itemRef } = useMenuItem({
    closeOnClick: params.closeOnClick,
    disabled,
    highlighted,
    id,
    nativeButton: params.nativeButton,
  });

  return {
    disabled,
    highlighted,
    itemProps,
    getItemProps,
    ref: [itemRef, forwardedRef, listItem.ref],
  };
}

export function useSelectableMenuItem(
  componentProps: Record<string, any>,
  forwardedRef: React.ForwardedRef<HTMLElement>,
  checked: boolean,
  role: 'menuitemcheckbox' | 'menuitemradio',
  Context: React.Context<any>,
  onPress: (details: any) => void,
  extraDisabled = false,
) {
  const {
    render,
    className,
    id: idProp,
    label,
    nativeButton = false,
    disabled: disabledProp = false,
    closeOnClick = false,
    checked: checkedProp,
    onCheckedChange,
    value,
    style,
    ...elementProps
  } = componentProps;

  const { disabled, highlighted, itemProps, getItemProps, ref } = useRegularMenuItem(
    { label, id: idProp, disabled: disabledProp || extraDisabled, closeOnClick, nativeButton },
    forwardedRef,
  );

  const state = React.useMemo(
    () => ({
      disabled,
      highlighted,
      checked,
    }),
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

  return React.createElement(Context.Provider, { value: state }, element);
}

export interface UseRegularMenuItemParameters extends Pick<
  UseMenuItemParameters,
  'closeOnClick' | 'disabled' | 'id' | 'nativeButton'
> {
  /**
   * Overrides the text used for keyboard text navigation and filtering.
   */
  label: string | undefined;
}

export interface UseRegularMenuItemReturnValue extends Pick<
  UseMenuItemReturnValue,
  'getItemProps'
> {
  /**
   * Whether the item or its menu is disabled.
   */
  disabled: boolean;
  /**
   * Whether the item is highlighted.
   */
  highlighted: boolean;
  /**
   * The list navigation props of the menu.
   */
  itemProps: HTMLProps;
  /**
   * The refs to attach to the item's element.
   */
  ref: React.Ref<HTMLElement>[];
}

export interface UseMenuItemParameters extends Omit<UseMenuItemCommonPropsParameters, 'itemRef'> {
  /**
   * Whether the component should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the component renders a native `<button>` element when replacing it
   * via the `render` prop.
   * Set to `false` if the rendered element is not a button (for example, `<div>`).
   * @default false
   */
  nativeButton: boolean;
}

export interface UseMenuItemReturnValue {
  /**
   * Resolver for the root slot's props.
   * @param externalProps event handlers for the root slot
   * @returns props that should be spread on the root slot
   */
  getItemProps: (externalProps?: HTMLProps) => HTMLProps;
  /**
   * The ref to the component's root DOM element.
   */
  itemRef: React.RefCallback<HTMLElement> | null;
}

export interface UseMenuItemState {}
