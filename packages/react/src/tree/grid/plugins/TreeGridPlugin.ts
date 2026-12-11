import type * as React from 'react';
import { addEventListener } from '@base-ui/utils/addEventListener';
import { EMPTY_ARRAY, EMPTY_OBJECT } from '@base-ui/utils/empty';
import { ownerDocument, ownerWindow } from '@base-ui/utils/owner';
import { activeElement, closest, contains, getTarget } from '@base-ui/utils/shadowDom';
import { AnimationFrame } from '@base-ui/utils/useAnimationFrame';
import { warn } from '@base-ui/utils/warn';
import { isElement, isHTMLElement, isShadowRoot } from '@floating-ui/utils/dom';
import type { TreeDefaultItem, TreeItemValue, TreeMultiple } from '../../store/types';
import type { TreeStore } from '../../store/TreeStore';
import { selectors } from '../../store/selectors';
import {
  isControlFocusable,
  isHiddenFromAssistiveTechnology,
  sortInComposedOrder,
} from '../../utils/focusability';
import { getItemKey } from '../../utils/itemKey';
import { followChildPath, getChildPath } from '../../utils/childPath';
import { ROW_KEY } from '../../plugins/TreeRowNavigation';
import type { RowKey, TreeRowNavigation } from '../../plugins/TreeRowNavigation';
import { isImeKeyDown } from '../../../internals/isImeKeyDown';
import { dispatchClickWithModifiers } from '../../../utils/dispatchClickWithModifiers';
import { createAttribute } from '../../../utils/popups/createAttribute';
import {
  getComposedParentElement,
  getFocusableCandidates,
  getTabbableNearElement,
  getTabIndex,
  isFocusableCandidate,
  isTabbableRadio,
  tabbable,
} from '../../../utils/popups/focus/tabbable';
import { getDefaultControlKeys } from '../utils/getDefaultControlKeys';
import type { ControlKeys } from '../utils/getDefaultControlKeys';
import { TreeGridFocusGuards } from '../TreeGridFocusGuards';

/** A cell of a row: its `Tree.Summary`, or one of its `Tree.Action` parts. */
interface Cell {
  itemValue: TreeItemValue;
  element: HTMLElement;
  kind: 'summary' | 'control';
}

/** A place the arrows stop at in a row: at most one per cell. */
interface Stop {
  /** What takes focus: the link of the summary, the control of a cell, or the cell itself. */
  element: HTMLElement;
  cell: Cell;
}

/** The cells and stops of a row, read once per key press. */
interface RowLayout {
  /** The cells in composed order, hidden ones included, so columns line up across rows. */
  cells: Cell[];
  stops: Stop[];
}

const EMPTY_LAYOUT: RowLayout = { cells: [], stops: [] };

const FOCUS_GUARD_ATTRIBUTE = createAttribute('focus-guard');

/** The keys a cell can move focus with, besides Space and Enter, which can act on its row. */
const NAVIGATION_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'Escape',
]);

// A control swapped while it has focus leaves its cell, or the shadow root it's in.
const FOCUSED_CELL_OBSERVER_OPTIONS: MutationObserverInit = { childList: true, subtree: true };

const DISABLED_OBSERVER_OPTIONS: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributeFilter: ['disabled', 'aria-disabled'],
};

/** The grids sending focus past their guards, so unavailable grids can't pass it in a loop. */
let gridsPassingFocus: Set<TreeGridPlugin<any>> | null = null;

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
 * Lets the keyboard reach the cells of the rows, for `Tree.ActionProvider`, as in the
 * tree grid pattern: the arrows move between a row and the stops of its cells, Up and
 * Down stay in the column, and each control keeps the keys it uses.
 */
export class TreeGridPlugin<TItem = TreeDefaultItem> implements TreeRowNavigation {
  /** Adds the grid navigation to a store. Installed by `Tree.ActionProvider`. */
  static install(store: TreeStore<any, any>) {
    const grid = new TreeGridPlugin(store);
    store.grid = grid;
    store.rowNavigation = grid;
  }

  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  /** The cells registered by `Tree.Summary` and `Tree.Action`, keyed by item. */
  private cells = new Map<string, Set<Cell>>();

  private cellsByElement = new WeakMap<Element, Cell>();

  /** The links registered by `Tree.LinkAction`, keyed by item. */
  private links = new Map<string, Set<HTMLElement>>();

  /** The number of rows with each number of cells. Index 0, never counted, is the floor. */
  private rowsByCellCount: number[] = [0];

  /** The summaries that follow whether their row has controls, keyed by item. */
  private rowListeners = new Map<string, Set<() => void>>();

  /**
   * The column Up and Down move in, while focus stays on the stop they moved to. A summary
   * that spans its row covers every column, so the next move goes on in the column it
   * started from.
   */
  private verticalColumn: { element: Element; column: number } | null = null;

  /** The control of a `Tree.Action` cell, or the link of a summary, that has focus. */
  private focusedControl: { cell: Cell; element: Element } | null = null;

  /** The cell focus left the grid from, where Tab brings it back. */
  private lastFocusedCell: { itemValue: TreeItemValue; column: number } | null = null;

  /** Watches the cell of `focusedControl`, so focus lost with its control comes back. */
  private focusedCellObserver: MutationObserver | null = null;

  /** Whether the grid itself moves focus to a guard, which the guard then leaves to the browser. */
  private passingGuard = false;

  /**
   * A Tab pressed in a popup opened from a row, until the browser moved focus for it, and the
   * row whose popup it is, when known.
   */
  private popupTab: { backward: boolean; itemValue: TreeItemValue | null } | null = null;

  /** A keydown from a popup, and the row that rendered the popup, which it bubbled through. */
  private popupKeyDown: { event: Event; itemValue: TreeItemValue } | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  /**
   * Registers a cell of an item's row. Returns the cleanup that unregisters it, to run from
   * a ref cleanup.
   */
  public registerCell = (
    itemValue: TreeItemValue,
    element: HTMLElement,
    kind: Cell['kind'],
  ): (() => void) => {
    const cell: Cell = { itemValue, element, kind };
    const key = getItemKey(itemValue);
    const itemCells = addToRegistry(this.cells, key, cell);
    this.cellsByElement.set(element, cell);
    this.updateCellCount(itemCells.size - 1, itemCells.size);
    let warningFrame: number | undefined;
    if (kind === 'control') {
      this.notifyRow(key);
      if (process.env.NODE_ENV !== 'production') {
        // Once the control settled: a widget can update its elements after it mounts, such
        // as a combobox trigger that leaves the tab order once its input mounts.
        warningFrame = AnimationFrame.request(() => this.warnAboutControls(element));
      }
    }

    return () => {
      if (warningFrame !== undefined) {
        AnimationFrame.cancel(warningFrame);
      }
      const count = itemCells.size;
      removeFromRegistry(this.cells, key, itemCells, cell);
      if (this.cellsByElement.get(element) === cell) {
        this.cellsByElement.delete(element);
      }
      this.updateCellCount(count, itemCells.size);
      if (kind === 'control') {
        this.notifyRow(key);
      }
      if (this.focusedControl?.cell === cell) {
        this.unwatchFocusedControl();
      }
      this.recoverFocusFrom(itemValue, element);
    };
  };

  /** Registers the link of an item's summary. Returns the cleanup that unregisters it. */
  public registerLink = (itemValue: TreeItemValue, element: HTMLElement): (() => void) => {
    const key = getItemKey(itemValue);
    const itemLinks = addToRegistry(this.links, key, element);
    return () => {
      removeFromRegistry(this.links, key, itemLinks, element);
      this.recoverFocusFrom(itemValue, element);
    };
  };

  /**
   * React detaches a ref before it removes the node, so a cell or link that unmounts
   * or swaps its element (a retry button whose error cleared) still contains focus here.
   * Once the node is gone, focus falls to the document body, so it goes back to the row.
   */
  private recoverFocusFrom(itemValue: TreeItemValue, element: HTMLElement) {
    if (contains(element, activeElement(ownerDocument(element)))) {
      this.store.interaction.recoverFocusFromRemovedControl(itemValue);
    }
  }

  /**
   * Moves a row from `previous` to `next` cells, and keeps the most cells a rendered row has
   * in the store.
   */
  private updateCellCount(previous: number, next: number) {
    const rowsByCount = this.rowsByCellCount;
    if (previous > 0) {
      rowsByCount[previous] -= 1;
    }
    if (next > 0) {
      rowsByCount[next] = (rowsByCount[next] ?? 0) + 1;
    }
    let max = rowsByCount.length - 1;
    while (max > 0 && !rowsByCount[max]) {
      max -= 1;
    }
    rowsByCount.length = max + 1;
    if (this.store.state.maxCellCount !== max) {
      this.store.set('maxCellCount', max);
    }
  }

  /** Whether the row of an item renders `Tree.Action` cells. */
  public hasControls(itemValue: TreeItemValue): boolean {
    for (const cell of this.cells.get(getItemKey(itemValue)) ?? EMPTY_ARRAY) {
      if (cell.kind === 'control') {
        return true;
      }
    }
    return false;
  }

  /**
   * Calls `listener` when the row of an item may have gained or lost its controls: as one
   * registers or unregisters, and once the row mounted with all its cells. Returns the
   * cleanup that unsubscribes it.
   */
  public subscribeToRow = (itemValue: TreeItemValue, listener: () => void): (() => void) => {
    const key = getItemKey(itemValue);
    const listeners = addToRegistry(this.rowListeners, key, listener);
    return () => removeFromRegistry(this.rowListeners, key, listeners, listener);
  };

  /**
   * Called as the row of an item mounts, after its cells registered, so its summary reads
   * them all at once.
   */
  public handleRowMount(itemValue: TreeItemValue) {
    this.notifyRow(getItemKey(itemValue));
  }

  private notifyRow(key: string) {
    this.rowListeners.get(key)?.forEach((listener) => listener());
  }

  /**
   * Whether the summary of a row spans every column: it's the only cell of its row, in a
   * grid whose rows have several.
   */
  private spansRow(cells: Cell[]): boolean {
    return (
      this.store.state.maxCellCount > 1 &&
      cells.length > 0 &&
      cells.every((cell) => cell.kind === 'summary')
    );
  }

  /**
   * Whether an element, a control's cell, owns the events it receives instead of its row. A
   * link does as interactive content.
   */
  public ownsEvents(element: Element): boolean {
    return this.cellsByElement.get(element)?.kind === 'control';
  }

  /**
   * Warns in development when an item's row doesn't render exactly one summary, or its
   * summary renders several links.
   */
  public warnAboutCells(itemValue: TreeItemValue) {
    if (process.env.NODE_ENV === 'production') {
      return;
    }
    const key = getItemKey(itemValue);
    let summaries = 0;
    for (const cell of this.cells.get(key) ?? EMPTY_ARRAY) {
      if (cell.kind === 'summary') {
        summaries += 1;
      }
    }
    if (summaries === 0) {
      warn(
        'A <Tree.Item> renders no <Tree.Summary>.',
        'Each row of the tree grid needs a row header for assistive technology to read its name.',
        'Render the name of the item inside <Tree.Summary>.',
      );
    } else if (summaries > 1) {
      warn(
        `A <Tree.Item> renders ${summaries} <Tree.Summary> parts.`,
        'Screen readers announce each of them as a header of the row.',
        'Render one <Tree.Summary> per item, and its controls in <Tree.Action>.',
      );
    } else if ((this.links.get(key)?.size ?? 0) > 1) {
      warn(
        'A <Tree.Summary> renders several <Tree.LinkAction> parts.',
        'The row follows a single link with Enter, and the keyboard reaches only the first one.',
        'Render one <Tree.LinkAction> per <Tree.Summary>, and other links in a <Tree.Action>.',
      );
    }
  }

  /** Warns in development when a `Tree.Action` cell doesn't hold exactly one control. */
  private warnAboutControls(cell: HTMLElement) {
    const elements = getCellElements(cell);
    // Natively disabled controls count: they can't take focus, but they're still the control.
    const controls = elements.filter((element) => isInTabOrder(element, elements)).length;
    // An empty cell keeps the columns of its row aligned with the other rows.
    const empty = cell.childElementCount === 0 && (cell.textContent ?? '').trim() === '';
    if (elements.length === 0 && !empty) {
      warn(
        'A <Tree.Action> holds no element that can take focus.',
        'The keyboard reaches the cell itself instead, which screen readers announce without the role or state of a control.',
        'Render a focusable control inside it, such as a <button>, or leave it empty to keep the columns aligned.',
      );
    } else if (controls > 1) {
      warn(
        `A <Tree.Action> holds ${controls} elements in the tab order.`,
        'The arrow keys only reach the first one.',
        'Render each control in its own <Tree.Action>.',
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Controls
  // ---------------------------------------------------------------------------

  /**
   * The control of a `Tree.Action` cell: the first element that can take focus and is in
   * the tab order, which skips hidden inputs, the inner elements of widgets such as a
   * combobox, and the unchecked radios of a group. Else the first element that can take
   * focus. A wrapper between the cell and its row can hide it too.
   */
  private getControl(cell: HTMLElement, itemElement: HTMLElement): HTMLElement | null {
    const elements = getCellElements(cell).filter((element) =>
      isControlFocusable(element, itemElement),
    );
    return elements.find((element) => isInTabOrder(element, elements)) ?? elements[0] ?? null;
  }

  /**
   * Tracks focus moving into a row. Returns whether it passed the focus on instead.
   *
   * A control can swap its element without its cell rendering again, such as a retry button
   * replaced by a spinner, and the focus it had then goes to what replaced it. A control or
   * link that can no longer take focus gives it back to its cell.
   */
  public handleFocus(target: Element): boolean {
    this.unwatchFocusedControl();
    // Focus moved by other means than Up and Down starts from its own column.
    if (this.verticalColumn?.element !== target) {
      this.verticalColumn = null;
    }
    if (this.passFocusFromPopup(target)) {
      return true;
    }
    const cell = this.findCell(target);
    if (
      cell == null ||
      target === cell.element ||
      (cell.kind === 'summary' &&
        !this.links.get(getItemKey(cell.itemValue))?.has(target as HTMLElement))
    ) {
      return false;
    }
    const focused = { cell, element: target };
    this.focusedControl = focused;
    this.focusedCellObserver ??= new (ownerWindow(target).MutationObserver)(
      this.handleFocusedCellMutations,
    );
    this.focusedCellObserver.observe(cell.element, FOCUSED_CELL_OBSERVER_OPTIONS);
    // The observation of the cell misses changes inside the shadow roots around the control.
    for (
      let root = target.getRootNode();
      isShadowRoot(root) && contains(cell.element, root.host);
      root = root.host.getRootNode()
    ) {
      this.focusedCellObserver.observe(root, FOCUSED_CELL_OBSERVER_OPTIONS);
    }
    // Focus that moves on, to the page or elsewhere, isn't recovered. A control removed while
    // focused doesn't count, nor does the window losing focus, which keeps the active element.
    target.addEventListener(
      'focusout',
      (event) => {
        const doc = ownerDocument(target);
        const moved = (event as FocusEvent).relatedTarget != null;
        queueMicrotask(() => {
          if (
            this.focusedControl !== focused ||
            !(moved || (target.isConnected && activeElement(doc) !== target))
          ) {
            return;
          }
          this.unwatchFocusedControl();
          // A control that becomes disabled or hidden drops focus to the body, as a removed
          // one does, and the next Tab would start from it and reach another row. One that
          // can still take focus lost it to a click on the page, or to another frame.
          const row = this.store.items.getItemDOMElement(cell.itemValue);
          if (
            !moved &&
            activeElement(doc) === doc.body &&
            row != null &&
            !(isFocusableCandidate(target) && isControlFocusable(target as HTMLElement, row))
          ) {
            this.store.interaction.recoverFocusFromRemovedControl(cell.itemValue, () =>
              this.focusCellStop(cell),
            );
          }
        });
      },
      { once: true },
    );
    return false;
  }

  /**
   * Focus that Tab in a popup opened from a row moves to another row leaves the grid instead.
   * The popup moves it past its trigger in the page, which can be the controls of the next
   * row, since every row keeps its controls in the tab order. Returns whether it moved focus.
   */
  private passFocusFromPopup(target: Element): boolean {
    const tab = this.popupTab;
    const root = this.store.context.rootRef.current;
    if (tab == null || root == null) {
      return false;
    }
    // The popup belongs to the row that rendered it, or else to the row with the tab stop,
    // which focus left for it.
    const itemValue = tab.itemValue ?? selectors.tabbableItemValue(this.store.state);
    const row = itemValue == null ? null : this.store.items.getItemDOMElement(itemValue);
    if (row != null && contains(row, target)) {
      return false;
    }
    this.popupTab = null;
    this.focusPast(tab.backward, root);
    return true;
  }

  private unwatchFocusedControl() {
    this.focusedControl = null;
    this.focusedCellObserver?.disconnect();
  }

  private handleFocusedCellMutations = () => {
    const focused = this.focusedControl;
    if (focused == null || focused.element.isConnected) {
      return;
    }
    this.unwatchFocusedControl();
    if (this.store.interaction.getFocusLocation(focused.cell.element) === 'lost') {
      this.store.interaction.recoverFocusFromRemovedControl(focused.cell.itemValue, () =>
        this.focusCellStop(focused.cell),
      );
    }
  };

  // ---------------------------------------------------------------------------
  // Layout
  // ---------------------------------------------------------------------------

  /** The registered cell that contains `node`, if any. */
  private findCell(node: Node | null): Cell | undefined {
    for (
      let current = getOwnerElement(node);
      current != null;
      current = getComposedParentElement(current)
    ) {
      const cell = this.cellsByElement.get(current);
      if (cell !== undefined) {
        return cell;
      }
    }
    return undefined;
  }

  /** The cells of a row in composed order. */
  private getCells(itemValue: TreeItemValue, itemElement: HTMLElement): Cell[] {
    const itemCells = this.cells.get(getItemKey(itemValue));
    if (itemCells == null) {
      return EMPTY_ARRAY as Cell[];
    }
    return sortInComposedOrder(
      itemElement,
      Array.from(itemCells).filter((cell) => contains(itemElement, cell.element)),
    );
  }

  /**
   * The cells and stops of an item's row. The summary stops at its link, or, in a row that
   * has controls or that it spans, at itself, so the keyboard reads the name in its column.
   * A control cell stops at its control, or at itself while it has none that can take focus,
   * so the columns stay aligned. A disabled row has stops too: it disables its own actions,
   * not its controls, which the keyboard reaches as a pointer does.
   */
  private getLayout(
    itemValue: TreeItemValue,
    itemElement = this.store.items.getItemDOMElement(itemValue),
  ): RowLayout {
    if (itemElement == null) {
      return EMPTY_LAYOUT;
    }
    const cells = this.getCells(itemValue, itemElement);
    if (cells.length === 0) {
      return { cells, stops: EMPTY_ARRAY as Stop[] };
    }
    const summaryStops = cells.some((cell) => cell.kind === 'control') || this.spansRow(cells);
    const stops: Stop[] = [];
    for (const cell of cells) {
      const element =
        cell.kind === 'summary'
          ? this.getLink(itemValue, itemElement, cell.element)
          : this.getControl(cell.element, itemElement);
      if (element != null) {
        stops.push({ element, cell });
      } else if (
        (cell.kind === 'control' || summaryStops) &&
        isControlFocusable(cell.element, itemElement)
      ) {
        stops.push({ element: cell.element, cell });
      }
    }
    return { cells, stops };
  }

  /**
   * The link of an item's summary that can take focus, which Enter on the row follows.
   * `summary` limits it to the link of that summary.
   */
  private getLink(
    itemValue: TreeItemValue,
    itemElement = this.store.items.getItemDOMElement(itemValue),
    summary?: HTMLElement,
  ): HTMLElement | null {
    if (itemElement == null) {
      return null;
    }
    for (const link of this.links.get(getItemKey(itemValue)) ?? EMPTY_ARRAY) {
      // An `<a>` without `href` can't take focus, so the summary stops at itself instead.
      if (
        (summary == null || contains(summary, link)) &&
        isFocusableCandidate(link) &&
        isControlFocusable(link, itemElement)
      ) {
        return link;
      }
    }
    return null;
  }

  /**
   * Remembers where focus is in a row: on the element at the same place in the row rendered
   * again, only in the same column, as the row may render other content before it, or else on
   * the cell in that column, as a cell can't take focus once it lost it.
   */
  public rememberFocus(itemValue: TreeItemValue, row: HTMLElement, element: Element) {
    const path = getChildPath(row, element);
    const column = this.getColumn(itemValue, element, row);
    return (renderedRow: HTMLElement) => {
      const target = followChildPath(renderedRow, path);
      if (isHTMLElement(target) && this.getColumn(itemValue, target, renderedRow) === column) {
        this.store.focus.focusElement(target);
      }
      if (column !== -1 && activeElement(ownerDocument(renderedRow)) !== target) {
        this.focusCellAt(itemValue, column);
      }
    };
  }

  /** Remembers the cell of `target` as focus leaves the grid from the row of `itemValue`. */
  public handleFocusLeave(itemValue: TreeItemValue, target: Element) {
    const itemElement = this.store.items.getItemDOMElement(itemValue);
    const column = itemElement == null ? -1 : this.getColumn(itemValue, target, itemElement);
    this.lastFocusedCell = column === -1 ? null : { itemValue, column };
  }

  /**
   * Focuses the cell focus left the grid from, while its row still has the tab stop, as the
   * APG grid pattern asks. Returns whether it did.
   */
  private focusLastFocusedCell(): boolean {
    const cell = this.lastFocusedCell;
    if (cell == null || selectors.tabbableItemValue(this.store.state) !== cell.itemValue) {
      return false;
    }
    // Without its cell, focus returns to the row, not to a summary that spans the column.
    const itemElement = this.store.items.getItemDOMElement(cell.itemValue);
    if (itemElement == null || this.getCells(cell.itemValue, itemElement)[cell.column] == null) {
      return false;
    }
    return this.focusCellAt(cell.itemValue, cell.column);
  }

  /** The column of the cell that contains `element` in its row, or `-1`. */
  private getColumn(itemValue: TreeItemValue, element: Element, itemElement: HTMLElement): number {
    const cell = this.findCell(element);
    return cell == null ? -1 : this.getCells(itemValue, itemElement).indexOf(cell);
  }

  // ---------------------------------------------------------------------------
  // Focus
  // ---------------------------------------------------------------------------

  /** Focuses a stop, and brings it into view (see `TreeFocusPlugin.focusElement`). */
  private focusStop(stop: Stop, event?: Event) {
    const element = stop.element;
    if (element === stop.cell.element) {
      const cleanups: (() => void)[] = [];
      // A cell only takes focus while the keyboard is on it, so a click on its text still
      // focuses the row. It stays focusable until focus moves elsewhere, not on blur, so
      // switching windows brings focus back to it.
      if (!element.hasAttribute('tabindex')) {
        element.setAttribute('tabindex', '-1');
        cleanups.push(() => element.removeAttribute('tabindex'));
      }
      // Screen readers read the focused cell's content without the state of the disabled
      // control it stands in for. The control can be enabled or disabled while the cell keeps
      // focus. The cell is disabled with its item too, which its own `aria-disabled="false"`
      // only keeps from reaching its control.
      if (stop.cell.kind === 'control' && element.getAttribute('aria-disabled') !== 'true') {
        // The cell's own value comes back once focus leaves. A render can change it while the
        // cell has focus, such as when its item is disabled.
        let own = element.getAttribute('aria-disabled');
        let written = own;
        const syncDisabled = (focused: boolean) => {
          const current = element.getAttribute('aria-disabled');
          if (current !== written) {
            own = current;
          }
          const disabled =
            focused &&
            (selectors.isItemDisabled(this.store.state, stop.cell.itemValue) ||
              getCellElements(element).some((cellElement) => cellElement.matches(':disabled')));
          written = disabled ? 'true' : own;
          if (written === current) {
            return;
          }
          if (written == null) {
            element.removeAttribute('aria-disabled');
          } else {
            element.setAttribute('aria-disabled', written);
          }
        };
        syncDisabled(true);
        const observer = new (ownerWindow(element).MutationObserver)(() => syncDisabled(true));
        observer.observe(element, DISABLED_OBSERVER_OPTIONS);
        // A disabled fieldset disables the controls inside it too.
        for (let fieldset = closest(element, 'fieldset'); fieldset;) {
          observer.observe(fieldset, { attributeFilter: ['disabled'] });
          fieldset = closest(fieldset.parentNode, 'fieldset');
        }
        cleanups.push(() => {
          observer.disconnect();
          syncDisabled(false);
        });
      }
      if (cleanups.length > 0) {
        const removeListener = addEventListener(
          ownerDocument(element),
          'focusin',
          (focusEvent) => {
            if (getTarget(focusEvent) !== element) {
              removeListener();
              cleanups.forEach((cleanup) => cleanup());
            }
          },
          true,
        );
      }
    }
    this.store.focus.focusElement(element, event);
  }

  /** Focuses the stop of a cell. Returns whether it has one. */
  private focusCellStop(cell: Cell): boolean {
    const stop = this.getLayout(cell.itemValue).stops.find((candidate) => candidate.cell === cell);
    if (stop == null) {
      return false;
    }
    this.focusStop(stop);
    return true;
  }

  /** Focuses the stop of the cell in `column` of an item's row. Returns whether it has one. */
  private focusCellAt(itemValue: TreeItemValue, column: number, event?: Event): boolean {
    const stop = this.getStopAt(itemValue, column);
    if (stop == null) {
      return false;
    }
    this.focusStop(stop, event);
    return true;
  }

  /** The stop of the cell in `column` of an item's row, which a summary spanning it covers. */
  private getStopAt(itemValue: TreeItemValue, column: number): Stop | undefined {
    const layout = this.getSettledLayout(itemValue);
    let cell = layout.cells[column];
    if (cell == null && column > 0 && this.spansRow(layout.cells)) {
      cell = layout.cells[0];
    }
    return cell == null ? undefined : layout.stops.find((candidate) => candidate.cell === cell);
  }

  /**
   * The layout of a row the keyboard moves into. The keyboard can move faster than a group
   * expands: the row is put in its final place first, so it keeps focus once the transition
   * ends.
   */
  private getSettledLayout(itemValue: TreeItemValue): RowLayout {
    this.store.expansion.settleItem(itemValue);
    return this.getLayout(itemValue);
  }

  // ---------------------------------------------------------------------------
  // Keys
  // ---------------------------------------------------------------------------

  /**
   * Tab moves through the focused row, then out of the grid, and the keys pressed in a cell
   * move through the stops of the row (see `handleCellKeyDown`).
   */
  public handleKeyDown(
    event: React.KeyboardEvent,
    itemValue: TreeItemValue,
    row: HTMLElement | null,
    target: Element,
  ): RowKey | null {
    if (row != null && isTabMove(event) && this.moveTab(event, row, target)) {
      return null;
    }
    if (row == null || target === row) {
      return ROW_KEY;
    }
    return this.handleCellKeyDown(event, itemValue, row, target);
  }

  /**
   * Arrow Right on a row focuses its first stop. The cells register as the row renders, so it
   * waits for a row that isn't rendered.
   */
  public enter(itemValue: TreeItemValue, event: React.KeyboardEvent, fallback: () => void) {
    this.actOnCells(itemValue, event, () => {
      const stops = this.getSettledLayout(itemValue).stops;
      if (stops.length > 0) {
        this.focusStop(stops[0]);
      } else {
        fallback();
      }
    });
  }

  /**
   * Enter on a row follows the link of its summary, as on a link that has focus itself, with
   * the modifiers held.
   */
  public followLink(itemValue: TreeItemValue, event: React.KeyboardEvent) {
    // A disabled item doesn't follow it, nor does a row that never rendered, whose link the
    // user hasn't seen.
    if (
      selectors.isItemDisabled(this.store.state, itemValue) ||
      !this.store.items.hasRendered(itemValue)
    ) {
      return;
    }
    this.actOnCells(itemValue, event, () => {
      const link = this.getLink(itemValue);
      if (link != null) {
        event.preventDefault();
        dispatchClickWithModifiers(link, event);
      }
    });
  }

  /**
   * Runs `action`, which a key applies to the cells of the row of the item the keyboard is on.
   * While the list holds focus for a row that isn't rendered, the row takes focus once it
   * renders, with its cells, and `action` runs then.
   */
  private actOnCells(itemValue: TreeItemValue, event: React.KeyboardEvent, action: () => void) {
    if (this.store.items.getItemDOMElement(itemValue) == null) {
      event.preventDefault();
      this.store.focus.focusItem(itemValue, event.nativeEvent, action);
    } else {
      action();
    }
  }

  /**
   * Keys pressed inside a cell. A control keeps every key it uses, and the other navigation keys
   * move through the stops of the row, or to another row in the same column. Modified keys stay
   * with the control and the browser, except Ctrl+Home and Ctrl+End.
   */
  private handleCellKeyDown(
    event: React.KeyboardEvent,
    itemValue: TreeItemValue,
    itemElement: HTMLElement,
    target: Element,
  ): RowKey | null {
    const key = event.key;
    const activation = key === ' ' || key === 'Enter';
    if (!activation && !NAVIGATION_KEYS.has(key)) {
      return null;
    }
    const cell = this.findCell(target);
    if (cell == null || !contains(itemElement, cell.element)) {
      return null;
    }
    const element = target as HTMLElement;
    let focus: 'cell' | 'link' | 'control';
    if (element === cell.element) {
      focus = 'cell';
    } else if (cell.kind === 'control') {
      // The other elements of the cell, such as the inner buttons of a widget, keep their keys.
      if (element !== this.getControl(cell.element, itemElement)) {
        return null;
      }
      focus = 'control';
    } else if (this.links.get(getItemKey(itemValue))?.has(element)) {
      focus = 'link';
    } else {
      // Other content of the summary, such as a nested widget, keeps its keys.
      return null;
    }

    const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
    if (activation) {
      if (modified || event.defaultPrevented) {
        return null;
      }
      // A cell has no action of its own, so it acts on its row. The browser clicks a link on
      // Enter only.
      if (focus === 'cell') {
        return ROW_KEY;
      }
      if (focus === 'link' && key === ' ') {
        // Holding Space follows the link once, as the row ignores repeated keys.
        if (!event.repeat) {
          element.click();
        }
        event.preventDefault();
      }
      return null;
    }
    const columnEdgeKey =
      (key === 'Home' || key === 'End') &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey;
    // A disabled control can't act on any key, so the navigation keys move focus away from it,
    // including from one that stays focusable, which prevents every key to block its
    // activation. An enabled control in a disabled row keeps them.
    const disabledFocusable =
      focus === 'control' && element.getAttribute('aria-disabled') === 'true';
    if (
      (event.defaultPrevented && !disabledFocusable) ||
      (modified && !columnEdgeKey) ||
      isImeKeyDown(event.nativeEvent)
    ) {
      return null;
    }
    // The keys the focused element keeps: none for a cell, a link, or a disabled control.
    const available = focus === 'control' && !disabledFocusable;
    const keys: ControlKeys = available
      ? getDefaultControlKeys(element, cell.element)
      : EMPTY_OBJECT;
    const forwardKey = this.store.state.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    switch (key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        // A text field keeps the arrow that moves its caret.
        if (keys.horizontal === 'control' || (available && keepsHorizontalArrow(element, key))) {
          return null;
        }
        // Bounded: backward from the first stop returns to the row, forward from the last one
        // stays put.
        const stops = this.getLayout(itemValue, itemElement).stops;
        const index = stops.findIndex((stop) => stop.cell === cell);
        if (key === forwardKey) {
          if (index < stops.length - 1) {
            this.focusStop(stops[index + 1], event.nativeEvent);
          }
        } else if (index > 0) {
          this.focusStop(stops[index - 1], event.nativeEvent);
        } else {
          this.store.focus.focusElement(itemElement, event.nativeEvent);
        }
        break;
      }
      case 'ArrowDown':
      case 'ArrowUp':
        // The row moves to the next or previous row, in the same column.
        return keys.vertical === 'control'
          ? null
          : this.keepColumn(itemValue, itemElement, element, cell);
      case 'Home':
      case 'End': {
        if (keys.homeEnd === 'control') {
          return null;
        }
        // Ctrl+Home and Ctrl+End move to the first or last row, in the same column.
        if (columnEdgeKey) {
          return this.keepColumn(itemValue, itemElement, element, cell);
        }
        const stops = this.getLayout(itemValue, itemElement).stops;
        if (stops.length === 0) {
          this.store.focus.focusElement(itemElement, event.nativeEvent);
        } else {
          this.focusStop(stops[key === 'Home' ? 0 : stops.length - 1], event.nativeEvent);
        }
        break;
      }
      default:
        // Escape, which the row itself leaves to the containing UI. It stops at the row, so an
        // enclosing dialog stays open.
        if (keys.escape === 'control') {
          return null;
        }
        event.stopPropagation();
        this.store.focus.focusElement(itemElement, event.nativeEvent);
        break;
    }
    event.preventDefault();
    return null;
  }

  /**
   * Hands a key that moves to another row, pressed on `element` in `cell`, back to the row,
   * which focuses the stop in the same column of the row it moves to, or that row when it has
   * none there. The column is the one of the cell, or the one the last move came from while
   * focus stays where it moved to.
   */
  private keepColumn(
    itemValue: TreeItemValue,
    itemElement: HTMLElement,
    element: Element,
    cell: Cell,
  ): RowKey {
    const remembered = this.verticalColumn;
    const column =
      remembered?.element === element
        ? remembered.column
        : this.getCells(itemValue, itemElement).indexOf(cell);
    return {
      inRow: (targetItem, cause) => {
        const stop = this.getStopAt(targetItem, column);
        if (stop == null) {
          return false;
        }
        this.focusStop(stop, cause);
        // After the focus, which forgets the column of the stop focus left.
        this.verticalColumn = { element: stop.element, column };
        return true;
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Tab sequence
  // ---------------------------------------------------------------------------
  // The controls of every row stay in the tab order, so the tree moves Tab itself: through
  // the focused row (see `handleKeyDown`), then out of the grid. The guards `Tree.List`
  // renders around the grid send the focus Tab brings in to the tab stop.

  /** Renders the guards around the list. Here, so a tree without controls doesn't bundle them. */
  public readonly FocusGuards = TreeGridFocusGuards;

  public readonly beforeGuardRef: React.RefObject<HTMLElement | null> = { current: null };

  public readonly afterGuardRef: React.RefObject<HTMLElement | null> = { current: null };

  /** Called as a keydown from a popup bubbles through the row that rendered the popup. */
  public handlePopupKeyDown(event: Event, itemValue: TreeItemValue) {
    this.popupKeyDown = { event, itemValue };
  }

  /**
   * Moves Tab and Shift+Tab pressed on the list, which holds focus for a row that isn't
   * rendered, out of the grid, and follows the ones pressed in popups. Returns whether it
   * handled the key.
   */
  public handleTabKeyDown(event: React.KeyboardEvent, target: Element): boolean {
    if (!isTabMove(event)) {
      return false;
    }
    const backward = event.shiftKey;
    // The list holds focus for a row that isn't rendered.
    if (target === event.currentTarget) {
      return this.leave(backward);
    }
    // A popup opened from a row keeps its own tab order, but the focus it moves to another
    // row goes past the grid (see `passFocusFromPopup`).
    if (!contains(event.currentTarget, target)) {
      const popupKeyDown = this.popupKeyDown;
      this.popupKeyDown = null;
      this.popupTab = {
        backward,
        itemValue: popupKeyDown?.event === event.nativeEvent ? popupKeyDown.itemValue : null,
      };
      this.store.timeoutManager.start('grid-popup-tab', 0, () => {
        this.popupTab = null;
      });
    }
    return false;
  }

  /**
   * Moves Tab and Shift+Tab pressed on `target` in the focused row through the row, then out
   * of the grid. Returns whether it handled the key.
   */
  private moveTab(event: React.KeyboardEvent, row: HTMLElement, target: Element): boolean {
    const backward = event.shiftKey;
    const next = getAdjacentTabbable(row, target, backward);
    // Shift+Tab from the first control returns to the row.
    const destination = next ?? (backward && target !== row ? row : null);
    if (destination == null) {
      return this.leave(backward);
    }
    event.preventDefault();
    this.store.focus.focusElement(destination, event.nativeEvent);
    return true;
  }

  /**
   * Focuses the guard on one side of the grid, from where the browser's Tab moves on to the
   * element before or after the tree.
   */
  private leave(backward: boolean): boolean {
    const guard = (backward ? this.beforeGuardRef : this.afterGuardRef).current;
    if (guard == null) {
      return false;
    }
    this.passingGuard = true;
    try {
      guard.focus({ preventScroll: true });
    } finally {
      this.passingGuard = false;
    }
    return true;
  }

  /**
   * Focus that reaches a guard from outside the tree enters it at the cell it left the tree
   * from, or else at the tab stop. Focus from inside, which the browser or a popup moved
   * without the tree, goes on past the tree.
   */
  public handleGuardFocus = (event: React.FocusEvent) => {
    const root = this.store.context.rootRef.current;
    if (this.passingGuard || root == null) {
      return;
    }
    const before = event.currentTarget === this.beforeGuardRef.current;
    const popupTab = this.popupTab;
    this.popupTab = null;
    // A popup that closes as Tab leaves it can drop focus before it moves it here. Focus
    // Tab moves the other way enters the tree, such as Shift+Tab from a popup after it.
    if (contains(root, event.relatedTarget as Element | null) || popupTab?.backward === before) {
      this.focusPast(before, root);
      return;
    }
    // Focus coming back from a popup returns to the row that opened it.
    const popupItemId = popupTab?.itemValue;
    if (popupItemId != null && selectors.isItemFocusTarget(this.store.state, popupItemId)) {
      this.store.focus.focusItem(popupItemId);
    } else if (
      !this.focusLastFocusedCell() &&
      !this.store.focus.focusTabStop() &&
      root.tabIndex >= 0
    ) {
      // The list is the tab stop while no row can take focus, such as in an empty tree.
      root.focus({ preventScroll: true });
    }
    // A disabled or hidden tree is out of the tab order.
    if (!contains(root, activeElement(ownerDocument(root)))) {
      this.focusPast(!before, root);
    }
  };

  /** Focuses the element the tab order reaches past the guard on one side of the grid. */
  private focusPast(before: boolean, root: HTMLElement) {
    if (gridsPassingFocus?.has(this)) {
      return;
    }
    const guard = (before ? this.beforeGuardRef : this.afterGuardRef).current;
    const next = getTabbableNearElement(guard, before ? -1 : 1, root);
    // It wraps around, or stays on the guard, when nothing else in the page is tabbable.
    if (next === this.beforeGuardRef.current || next === this.afterGuardRef.current) {
      return;
    }
    const first = gridsPassingFocus == null;
    gridsPassingFocus ??= new Set();
    gridsPassingFocus.add(this);
    try {
      next?.focus();
    } finally {
      if (first) {
        gridsPassingFocus = null;
      }
    }
  }
}

/** Whether a key is a Tab or Shift+Tab that the tree moves. */
function isTabMove(event: React.KeyboardEvent): boolean {
  return (
    event.key === 'Tab' &&
    !event.defaultPrevented &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !isImeKeyDown(event.nativeEvent)
  );
}

/**
 * The element Tab or Shift+Tab reaches from `active` in its row, in the row's tab order, or
 * `null` past its first or last one.
 */
function getAdjacentTabbable(
  row: HTMLElement,
  active: Element,
  backward: boolean,
): HTMLElement | null {
  const elements = tabbable(row).filter(isHTMLElement);
  if (active === row) {
    return backward ? null : (elements[0] ?? null);
  }
  const index = elements.findIndex((element) => element === active);
  let nextIndex = index + (backward ? -1 : 1);
  // Focus can be out of the tab order, such as on a cell the arrows reached: Tab goes on
  // from where it sits among the others.
  if (index === -1) {
    const position = sortInComposedOrder(
      row,
      [...elements, active].map((element) => ({ element })),
    ).findIndex((entry) => entry.element === active);
    nextIndex = backward ? position - 1 : position;
  }
  return elements[nextIndex] ?? null;
}

/** Whether Tab reaches `element`, among the other `elements` of its cell. */
function isInTabOrder(element: HTMLElement, elements: HTMLElement[]): boolean {
  return getTabIndex(element) >= 0 && isTabbableRadio(element, elements);
}

/**
 * The elements of a `Tree.Action` cell that focus can reach when shown and enabled, except
 * the ones hidden from assistive technology, such as the focus guards of an open popup.
 */
function getCellElements(cell: HTMLElement): HTMLElement[] {
  return getFocusableCandidates(cell).filter(
    (element): element is HTMLElement =>
      isHTMLElement(element) &&
      !element.hasAttribute(FOCUS_GUARD_ATTRIBUTE) &&
      !isHiddenFromAssistiveTechnology(element, cell),
  );
}

/** The element itself, the host of a shadow root, or the parent of another node. */
function getOwnerElement(node: Node | null): Element | null {
  if (isShadowRoot(node)) {
    return node.host;
  }
  return isElement(node) ? node : (node?.parentElement ?? null);
}

function addToRegistry<T>(registry: Map<string, Set<T>>, key: string, entry: T): Set<T> {
  let entries = registry.get(key);
  if (entries == null) {
    entries = new Set();
    registry.set(key, entries);
  }
  entries.add(entry);
  return entries;
}

function removeFromRegistry<T>(
  registry: Map<string, Set<T>>,
  key: string,
  entries: Set<T>,
  entry: T,
) {
  entries.delete(entry);
  if (entries.size === 0 && registry.get(key) === entries) {
    registry.delete(key);
  }
}
