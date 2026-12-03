'use client';
import * as React from 'react';
import { EMPTY_OBJECT } from '@base-ui/utils/empty';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useTreeItemContext } from '../item/TreeItemContext';
import { assertActionProvider } from '../utils/assertActionProvider';
import { useActiveLink } from '../utils/useActiveLink';
import { TreeSummaryContext } from '../summary/TreeSummaryContext';

/**
 * A link to the page of an item. Clicks, Enter, and Space follow it, and Enter on its
 * item does too when the item can't expand or be selected.
 * Requires the root to be wrapped in `ActionProvider`, and must be placed in `Summary`.
 * Renders an `<a>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeLinkAction = fastComponentRef(function TreeLinkAction(
  componentProps: TreeLinkAction.Props,
  forwardedRef: React.ForwardedRef<HTMLAnchorElement>,
) {
  const { className, render, style, active = false, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  assertActionProvider(store, 'LinkAction');
  const inSummary = React.useContext(TreeSummaryContext);
  if (!inSummary) {
    throw new Error(
      'Base UI: <Tree.LinkAction> must be placed in a <Tree.Summary>. ' +
        'The link is the name of its item, which the summary holds, so the keyboard reaches it there. ' +
        'Render the link inside the <Tree.Summary> of its <Tree.Item>. ' +
        'See https://base-ui.com/react/components/tree#controls-inside-items',
    );
  }
  const itemId = useTreeItemContext();
  const grid = store.grid;
  const disabled = store.useState('isItemDisabled', itemId);

  // The active link's row takes the tab stop when no item is selected or had focus.
  useActiveLink(store, itemId, active);

  const registerRef = React.useCallback(
    (element: HTMLAnchorElement | null) =>
      element == null ? undefined : grid.registerLink(itemId, element),
    [grid, itemId],
  );

  const state: TreeLinkAction.State = { active, disabled };

  return useRenderElement('a', componentProps, {
    state,
    ref: [forwardedRef, registerRef],
    props: [
      {
        'aria-current': active ? 'page' : undefined,
        'aria-disabled': disabled || undefined,
      },
      elementProps,
      disabled ? getDisabledLinkProps : EMPTY_OBJECT,
    ],
  });
});

// The link stays focusable while disabled, but ignores the clicks that would follow it.
function getDisabledLinkProps(props: React.ComponentPropsWithRef<'a'>) {
  return {
    ...props,
    onClick: preventDefault,
    // Middle-click opens the `href` through `auxclick`, not `click`.
    onAuxClick: preventDefault,
  };
}

function preventDefault(event: React.MouseEvent) {
  event.preventDefault();
}

export interface TreeLinkActionState {
  /**
   * Whether the link is the currently active page.
   */
  active: boolean;
  /**
   * Whether the link is disabled, because its item or the tree is.
   */
  disabled: boolean;
}

export interface TreeLinkActionProps extends BaseUIComponentProps<
  'a',
  TreeLinkActionState,
  React.ComponentPropsWithRef<'a'>
> {
  /**
   * Whether the link is the currently active page.
   * Marks the link with `aria-current="page"`, and gives its item the tree's tab stop
   * when no item is selected and no other item had focus.
   * @default false
   */
  active?: boolean | undefined;
}

export namespace TreeLinkAction {
  export type State = TreeLinkActionState;
  export type Props = TreeLinkActionProps;
}
