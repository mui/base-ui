'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { warn } from '@base-ui/utils/warn';
import type { BaseUIComponentProps, NativeButtonProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { useButton } from '../../internals/use-button';
import { REASONS } from '../../internals/reasons';
import { useTreeRootContext } from '../root/TreeRootContext';
import { useTreeItemContext } from '../item/TreeItemContext';
import { TreeSummaryContext } from '../summary/TreeSummaryContext';
import { expansionMapping } from '../utils/stateAttributesMapping';

/**
 * A button that expands or collapses its item.
 * Alt+click (Option+click on macOS) also expands or collapses the item's descendants.
 * Its accessible name says "Expand" or "Collapse" in English, unless its children are text.
 * To translate it, pass `aria-label` from a render function that reads `state.expanded`.
 * It stays out of the tab order, since keyboard users expand items with the arrow keys.
 * Touch screen readers can still tap it.
 * With `<Tree.ActionProvider>`, place it in the item's `<Tree.Summary>`.
 * Renders a `<button>` element when the item can be expanded.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeItemExpansionTrigger = fastComponentRef(function TreeItemExpansionTrigger(
  componentProps: TreeItemExpansionTrigger.Props,
  forwardedRef: React.ForwardedRef<HTMLElement>,
) {
  const {
    className,
    render,
    nativeButton = true,
    disabled: disabledProp = false,
    ...elementProps
  } = componentProps;

  const store = useTreeRootContext();
  const itemValue = useTreeItemContext();
  const expanded = store.useState('isItemExpanded', itemValue);
  const expandable = store.useState('isItemExpandable', itemValue);
  // Match the row's behavior: a resolved-disabled item can't toggle expansion.
  const disabled = store.useState('isItemDisabled', itemValue) || disabledProp;
  const label = store.useState('itemLabel', itemValue);

  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const inSummary = React.useContext(TreeSummaryContext);
    if (store.grid !== undefined && !inSummary) {
      warn(
        'A <Tree.ItemExpansionTrigger> is placed outside the <Tree.Summary> of its <Tree.Item>.',
        'With <Tree.ActionProvider>, the trigger is named only "Expand" or "Collapse", so screen readers announce it without the name of its item.',
        'Render the trigger inside <Tree.Summary>.',
      );
    }
  }

  const { getButtonProps, buttonRef } = useButton({
    disabled,
    native: nativeButton,
  });

  const state: TreeItemExpansionTrigger.State = { expanded, disabled };

  const pressProps = {
    // Keep pointer focus on the row that owns the roving tab stop.
    onPointerDown: (event: React.PointerEvent) => {
      event.preventDefault();
      store.interaction.focusItem(itemValue, event.nativeEvent);
    },
    onClick: (event: React.MouseEvent) => {
      // Alt-click (Option-click on macOS) also toggles the descendants, as in
      // VS Code. It has no keyboard equivalent on purpose: Finder's
      // Option+Arrow would clash with Alt+Arrow keyboard reordering, and
      // Alt+Left/Right navigates back and forward on Windows and Linux.
      const toggle = event.altKey
        ? store.expansion.toggleSubtreeExpansion
        : store.expansion.toggleItemExpansion;
      toggle(itemValue, REASONS.triggerPress, event.nativeEvent);
      if (!store.expansion.isPropagationAllowed(event.nativeEvent)) {
        event.stopPropagation();
      }
    },
  };

  // The label names what a press does, and the row carries `aria-expanded`.
  // Setting it here too would announce the state twice: "Collapse Documents, expanded".
  const action = expanded ? 'Collapse' : 'Expand';
  // A row header takes its name from its content, labels included, and already shows
  // the item's name. Repeating it here would make it "Expand Documents Documents".
  // See `TreeSummary` for why the row header isn't named after the item alone.
  const ariaLabel = store.grid === undefined ? `${action} ${label}` : action;
  // Visible text names the button, and a different `aria-label` would hide it from
  // voice control users.
  const hasTextChildren = React.Children.toArray(componentProps.children).some(
    (child) => typeof child === 'number' || (typeof child === 'string' && child.trim() !== ''),
  );

  // Out of the tab order, as the row expands with the arrow keys, but a touch screen reader
  // can still tap it.
  return useRenderElement('button', componentProps, {
    state,
    ref: [forwardedRef, buttonRef],
    props: [
      getButtonProps({
        'aria-label': hasTextChildren ? undefined : ariaLabel,
        tabIndex: -1,
        ...pressProps,
      }),
      elementProps,
    ],
    stateAttributesMapping: expansionMapping,
    enabled: expandable,
  });
});

export interface TreeItemExpansionTriggerState {
  /**
   * Whether the item is currently expanded.
   */
  expanded: boolean;
  /**
   * Whether the trigger is disabled, on its own or because its item or the tree is.
   */
  disabled: boolean;
}

export interface TreeItemExpansionTriggerProps
  extends NativeButtonProps, BaseUIComponentProps<'button', TreeItemExpansionTriggerState> {
  /**
   * Whether the component should ignore user interaction.
   * The trigger is also disabled while its item or the tree is disabled.
   * @default false
   */
  disabled?: boolean | undefined;
}

export namespace TreeItemExpansionTrigger {
  export type State = TreeItemExpansionTriggerState;
  export type Props = TreeItemExpansionTriggerProps;
}
