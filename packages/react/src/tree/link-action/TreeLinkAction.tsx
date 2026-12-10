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
 * A link to the page of an item.
 * A click, Enter, and Space follow it.
 * Enter on its item follows it too when the item can't expand or be selected.
 * Place it in the item's `<Tree.Summary>`, with `<Tree.ActionProvider>` around `<Tree.Root>`.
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
  const itemValue = useTreeItemContext();
  const grid = store.grid;
  const disabled = store.useState('isItemDisabled', itemValue);

  // The active link's row takes the tab stop when no item is selected.
  useActiveLink(store, itemValue, active);

  const registerRef = React.useCallback(
    (element: HTMLAnchorElement | null) =>
      element == null ? undefined : grid.registerLink(itemValue, element),
    [grid, itemValue],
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
   * Whether the link points to the current page.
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
   * Whether the link points to the current page.
   * Screen readers announce it as the current page.
   * When no item is selected, Tab moves focus into the tree on its item.
   * @default false
   */
  active?: boolean | undefined;
}

export namespace TreeLinkAction {
  export type State = TreeLinkActionState;
  export type Props = TreeLinkActionProps;
}
