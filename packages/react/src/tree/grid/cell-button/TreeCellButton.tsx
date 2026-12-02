'use client';
import * as React from 'react';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps, NativeButtonProps } from '../../../internals/types';
import { useRenderElement } from '../../../internals/useRenderElement';
import { useButton } from '../../../internals/use-button';
import { ACTION_CONTROL_KEYS, useTreeCellControl } from '../utils/useTreeCellControl';
import type { TreeCellControlKeys } from '../cell-control/TreeCellControl';

const POPUP_TRIGGER_CONTROL_KEYS: Required<TreeCellControlKeys> = {
  ...ACTION_CONTROL_KEYS,
  vertical: 'control',
};

// Popup triggers such as `<Select.Trigger>` and `<Menu.Trigger>` open with the
// vertical arrows. Dialog and popover triggers don't use them. A `<Combobox.Trigger>`
// whose input is in its popup also says `dialog`, but stops the arrows itself.
function getButtonControlKeys(element: HTMLElement): Required<TreeCellControlKeys> {
  const popup = element.getAttribute('aria-haspopup');
  return popup != null && popup !== 'false' && popup !== 'dialog'
    ? POPUP_TRIGGER_CONTROL_KEYS
    : ACTION_CONTROL_KEYS;
}

/**
 * A button inside a tree item that takes part in the item's keyboard navigation.
 * Requires the root to be wrapped in `ControlProvider`.
 * Renders a `<button>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeCellButton = fastComponentRef(function TreeCellButton(
  componentProps: TreeCellButton.Props,
  forwardedRef: React.ForwardedRef<HTMLButtonElement>,
) {
  const {
    className,
    controlKeys,
    disabled: disabledProp = false,
    focusableWhenDisabled = true,
    nativeButton,
    render,
    style,
    tabIndex,
    ...elementProps
  } = componentProps;

  const control = useTreeCellControl({
    part: 'CellButton',
    controlKeys,
    defaultKeys: getButtonControlKeys,
    disabled: disabledProp,
    focusableWhenDisabled,
  });
  const disabled = control.itemDisabled || disabledProp;
  const elementRef = React.useRef<HTMLButtonElement | null>(null);

  const { getButtonProps, buttonRef } = useButton({
    disabled,
    focusableWhenDisabled,
    native: nativeButton,
    tabIndex: tabIndex ?? control.tabIndex,
  });

  // A rendered component such as `<Menu.Trigger>` receives `disabled` and sets the
  // native attribute, which would make a focusable disabled button unreachable.
  // React leaves the attribute alone while that prop is unchanged, so keep it in
  // sync in both directions. An enabled button leaves it to the rendered element.
  useIsoLayoutEffect(() => {
    const element = elementRef.current;
    if (disabled && render && element != null && 'disabled' in element) {
      element.disabled = disabled && !focusableWhenDisabled;
    }
  }, [render, disabled, focusableWhenDisabled]);

  const state: TreeCellButtonState = {
    disabled,
    focusable: focusableWhenDisabled,
  };

  return useRenderElement('button', componentProps, {
    state,
    ref: [forwardedRef, buttonRef, control.ref, elementRef],
    props: [
      elementProps,
      // Forward `disabled` to a rendered component such as `<Menu.Trigger>` so
      // it can derive its own disabled state.
      render ? { disabled } : EMPTY_OBJECT,
      getButtonProps,
    ],
  });
});

export interface TreeCellButtonState {
  /**
   * Whether the button is disabled.
   */
  disabled: boolean;
  /**
   * Whether the button remains focusable when disabled.
   */
  focusable: boolean;
}

export interface TreeCellButtonProps
  extends NativeButtonProps, BaseUIComponentProps<'button', TreeCellButtonState> {
  /**
   * Whether the button should ignore user interaction.
   * The button is also disabled while its item or the tree is disabled.
   * @default false
   */
  disabled?: boolean | undefined;
  /**
   * Whether the button remains focusable when disabled.
   * @default true
   */
  focusableWhenDisabled?: boolean | undefined;
  /**
   * Which keys the button handles itself instead of the tree.
   * By default, the arrows, Home, End, and Escape navigate the tree.
   * A popup trigger, such as a menu or select trigger, keeps the Up and Down arrows so it
   * can open its popup. A dialog or popover trigger doesn't.
   */
  controlKeys?: TreeCellControlKeys | undefined;
}

export namespace TreeCellButton {
  export type State = TreeCellButtonState;
  export type Props = TreeCellButtonProps;
}
