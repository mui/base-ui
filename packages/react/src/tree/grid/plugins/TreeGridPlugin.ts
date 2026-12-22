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
import { getFocusLocation } from '../../plugins/TreeFocusPlugin';
import { ROW_KEY } from '../../plugins/TreeRowNavigation';
import type { RowFocusMemory, RowKey, TreeRowNavigation } from '../../plugins/TreeRowNavigation';
import { COMPOSITE_KEYS } from '../../../internals/composite/composite';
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

interface Cell {
  itemValue: TreeItemValue;
  element: HTMLElement;
  kind: 'summary' | 'control';
}

/** A place the arrows stop at in a row: at most one per cell. */
interface Stop {
  element: HTMLElement;
  cell: Cell;
}

interface RowLayout {
  /** The cells in composed order, hidden ones included, so columns line up across rows. */
  cells: Cell[];
  stops: Stop[];
}

const EMPTY_LAYOUT: RowLayout = { cells: [], stops: [] };

const FOCUS_GUARD_ATTRIBUTE = createAttribute('focus-guard');

const NAVIGATION_KEYS = new Set([...COMPOSITE_KEYS, 'Escape']);

const FOCUSED_CELL_OBSERVER_OPTIONS: MutationObserverInit = { childList: true, subtree: true };

const DISABLED_OBSERVER_OPTIONS: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributeFilter: ['disabled', 'aria-disabled'],
};

/** The grids sending focus past their guards, so unavailable grids can't pass it in a loop. */
let gridsPassingFocus: Set<TreeGridPlugin<any>> | null = null;

function keepsHorizontalArrow(element: Element, key: string): boolean {
  if (element.localName !== 'input' && element.localName !== 'textarea') {
    return false;
  }
  const { selectionStart, selectionEnd, value } = element as HTMLInputElement | HTMLTextAreaElement;
  if (selectionStart == null) {
    return false;
  }
  if (selectionStart !== selectionEnd || (selectionStart > 0 && selectionStart < value.length)) {
    return true;
  }
  // The caret follows the text's direction, which can differ from the tree's.
  const isRtl = ownerWindow(element).getComputedStyle(element).direction === 'rtl';
  const forward = key === (isRtl ? 'ArrowLeft' : 'ArrowRight');
  return forward ? selectionStart < value.length : selectionStart > 0;
}

export class TreeGridPlugin<TItem = TreeDefaultItem> implements TreeRowNavigation {
  static install(store: TreeStore<any, any>) {
    const grid = new TreeGridPlugin(store);
    store.grid = grid;
    store.rowNavigation = grid;
  }

  declare private store: TreeStore<TreeMultiple | undefined, TItem>;

  private cells = new Map<TreeItemValue, Set<Cell>>();

  private cellsByElement = new WeakMap<Element, Cell>();

  private links = new Map<TreeItemValue, Set<HTMLElement>>();

  /** The number of rows with each number of cells. Index 0, never counted, is the floor. */
  private rowsByCellCount: number[] = [0];

  private rowListeners = new Map<TreeItemValue, Set<() => void>>();

  /**
   * A summary that spans its row covers every column, so the next Up or Down goes on in the column
   * it started from.
   */
  private verticalColumn: { element: Element; column: number } | null = null;

  private focusedControl: { cell: Cell; element: Element } | null = null;

  private lastFocusedCell: { itemValue: TreeItemValue; column: number } | null = null;

  private focusedCellObserver: MutationObserver | null = null;

  /** Whether the grid itself moves focus to a guard, which the guard then leaves to the browser. */
  private passingGuard = false;

  /** A Tab pressed in a popup opened from a row, until the browser moved focus for it. */
  private popupTab: { backward: boolean; itemValue: TreeItemValue | null } | null = null;

  private popupKeyDown: { event: Event; itemValue: TreeItemValue } | null = null;

  constructor(store: TreeStore<TreeMultiple | undefined, TItem>) {
    this.store = store;
  }

  public registerCell = (
    itemValue: TreeItemValue,
    element: HTMLElement,
    kind: Cell['kind'],
  ): (() => void) => {
    const cell: Cell = { itemValue, element, kind };
    const itemCells = addToRegistry(this.cells, itemValue, cell);
    this.cellsByElement.set(element, cell);
    this.updateCellCount(itemCells.size - 1, itemCells.size);
    let warningFrame: number | undefined;
    if (kind === 'control') {
      this.notifyRow(itemValue);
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
      removeFromRegistry(this.cells, itemValue, itemCells, cell);
      if (this.cellsByElement.get(element) === cell) {
        this.cellsByElement.delete(element);
      }
      this.updateCellCount(count, itemCells.size);
      if (kind === 'control') {
        this.notifyRow(itemValue);
      }
      if (this.focusedControl?.cell === cell) {
        this.unwatchFocusedControl();
      }
      this.recoverFocusFrom(itemValue, element);
    };
  };

  public registerLink = (itemValue: TreeItemValue, element: HTMLElement): (() => void) => {
    const itemLinks = addToRegistry(this.links, itemValue, element);
    return () => {
      removeFromRegistry(this.links, itemValue, itemLinks, element);
      this.recoverFocusFrom(itemValue, element);
    };
  };

  /** React detaches a ref before it removes the node, so focus is still in the element here. */
  private recoverFocusFrom(itemValue: TreeItemValue, element: HTMLElement) {
    if (contains(element, activeElement(ownerDocument(element)))) {
      this.store.focus.recoverFocusFromRemovedControl(itemValue);
    }
  }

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

  public hasControls(itemValue: TreeItemValue): boolean {
    for (const cell of this.cells.get(itemValue) ?? EMPTY_ARRAY) {
      if (cell.kind === 'control') {
        return true;
      }
    }
    return false;
  }

  public subscribeToRow = (itemValue: TreeItemValue, listener: () => void): (() => void) => {
    const listeners = addToRegistry(this.rowListeners, itemValue, listener);
    return () => removeFromRegistry(this.rowListeners, itemValue, listeners, listener);
  };

  /** Runs after the cells of the row registered, so its summary reads them all at once. */
  public handleRowMount(itemValue: TreeItemValue) {
    this.notifyRow(itemValue);
  }

  private notifyRow(itemValue: TreeItemValue) {
    this.rowListeners.get(itemValue)?.forEach((listener) => listener());
  }

  private spansRow(cells: Cell[]): boolean {
    return (
      this.store.state.maxCellCount > 1 &&
      cells.length > 0 &&
      cells.every((cell) => cell.kind === 'summary')
    );
  }

  /** A link isn't included: it owns its events as interactive content. */
  public ownsEvents(element: Element): boolean {
    return this.cellsByElement.get(element)?.kind === 'control';
  }

  public warnAboutCells(itemValue: TreeItemValue) {
    if (process.env.NODE_ENV === 'production') {
      return;
    }
    let summaries = 0;
    for (const cell of this.cells.get(itemValue) ?? EMPTY_ARRAY) {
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
    } else if ((this.links.get(itemValue)?.size ?? 0) > 1) {
      warn(
        'A <Tree.Summary> renders several <Tree.LinkAction> parts.',
        'The row follows a single link with Enter, and the keyboard reaches only the first one.',
        'Render one <Tree.LinkAction> per <Tree.Summary>, and other links in a <Tree.Action>.',
      );
    }
  }

  private warnAboutControls(cell: HTMLElement) {
    const elements = getCellElements(cell);
    // Natively disabled controls count: they can't take focus, but they're still the control.
    const controls = elements.filter((element) => isInTabOrder(element, elements)).length;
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

  /**
   * Prefers an element in the tab order, which skips hidden inputs, the inner elements of widgets
   * such as a combobox, and the unchecked radios of a group.
   */
  private getControl(cell: HTMLElement, itemElement: HTMLElement): HTMLElement | null {
    const elements = getCellElements(cell).filter((element) =>
      isControlFocusable(element, itemElement),
    );
    return elements.find((element) => isInTabOrder(element, elements)) ?? elements[0] ?? null;
  }

  /**
   * A control can swap its element without its cell rendering again, such as a retry button
   * replaced by a spinner, and the focus it had then goes to what replaced it.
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
      (cell.kind === 'summary' && !this.links.get(cell.itemValue)?.has(target as HTMLElement))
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
          const row = this.store.rows.getItemDOMElement(cell.itemValue);
          if (
            !moved &&
            activeElement(doc) === doc.body &&
            row != null &&
            !(isFocusableCandidate(target) && isControlFocusable(target as HTMLElement, row))
          ) {
            this.store.focus.recoverFocusFromRemovedControl(cell.itemValue, () =>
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
   * A popup moves Tab past its trigger in the page, which can be to the controls of the next row,
   * since every row keeps its controls in the tab order. That focus leaves the grid instead.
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
    const row = itemValue == null ? null : this.store.rows.getItemDOMElement(itemValue);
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
    if (getFocusLocation(focused.cell.element) === 'lost') {
      this.store.focus.recoverFocusFromRemovedControl(focused.cell.itemValue, () =>
        this.focusCellStop(focused.cell),
      );
    }
  };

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

  private getCells(itemValue: TreeItemValue, itemElement: HTMLElement): Cell[] {
    const itemCells = this.cells.get(itemValue);
    if (itemCells == null) {
      return EMPTY_ARRAY as Cell[];
    }
    return sortInComposedOrder(
      itemElement,
      Array.from(itemCells).filter((cell) => contains(itemElement, cell.element)),
    );
  }

  /**
   * The summary stops at itself in a row that has controls or that it spans, so the keyboard reads
   * the name in its column. A control cell without a control that can take focus stops at itself,
   * so the columns stay aligned. A disabled row has stops too: it disables its own actions, not its
   * controls, which the keyboard reaches as a pointer does.
   */
  private getLayout(
    itemValue: TreeItemValue,
    itemElement = this.store.rows.getItemDOMElement(itemValue),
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

  private getLink(
    itemValue: TreeItemValue,
    itemElement = this.store.rows.getItemDOMElement(itemValue),
    summary?: HTMLElement,
  ): HTMLElement | null {
    if (itemElement == null) {
      return null;
    }
    for (const link of this.links.get(itemValue) ?? EMPTY_ARRAY) {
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

  /** The new row can render other content before the element, so its place alone isn't enough. */
  public rememberFocus(
    itemValue: TreeItemValue,
    row: HTMLElement,
    element: Element,
  ): RowFocusMemory {
    const column = this.getColumn(itemValue, element, row);
    return {
      matches: (target, renderedRow) => this.getColumn(itemValue, target, renderedRow) === column,
      fallback: () => {
        if (column !== -1) {
          this.focusCellAt(itemValue, column);
        }
      },
    };
  }

  public handleFocusLeave(itemValue: TreeItemValue, target: Element) {
    const itemElement = this.store.rows.getItemDOMElement(itemValue);
    const column = itemElement == null ? -1 : this.getColumn(itemValue, target, itemElement);
    this.lastFocusedCell = column === -1 ? null : { itemValue, column };
  }

  /** Tab goes back to the cell focus left the grid from, as the APG grid pattern asks. */
  private focusLastFocusedCell(): boolean {
    const cell = this.lastFocusedCell;
    if (cell == null || selectors.tabbableItemValue(this.store.state) !== cell.itemValue) {
      return false;
    }
    // Without its cell, focus returns to the row, not to a summary that spans the column.
    const itemElement = this.store.rows.getItemDOMElement(cell.itemValue);
    if (itemElement == null || this.getCells(cell.itemValue, itemElement)[cell.column] == null) {
      return false;
    }
    return this.focusCellAt(cell.itemValue, cell.column);
  }

  private getColumn(itemValue: TreeItemValue, element: Element, itemElement: HTMLElement): number {
    const cell = this.findCell(element);
    return cell == null ? -1 : this.getCells(itemValue, itemElement).indexOf(cell);
  }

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

  private focusCellStop(cell: Cell): boolean {
    const stop = this.getLayout(cell.itemValue).stops.find((candidate) => candidate.cell === cell);
    if (stop == null) {
      return false;
    }
    this.focusStop(stop);
    return true;
  }

  private focusCellAt(itemValue: TreeItemValue, column: number, event?: Event): boolean {
    const stop = this.getStopAt(itemValue, column);
    if (stop == null) {
      return false;
    }
    this.focusStop(stop, event);
    return true;
  }

  private getStopAt(itemValue: TreeItemValue, column: number): Stop | undefined {
    const layout = this.getSettledLayout(itemValue);
    let cell = layout.cells[column];
    if (cell == null && column > 0 && this.spansRow(layout.cells)) {
      cell = layout.cells[0];
    }
    return cell == null ? undefined : layout.stops.find((candidate) => candidate.cell === cell);
  }

  private getSettledLayout(itemValue: TreeItemValue): RowLayout {
    this.store.expansion.settleItem(itemValue);
    return this.getLayout(itemValue);
  }

  public handleKeyDown(
    event: React.KeyboardEvent,
    itemValue: TreeItemValue | null,
    row: HTMLElement | null,
    target: Element,
  ): RowKey | null {
    if (
      isTabMove(event) &&
      (row == null ? this.leave(event.shiftKey) : this.moveTab(event, row, target))
    ) {
      return null;
    }
    if (itemValue == null || row == null || target === row) {
      return ROW_KEY;
    }
    return this.handleCellKeyDown(event, itemValue, row, target);
  }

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

  public followLink(itemValue: TreeItemValue, event: React.KeyboardEvent) {
    // A disabled item doesn't follow it, nor does a row that never rendered, whose link the
    // user hasn't seen.
    if (
      selectors.isItemDisabled(this.store.state, itemValue) ||
      !this.store.rows.hasRendered(itemValue)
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

  /** For a row that isn't rendered, `action` runs once it renders and takes focus. */
  private actOnCells(itemValue: TreeItemValue, event: React.KeyboardEvent, action: () => void) {
    if (this.store.rows.getItemDOMElement(itemValue) == null) {
      event.preventDefault();
      this.store.focus.focusItem(itemValue, event.nativeEvent, () => {
        action();
        return false;
      });
    } else {
      action();
    }
  }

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
    } else if (this.links.get(itemValue)?.has(element)) {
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
    const available = focus === 'control' && !disabledFocusable;
    const keys: ControlKeys = available
      ? getDefaultControlKeys(element, cell.element)
      : EMPTY_OBJECT;
    const forwardKey = this.store.state.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    switch (key) {
      case 'ArrowLeft':
      case 'ArrowRight': {
        if (keys.horizontal === 'control' || (available && keepsHorizontalArrow(element, key))) {
          return null;
        }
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
        return keys.vertical === 'control'
          ? null
          : this.keepColumn(itemValue, itemElement, element, cell);
      case 'Home':
      case 'End': {
        if (keys.homeEnd === 'control') {
          return null;
        }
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
          // A nonempty search input clears on Escape as a browser default action.
          // Let it do so before an enclosing dialog can dismiss and prevent it.
          if (element.matches('input[type="search"]')) {
            event.stopPropagation();
          }
          return null;
        }
        event.stopPropagation();
        this.store.focus.focusElement(itemElement, event.nativeEvent);
        break;
    }
    event.preventDefault();
    return null;
  }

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

  // The controls of every row stay in the tab order, so the tree moves Tab itself: through the
  // focused row, then out of the grid. The guards `Tree.List` renders around the grid send the
  // focus Tab brings in to the tab stop.

  /** On the plugin, so a tree without controls doesn't bundle them. */
  public readonly FocusGuards = TreeGridFocusGuards;

  public readonly beforeGuardRef: React.RefObject<HTMLElement | null> = { current: null };

  public readonly afterGuardRef: React.RefObject<HTMLElement | null> = { current: null };

  public handlePopupKeyDown(event: React.KeyboardEvent, itemValue: TreeItemValue | null) {
    if (itemValue != null) {
      this.popupKeyDown = { event: event.nativeEvent, itemValue };
      return;
    }
    if (!isTabMove(event)) {
      return;
    }
    const popupKeyDown = this.popupKeyDown;
    this.popupKeyDown = null;
    this.popupTab = {
      backward: event.shiftKey,
      itemValue: popupKeyDown?.event === event.nativeEvent ? popupKeyDown.itemValue : null,
    };
    this.store.timeoutManager.start('grid-popup-tab', 0, () => {
      this.popupTab = null;
    });
  }

  private moveTab(event: React.KeyboardEvent, row: HTMLElement, target: Element): boolean {
    const backward = event.shiftKey;
    const next = getAdjacentTabbable(row, target, backward);
    const destination = next ?? (backward && target !== row ? row : null);
    if (destination == null) {
      return this.leave(backward);
    }
    event.preventDefault();
    this.store.focus.focusElement(destination, event.nativeEvent);
    return true;
  }

  /** The browser's own Tab then moves on from the guard, past the tree. */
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
   * Focus from inside, which the browser or a popup moved without the tree, goes on past the
   * tree.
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

function isInTabOrder(element: HTMLElement, elements: HTMLElement[]): boolean {
  return getTabIndex(element) >= 0 && isTabbableRadio(element, elements);
}

function getCellElements(cell: HTMLElement): HTMLElement[] {
  return getFocusableCandidates(cell).filter(
    (element): element is HTMLElement =>
      isHTMLElement(element) &&
      !element.hasAttribute(FOCUS_GUARD_ATTRIBUTE) &&
      !isHiddenFromAssistiveTechnology(element, cell),
  );
}

function getOwnerElement(node: Node | null): Element | null {
  if (isShadowRoot(node)) {
    return node.host;
  }
  return isElement(node) ? node : (node?.parentElement ?? null);
}

function addToRegistry<T>(
  registry: Map<TreeItemValue, Set<T>>,
  itemValue: TreeItemValue,
  entry: T,
): Set<T> {
  let entries = registry.get(itemValue);
  if (entries == null) {
    entries = new Set();
    registry.set(itemValue, entries);
  }
  entries.add(entry);
  return entries;
}

function removeFromRegistry<T>(
  registry: Map<TreeItemValue, Set<T>>,
  itemValue: TreeItemValue,
  entries: Set<T>,
  entry: T,
) {
  entries.delete(entry);
  if (entries.size === 0 && registry.get(itemValue) === entries) {
    registry.delete(itemValue);
  }
}
