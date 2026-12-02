'use client';
import type * as React from 'react';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import type { BaseUIComponentProps } from '../../../internals/types';
import { useRenderElement } from '../../../internals/useRenderElement';
import { ACTION_CONTROL_KEYS, useTreeCellControl } from '../utils/useTreeCellControl';
import type { TreeCellControlKeys } from '../cell-control/TreeCellControl';
import { useTreeRootContext } from '../../root/TreeRootContext';
import { useTreeItemContext } from '../../item/TreeItemContext';
import { useActiveLink } from '../../utils/useActiveLink';

/**
 * A link inside a tree item that takes part in the item's keyboard navigation.
 * Requires the root to be wrapped in `ControlProvider`.
 * Renders an `<a>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeCellLink = fastComponentRef(function TreeCellLink(
  componentProps: TreeCellLink.Props,
  forwardedRef: React.ForwardedRef<HTMLAnchorElement>,
) {
  const {
    className,
    controlKeys,
    render,
    style,
    tabIndex,
    active = false,
    ...elementProps
  } = componentProps;

  const store = useTreeRootContext();
  const itemId = useTreeItemContext();
  const control = useTreeCellControl({
    part: 'CellLink',
    treePart: 'LinkItem',
    controlKeys,
    defaultKeys: ACTION_CONTROL_KEYS,
  });
  const disabled = control.itemDisabled;

  // The row takes focus instead of the link, so it reports the current page too.
  useActiveLink(store, itemId, active);

  const state: TreeCellLink.State = { active, disabled };

  return useRenderElement('a', componentProps, {
    state,
    ref: [forwardedRef, control.ref],
    props: [
      {
        'aria-current': active ? 'page' : undefined,
        'aria-disabled': disabled || undefined,
        tabIndex: tabIndex ?? control.tabIndex,
      },
      elementProps,
      disabled ? getDisabledLinkProps : EMPTY_OBJECT,
    ],
  });
});

// Like a disabled `Tree.CellButton`, the link stays focusable but ignores the
// interactions that would activate it.
function getDisabledLinkProps(props: React.ComponentPropsWithRef<'a'>) {
  const { onClick, onAuxClick, onMouseDown, onPointerDown, onKeyDown, onKeyUp, ...otherProps } =
    props;
  return {
    ...otherProps,
    onClick: preventDefault,
    // Middle-click opens the `href` through `auxclick`, not `click`.
    onAuxClick: preventDefault,
  };
}

function preventDefault(event: React.MouseEvent) {
  event.preventDefault();
}

export interface TreeCellLinkState {
  /**
   * Whether the link is the currently active page.
   */
  active: boolean;
  /**
   * Whether the link is disabled, because its item or the tree is.
   */
  disabled: boolean;
}

export interface TreeCellLinkProps extends BaseUIComponentProps<
  'a',
  TreeCellLinkState,
  React.ComponentPropsWithRef<'a'>
> {
  /**
   * Whether the link is the currently active page.
   * Marks the link and its item with `aria-current="page"`, and gives the item the
   * tree's tab stop when no item is selected and no other item had focus.
   * @default false
   */
  active?: boolean | undefined;
  /**
   * Which keys the link handles itself instead of the tree.
   * By default, the arrows, Home, End, and Escape navigate the tree.
   */
  controlKeys?: TreeCellControlKeys | undefined;
}

export namespace TreeCellLink {
  export type State = TreeCellLinkState;
  export type Props = TreeCellLinkProps;
}
