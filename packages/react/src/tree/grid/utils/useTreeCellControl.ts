'use client';
import * as React from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { useTreeRootContext } from '../../root/TreeRootContext';
import { useTreeItemContext } from '../../item/TreeItemContext';
import { assertControlProvider } from '../../utils/assertControlProvider';
import type { TreeCellControlKeys } from '../cell-control/TreeCellControl';

export const ACTION_CONTROL_KEYS: Required<TreeCellControlKeys> = {
  horizontal: 'tree',
  vertical: 'tree',
  homeEnd: 'tree',
  escape: 'tree',
};

export const WIDGET_CONTROL_KEYS: Required<TreeCellControlKeys> = {
  horizontal: 'control',
  vertical: 'control',
  homeEnd: 'control',
  escape: 'control',
};

export interface UseTreeCellControlParameters {
  /** The name of the part, for the error thrown without `Tree.ControlProvider`. */
  part: string;
  /** The part a `Tree` renders instead, if any, for the same error. */
  treePart?: string | undefined;
  controlKeys?: TreeCellControlKeys | undefined;
  /**
   * The keys the control keeps by default. A function is resolved on each key
   * press, so it can read the element's current attributes.
   */
  defaultKeys:
    Required<TreeCellControlKeys> | ((element: HTMLElement) => Required<TreeCellControlKeys>);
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

export interface UseTreeCellControlReturnValue {
  /** Registers the control. Merge it with the element's other refs. */
  ref: React.RefCallback<HTMLElement>;
  /** `0` while the item holds the tab stop, so Tab walks its controls. */
  tabIndex: number;
  /** Whether the control's item or the tree is disabled. */
  itemDisabled: boolean;
}

/**
 * Registers a control rendered inside a grid item with the item's keyboard navigation.
 * Throws without `Tree.ControlProvider`.
 */
export function useTreeCellControl(
  parameters: UseTreeCellControlParameters,
): UseTreeCellControlReturnValue {
  const {
    part,
    treePart,
    controlKeys,
    defaultKeys,
    disabled = false,
    focusableWhenDisabled = true,
  } = parameters;
  const store = useTreeRootContext();
  assertControlProvider(store, part, treePart);
  const grid = store.grid;
  const itemId = useTreeItemContext();
  const tabbable = store.useState('isItemDefaultFocusable', itemId);
  const itemDisabled = store.useState('isItemDisabled', itemId);
  const unfocusable = (itemDisabled || disabled) && !focusableWhenDisabled;

  const getKeys = useStableCallback((element: HTMLElement): Required<TreeCellControlKeys> => {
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
