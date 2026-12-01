import type * as React from 'react';
import { EMPTY_ARRAY } from '@base-ui/utils/empty';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { activeElement } from '@base-ui/utils/shadowDom';
import { warn } from '@base-ui/utils/warn';
import type { TreeDefaultItem, TreeItemId, TreeMultiple } from '../../tree/store/types';
import type { TreeStore } from '../../tree/store/TreeStore';
import { isControlFocusable, sortInComposedOrder } from '../../tree/utils/focusability';
import { getItemIdKey } from '../../tree/utils/itemIdKey';
import type { TreeGridCellControlKeys } from '../cell-control/TreeGridCellControl';
import { getControlKeyIntent, isNavigationKey } from '../utils/getControlKeyIntent';

interface RegisteredControl {
  element: HTMLElement;
  getKeys: () => Required<TreeGridCellControlKeys>;
  isDisabled: () => boolean;
}

/**
 * Whether a horizontal arrow moves the caret of a text field instead of leaving
 * it: the field has a selection, or its caret is away from the edge the arrow
 * moves toward. Inputs without a selection API, such as `email` and `number`,
 * never keep it.
 */
function keepsHorizontalArrow(element: Element, key: string): boolean {
  if (element.localName !== 'input' && element.localName !== 'textarea') {
    return false;
  }
  const { selectionStart, selectionEnd, value } = element as HTMLInputElement | HTMLTextAreaElement;
  if (selectionStart == null) {
    return false;
  }
  // A selection, or a caret inside the text, keeps either arrow.
  if (selectionStart !== selectionEnd || (selectionStart > 0 && selectionStart < value.length)) {
    return true;
  }
  // The caret follows the text's direction, which can differ from the tree's.
  const isRtl = ownerWindow(element).getComputedStyle(element).direction === 'rtl';
  const forward = key === (isRtl ? 'ArrowLeft' : 'ArrowRight');
  return forward ? selectionStart < value.length : selectionStart > 0;
}

/**
 * Lets the keyboard reach the controls of the rows, for `TreeGrid`: the arrows
 * move between a row and the controls it can focus, and each control keeps the
 * keys it uses.
 */
export class TreeGridPlugin<TItem = TreeDefaultItem> {
  /** Adds the grid navigation to a store. Installed by `TreeGrid.Root`. */
  static install(store: TreeStore<any, any>) {
    store.grid = new TreeGridPlugin(store);
  }

  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /** Controls registered by the cell parts, keyed by item. */
  private controls = new Map<string, Set<RegisteredControl>>();

  /**
   * The number of mounted `TreeGrid.Cell` parts, keyed by item. Created and read only in
   * development, so production builds leave it out.
   */
  declare private cellCounts: Map<string, number> | undefined;

  /** The number of mounted `TreeGrid.RowCheckbox` parts, keyed by item. */
  private rowCheckboxCounts = new Map<string, number>();

  private rendersRowCheckboxes = false;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /**
   * Registers a control rendered inside an item's row so the row's keyboard
   * navigation can reach it. Returns the cleanup that unregisters it, to run
   * from a ref cleanup.
   */
  public registerControl = (
    itemId: TreeItemId,
    element: HTMLElement,
    getKeys: () => Required<TreeGridCellControlKeys>,
    isDisabled: () => boolean,
  ): (() => void) => {
    const control: RegisteredControl = { element, getKeys, isDisabled };
    const key = getItemIdKey(itemId);
    let itemControls = this.controls.get(key);
    if (itemControls == null) {
      itemControls = new Set();
      this.controls.set(key, itemControls);
    }
    itemControls.add(control);

    return () => {
      itemControls.delete(control);
      if (itemControls.size === 0 && this.controls.get(key) === itemControls) {
        this.controls.delete(key);
      }
      // React detaches a ref before it removes the node, so a focused control
      // that unmounts or swaps its element (a retry button whose error cleared)
      // is still focused here. Once the node is gone, focus falls to the
      // document body.
      if (activeElement(ownerDocument(element)) === element) {
        this.store.interaction.recoverFocusFromRemovedControl(itemId);
      }
    };
  };

  /** Counts a cell of an item's row, in development. Returns the cleanup that uncounts it. */
  public registerCell(itemId: TreeItemId): (() => void) | undefined {
    if (process.env.NODE_ENV === 'production') {
      return undefined;
    }
    this.cellCounts ??= new Map();
    return count(this.cellCounts, itemId);
  }

  /** Counts a row's checkbox. Returns the cleanup that uncounts it. */
  public registerRowCheckbox = (itemId: TreeItemId): (() => void) => {
    this.rendersRowCheckboxes = true;
    return count(this.rowCheckboxCounts, itemId);
  };

  /** Whether an item's row renders a `TreeGrid.RowCheckbox`. */
  public hasRowCheckbox(itemId: TreeItemId): boolean {
    return this.rowCheckboxCounts.has(getItemIdKey(itemId));
  }

  /**
   * Whether a row has ever rendered a `TreeGrid.RowCheckbox`. It stays set while none is
   * mounted, such as while the filter matches nothing.
   */
  public hasRowCheckboxes(): boolean {
    return this.rendersRowCheckboxes;
  }

  /** The registration of `element` among an item's controls. The last registration wins. */
  public findControl(itemKey: string | null, element: Element): RegisteredControl | undefined {
    let control: RegisteredControl | undefined;
    for (const candidate of (itemKey == null ? null : this.controls.get(itemKey)) ?? EMPTY_ARRAY) {
      if (candidate.element === element) {
        control = candidate;
      }
    }
    return control;
  }

  /** Warns in development when an item's row doesn't render exactly one cell. */
  public warnAboutCells(itemId: TreeItemId) {
    if (process.env.NODE_ENV === 'production') {
      return;
    }
    const cells = this.cellCounts?.get(getItemIdKey(itemId)) ?? 0;
    if (cells === 0) {
      warn(
        'A <TreeGrid.Row> renders no cell.',
        'Each row of the treegrid needs one for assistive technology to read its content.',
        'Render the content of the item inside <TreeGrid.Cell>.',
      );
    } else if (cells > 1) {
      warn(
        `A <TreeGrid.Row> renders ${cells} cells.`,
        'A tree grid has a single column, so screen readers announce the extra cells as columns without a header.',
        'Render the content and the controls of the item inside one <TreeGrid.Cell>.',
      );
    }
  }

  /** The elements of an item's registered controls that can take focus, in composed tree order. */
  private getFocusableControls(itemId: TreeItemId): HTMLElement[] {
    const itemElement = this.store.items.getItemDOMElement(itemId);
    const itemControls = this.controls.get(getItemIdKey(itemId));
    if (itemElement == null || itemControls == null) {
      return [];
    }
    return sortInComposedOrder(
      itemElement,
      Array.from(itemControls).filter(
        (control) => !control.isDisabled() && isControlFocusable(control.element, itemElement),
      ),
    ).map((control) => control.element);
  }

  /** Focuses the first control of an item. Returns whether the item has one it can focus. */
  public focusFirstControl(itemId: TreeItemId): boolean {
    this.store.expansion.settleItem(itemId);
    const controls = this.getFocusableControls(itemId);
    if (controls.length === 0) {
      return false;
    }
    this.focusControl(controls[0]);
    return true;
  }

  /** The link among an item's controls. */
  public getLink(itemId: TreeItemId): HTMLElement | undefined {
    return this.getFocusableControls(itemId).find(
      (element) => element.localName === 'a' && element.hasAttribute('href'),
    );
  }

  /**
   * Focuses a control without the browser's focus scroll, which scrolls every
   * ancestor. The list only reveals a row when focus moves to another one, so
   * bring the control itself into view: it can sit outside the visible part of its
   * row, or the row may have been scrolled away.
   */
  private focusControl(element: HTMLElement) {
    this.store.interaction.focusElement(element);
    this.store.items.revealElement(element);
  }

  /**
   * Keys pressed on a registered control: reads the row, then applies what
   * `getControlKeyIntent` decides.
   * Returns whether the row should handle the key as if pressed on itself.
   */
  public handleControlKeyDown(
    event: React.KeyboardEvent,
    itemId: TreeItemId,
    itemElement: HTMLElement,
    target: Element,
  ): boolean {
    if (!isNavigationKey(event.key)) {
      return false;
    }
    const element = target as HTMLElement;
    const control = this.findControl(getItemIdKey(itemId), element);
    if (control == null) {
      return false;
    }
    const controls = this.getFocusableControls(itemId);
    const index = controls.indexOf(element);
    const disabledFocusable = element.getAttribute('aria-disabled') === 'true';
    // A disabled control can't act on any key, so the navigation keys move
    // focus away from it, including from one that stays focusable.
    const unavailable = disabledFocusable || index === -1;
    const intent = getControlKeyIntent(event, {
      isRtl: this.store.state.direction === 'rtl',
      disabledFocusable,
      keys: unavailable ? {} : control.getKeys(),
      keepsCaret:
        !unavailable &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        keepsHorizontalArrow(element, event.key),
      index,
      count: controls.length,
    });

    switch (intent.type) {
      case 'control':
        return false;
      case 'row':
        return true;
      case 'focus-control':
        this.focusControl(controls[intent.index]);
        break;
      case 'focus-row':
        if (intent.stopPropagation) {
          event.stopPropagation();
        }
        this.store.interaction.focusElement(itemElement, event.nativeEvent);
        break;
      default:
        break;
    }
    event.preventDefault();
    return false;
  }
}

/** Counts an entry for an item. Returns the cleanup that uncounts it. */
function count(counts: Map<string, number>, itemId: TreeItemId): () => void {
  const key = getItemIdKey(itemId);
  counts.set(key, (counts.get(key) ?? 0) + 1);
  return () => {
    const remaining = counts.get(key)! - 1;
    if (remaining === 0) {
      counts.delete(key);
    } else {
      counts.set(key, remaining);
    }
  };
}
