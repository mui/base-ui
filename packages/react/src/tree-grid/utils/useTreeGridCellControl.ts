'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useTreeRootContext } from '../../tree/root/TreeRootContext';
import { useTreeItemContext } from '../../tree/item/TreeItemContext';
import { assertTreeGrid } from '../../tree/utils/assertTreeKind';
import type { TreeGridCellControlKeys } from '../cell-control/TreeGridCellControl';

export const ACTION_CONTROL_KEYS: Required<TreeGridCellControlKeys> = {
  horizontal: 'tree',
  vertical: 'tree',
  homeEnd: 'tree',
  escape: 'tree',
};

export const WIDGET_CONTROL_KEYS: Required<TreeGridCellControlKeys> = {
  horizontal: 'control',
  vertical: 'control',
  homeEnd: 'control',
  escape: 'control',
};

export interface UseTreeGridCellControlParameters {
  /** The name of the part, for the error thrown outside `TreeGrid.Root`. */
  part: string;
  /** The part a `Tree` renders instead, if any, for the same error. */
  treePart?: string | undefined;
  controlKeys?: TreeGridCellControlKeys | undefined;
  /**
   * The keys the control keeps by default. A function is resolved on each key
   * press, so it can read the element's current attributes.
   */
  defaultKeys:
    | Required<TreeGridCellControlKeys>
    | ((element: HTMLElement) => Required<TreeGridCellControlKeys>);
  /**
   * Whether the control is disabled on its own. It is also disabled while its item or
   * the tree is.
   */
  disabled?: boolean | undefined;
  /**
   * Whether the control stays focusable while disabled. Otherwise navigation skips it.
   * @default true
   */
  focusableWhenDisabled?: boolean | undefined;
}

export interface UseTreeGridCellControlReturnValue {
  /** Registers the control. Merge it with the element's other refs. */
  ref: React.RefCallback<HTMLElement>;
  /** `0` while the item holds the tab stop, so Tab walks its controls. */
  tabIndex: number;
  /** Whether the control's item or the tree is disabled. */
  itemDisabled: boolean;
}

/**
 * Registers a control rendered inside a grid item with the item's keyboard navigation.
 * Throws outside `TreeGrid.Root`.
 */
export function useTreeGridCellControl(
  parameters: UseTreeGridCellControlParameters,
): UseTreeGridCellControlReturnValue {
  const {
    part,
    treePart,
    controlKeys,
    defaultKeys,
    disabled = false,
    focusableWhenDisabled = true,
  } = parameters;
  const store = useTreeRootContext();
  assertTreeGrid(store, part, treePart);
  const grid = store.grid;
  const itemId = useTreeItemContext();
  const tabbable = store.useState('isItemDefaultFocusable', itemId);
  const itemDisabled = store.useState('isItemDisabled', itemId);
  const unfocusable = (itemDisabled || disabled) && !focusableWhenDisabled;

  const getKeys = useStableCallback((element: HTMLElement): Required<TreeGridCellControlKeys> => {
    const defaults = typeof defaultKeys === 'function' ? defaultKeys(element) : defaultKeys;
    return {
      horizontal: controlKeys?.horizontal ?? defaults.horizontal,
      vertical: controlKeys?.vertical ?? defaults.vertical,
      homeEnd: controlKeys?.homeEnd ?? defaults.homeEnd,
      escape: controlKeys?.escape ?? defaults.escape,
    };
  });
  const isDisabled = useStableCallback(() => unfocusable);

  const ref = React.useCallback(
    (element: HTMLElement | null) =>
      element == null
        ? undefined
        : grid.registerControl(itemId, element, () => getKeys(element), isDisabled),
    [grid, itemId, getKeys, isDisabled],
  );

  return { ref, tabIndex: tabbable ? 0 : -1, itemDisabled };
}
