import type * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import { isHTMLElement } from '@floating-ui/utils/dom';
import type { TreeItemValue } from '../store/types';
import type { TreeStore } from '../store/TreeStore';
import { followChildPath, getChildPath } from '../utils/childPath';

/** A key that the row handles as if it was pressed on the row itself. */
export interface RowKey {
  /**
   * Focuses the place in the row of `itemValue`, which the key moved to, that matches the one
   * focus left, such as the cell in the same column, and returns whether there's one. Else the
   * row takes focus.
   */
  inRow?: ((itemValue: TreeItemValue, cause?: Event) => boolean) | undefined;
}

/** A key that the row handles, pressed on the row itself or on content that acts on the row. */
export const ROW_KEY: RowKey = {};

/**
 * How the keyboard moves between a row and what's inside it, and where focus is in the row.
 * The tree hands it every key pressed in the row that has focus, and moves between the rows
 * itself.
 *
 * A plain tree's row is the only place in it: the keys pressed inside it stay with the element
 * that has focus. With `Tree.ActionProvider`, the keyboard moves through the cells of the rows
 * (see `TreeGridPlugin`).
 */
export interface TreeRowNavigation {
  /**
   * Handles a key pressed in the row of `itemValue`, the focused item: on `target`, the row or
   * an element inside it, or the list that holds focus for the row while `row` is `null`.
   * Returns the key when the row handles it, else `null`: the element keeps it, or focus moved
   * within the row.
   */
  handleKeyDown(
    event: React.KeyboardEvent,
    itemValue: TreeItemValue,
    row: HTMLElement | null,
    target: Element,
  ): RowKey | null;
  /**
   * Arrow Right on a row that doesn't expand: focuses the first place inside the row, now or
   * once the row renders, or else runs `fallback`, which moves on to its first child.
   */
  enter(itemValue: TreeItemValue, event: React.KeyboardEvent, fallback: () => void): void;
  /** Enter on a row that it doesn't expand or select: follows the link of the row. */
  followLink(itemValue: TreeItemValue, event: React.KeyboardEvent): void;
  /** Called as focus lands on `target` in a row. Returns whether it passed focus on instead. */
  handleFocus(target: Element): boolean;
  /** Called as focus leaves the tree from `target`, in the row of `itemValue`. */
  handleFocusLeave(itemValue: TreeItemValue, target: Element): void;
  /**
   * Remembers where focus is in the row of `itemValue`: on `element`, inside `row`, which
   * detaches. Returns what puts focus back there once the row renders again: on the element at
   * the same place, the same one when StrictMode reattaches the row with its elements.
   */
  rememberFocus(
    itemValue: TreeItemValue,
    row: HTMLElement,
    element: Element,
  ): (row: HTMLElement) => void;
}

/** The rows of a plain tree. */
export function createPlainRowNavigation(store: TreeStore<any, any>): TreeRowNavigation {
  return {
    handleKeyDown: (_event, _itemValue, row, target) =>
      row == null || target === row ? ROW_KEY : null,
    enter: (_itemValue, _event, fallback) => fallback(),
    followLink: NOOP,
    handleFocus: () => false,
    handleFocusLeave: NOOP,
    rememberFocus: (_itemValue, row, element) => {
      const path = getChildPath(row, element);
      return (renderedRow) => {
        const target = followChildPath(renderedRow, path);
        if (isHTMLElement(target)) {
          store.focus.focusElement(target);
        }
      };
    },
  };
}
