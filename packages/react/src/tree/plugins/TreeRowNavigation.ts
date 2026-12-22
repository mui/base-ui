import type * as React from 'react';
import { NOOP } from '@base-ui/utils/empty';
import type { TreeItemValue } from '../store/types';

export interface RowKey {
  /**
   * Focuses the matching place in the row the key moved to, such as the cell in the same column.
   * Returns `false` when there's none, and the row takes focus.
   */
  inRow?: ((itemValue: TreeItemValue, cause?: Event) => boolean) | undefined;
}

export const ROW_KEY: RowKey = {};

export interface RowFocusMemory {
  /** Whether `target`, the element at the same place in the new `row`, is where focus was. */
  matches(target: Element, row: HTMLElement): boolean;
  /** Runs when `target` didn't take focus back. */
  fallback(): void;
}

export interface TreeRowNavigation {
  /**
   * `row` is `null` while the list holds focus for a row that isn't rendered, and `itemValue` is
   * `null` too in an empty tree. Returns `null` when the element keeps the key, or focus moved.
   */
  handleKeyDown(
    event: React.KeyboardEvent,
    itemValue: TreeItemValue | null,
    row: HTMLElement | null,
    target: Element,
  ): RowKey | null;
  /**
   * React bubbles the keys of a popup through its portal: first through the row that rendered it,
   * then through the list, with `itemValue` `null`.
   */
  handlePopupKeyDown(event: React.KeyboardEvent, itemValue: TreeItemValue | null): void;
  ownsEvents(element: Element): boolean;
  /** Arrow Right on a row that doesn't expand. `fallback` moves on to its first child. */
  enter(itemValue: TreeItemValue, event: React.KeyboardEvent, fallback: () => void): void;
  followLink(itemValue: TreeItemValue, event: React.KeyboardEvent): void;
  /** Returns whether it passed focus on to something else. */
  handleFocus(target: Element): boolean;
  handleFocusLeave(itemValue: TreeItemValue, target: Element): void;
  /**
   * Returns `null` when focus goes back to the element at the same place in the new row, whatever
   * it is.
   */
  rememberFocus(
    itemValue: TreeItemValue,
    row: HTMLElement,
    element: Element,
  ): RowFocusMemory | null;
}

export const PLAIN_ROW_NAVIGATION: TreeRowNavigation = {
  handleKeyDown: (_event, _itemValue, row, target) =>
    row == null || target === row ? ROW_KEY : null,
  handlePopupKeyDown: NOOP,
  ownsEvents: () => false,
  enter: (_itemValue, _event, fallback) => fallback(),
  followLink: NOOP,
  handleFocus: () => false,
  handleFocusLeave: NOOP,
  rememberFocus: () => null,
};
