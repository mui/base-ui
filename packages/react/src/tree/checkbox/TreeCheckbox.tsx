'use client';
import * as React from 'react';
import { fastComponentRef } from '@base-ui/utils/fastHooks';
import { useIsoLayoutEffect } from '@base-ui/utils/useIsoLayoutEffect';
import type { BaseUIComponentProps } from '../../internals/types';
import { useRenderElement } from '../../internals/useRenderElement';
import { REASONS } from '../../internals/reasons';
import { useTreeRootContext } from '../root/TreeRootContext';
import { TreeItemCheckedContext, useTreeItemContext } from '../item/TreeItemContext';
import { checkedMapping, mixedMapping } from '../utils/stateAttributesMapping';
import { TreeCheckboxContext } from './TreeCheckboxContext';

/**
 * Shows whether its item is checked.
 * Checking an item selects it, and a press toggles an item that renders a checkbox.
 * Render it with multiple selection: with single selection, checking an item unchecks the others.
 * The checkbox is hidden from assistive technology and never takes focus.
 * Screen readers announce a checked item as selected instead, and don't announce the
 * indeterminate state.
 * Renders a `<span>` element.
 *
 * Documentation: [Base UI Tree](https://base-ui.com/react/components/tree)
 */
export const TreeCheckbox = fastComponentRef(function TreeCheckbox(
  componentProps: TreeCheckbox.Props,
  forwardedRef: React.ForwardedRef<HTMLSpanElement>,
) {
  const { className, render, style, ...elementProps } = componentProps;

  const store = useTreeRootContext();
  const itemValue = useTreeItemContext();
  const setItemCheckedUnselected = React.useContext(TreeItemCheckedContext);
  const status = store.useState('checkboxSelectionStatus', itemValue);
  const selected = store.useState('isItemSelected', itemValue);
  const disabled = !store.useState('canItemBeSelected', itemValue);
  const checked = status === 'checked';
  const indeterminate = status === 'indeterminate';

  // The item selects like a checkbox while it renders one.
  useIsoLayoutEffect(() => store.rows.registerCheckbox(itemValue), [store, itemValue]);

  // The row announces what the checkbox shows, which its descendants can make checked.
  const checkedUnselected = checked && !selected;
  useIsoLayoutEffect(() => {
    if (!checkedUnselected) {
      return undefined;
    }
    setItemCheckedUnselected((count) => count + 1);
    return () => setItemCheckedUnselected((count) => count - 1);
  }, [checkedUnselected, setItemCheckedUnselected]);

  const state: TreeCheckbox.State = React.useMemo(
    () => ({ checked, indeterminate, disabled }),
    [checked, indeterminate, disabled],
  );

  const element = useRenderElement('span', componentProps, {
    state,
    ref: forwardedRef,
    props: [
      {
        'aria-hidden': true,
        onClick(event: React.MouseEvent) {
          // Pressed here, not by the item's click, so it doesn't also expand with `expandOnClick`.
          // The item's own click would press it a second time.
          event.stopPropagation();
          store.selection.press(
            itemValue,
            { shiftKey: event.shiftKey, ctrlKey: event.ctrlKey || event.metaKey },
            REASONS.itemPress,
            event.nativeEvent,
          );
        },
      },
      elementProps,
    ],
    stateAttributesMapping: indeterminate ? mixedMapping : checkedMapping,
  });

  return <TreeCheckboxContext.Provider value={state}>{element}</TreeCheckboxContext.Provider>;
});

export interface TreeCheckboxState {
  /**
   * Whether the item is checked.
   */
  checked: boolean;
  /**
   * Whether the item is not checked but some of its selectable descendants are.
   */
  indeterminate: boolean;
  /**
   * Whether the checkbox is disabled, because its item is disabled or can't be selected.
   */
  disabled: boolean;
}

export interface TreeCheckboxProps extends BaseUIComponentProps<'span', TreeCheckboxState> {}

export namespace TreeCheckbox {
  export type State = TreeCheckboxState;
  export type Props = TreeCheckboxProps;
}
