'use client';
import * as React from 'react';
import { useMenuRootContext } from '../root/MenuRootContext';
import { useRegularMenuItem } from '../item/useMenuItem';
import { useRenderElement } from '../../internals/useRenderElement';
import type { BaseUIComponentProps, NonNativeButtonProps } from '../../internals/types';
import { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';
import { REASONS } from '../../internals/reasons';

/**
 * A menu item inside a `<Menu.SubmenuRoot>` that closes the current submenu and returns focus to
 * its trigger in the parent menu.
 * Renders a `<div>` element.
 *
 * Documentation: [Base UI Menu](https://base-ui.com/react/components/menu)
 */
export const MenuSubmenuBack = React.forwardRef(function MenuSubmenuBack(
  componentProps: MenuSubmenuBack.Props,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    render,
    className,
    style,
    id: idProp,
    label,
    nativeButton = false,
    disabled: disabledProp = false,
    ...elementProps
  } = componentProps;

  const context = useMenuRootContext(true);
  if (context?.parent.type !== 'menu') {
    throw new Error('Base UI: <Menu.SubmenuBack> must be placed in <Menu.SubmenuRoot>.');
  }

  const { store } = context;

  const { disabled, highlighted, itemProps, getItemProps, ref } = useRegularMenuItem(
    { label, id: idProp, disabled: disabledProp, closeOnClick: false, nativeButton },
    forwardedRef,
  );

  const state: MenuSubmenuBackState = {
    disabled,
    highlighted,
  };

  return useRenderElement('div', componentProps, {
    state,
    ref,
    props: [
      itemProps,
      {
        onClick(event: React.MouseEvent) {
          if (disabled || event.defaultPrevented) {
            return;
          }
          store.setOpen(false, createChangeEventDetails(REASONS.closePress, event.nativeEvent));
        },
      },
      elementProps,
      getItemProps,
    ],
  });
});

export interface MenuSubmenuBackState {
  /**
   * Whether the item should ignore user interaction.
   */
  disabled: boolean;
  /**
   * Whether the item is highlighted.
   */
  highlighted: boolean;
}

export interface MenuSubmenuBackProps
  extends NonNativeButtonProps, BaseUIComponentProps<'div', MenuSubmenuBackState> {
  /**
   * The click handler for the back item.
   */
  onClick?: BaseUIComponentProps<'div', MenuSubmenuBackState>['onClick'] | undefined;
  /**
   * Whether the component should ignore user interaction.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Overrides the text used for keyboard text navigation and filtering.
   * Falls back to the rendered text when not provided.
   */
  label?: string | undefined;
  /**
   * @ignore
   */
  id?: string | undefined;
}

export namespace MenuSubmenuBack {
  export type Props = MenuSubmenuBackProps;
  export type State = MenuSubmenuBackState;
}
