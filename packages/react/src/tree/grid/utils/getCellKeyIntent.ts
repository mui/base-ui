import {
  getFirstNavigableItem,
  getLastNavigableItem,
  getNextNavigableItem,
  getPreviousNavigableItem,
} from '../../store/treeNavigation';
import type { TreeItemValue, TreeState } from '../../store/types';
import type { ControlKeys } from './getDefaultControlKeys';
import { isImeKeyDown } from '../../../internals/isImeKeyDown';

/** Finds the row a move in the column goes to, from the row the key was pressed in. */
export type CellKeyTargetRow = (state: TreeState, itemValue: TreeItemValue) => TreeItemValue | null;

/** What a key pressed in a cell of a row does. */
export type CellKeyIntent =
  /** The control or the browser keeps the key. */
  | { type: 'control' }
  /** The row handles the key as if it was pressed on the row. */
  | { type: 'row' }
  /** Focus moves to another stop of the row. */
  | { type: 'stop'; index: number }
  /** Focus returns to the row. Escape also stops there, so an enclosing dialog stays open. */
  | { type: 'focus-row'; stopPropagation: boolean }
  /** Focus moves to the same column in another row. */
  | { type: 'column'; row: CellKeyTargetRow }
  /** The focused link follows its `href`, as a click would. */
  | { type: 'click' }
  /** The key is consumed and focus stays, such as forward from the last stop. */
  | { type: 'none' };

/** The parts of the keyboard event the decision reads, as a React keyboard event has them. */
export interface CellKeyEvent {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
  nativeEvent: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>;
}

/** What the grid knows about the focused element and its row. */
export interface CellKeyFacts {
  isRtl: boolean;
  /** What has focus: a cell itself, the link of a summary, or the control of a cell. */
  focus: 'cell' | 'link' | 'control';
  /**
   * Whether the control is disabled but stays focusable. It prevents every key to
   * block its activation, while the navigation keys still apply.
   */
  disabledFocusable: boolean;
  /** The keys the focused element keeps: none for a cell, a link, or a disabled control. */
  keys: ControlKeys;
  /** Whether a text field moves its caret with the horizontal arrow pressed. */
  keepsCaret: boolean;
  /**
   * The index of the focused stop among the row's stops, `-1` when it isn't one, and the
   * number of stops. Read only for a key that moves between stops, as it reads the row.
   */
  getStops: () => { index: number; count: number };
}

const NAVIGATION_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'Escape',
]);

/** Whether a key pressed in a cell can do anything else than reach its control. */
export function isCellKey(key: string): boolean {
  return key === ' ' || key === 'Enter' || NAVIGATION_KEYS.has(key);
}

const CONTROL: CellKeyIntent = { type: 'control' };
const ROW: CellKeyIntent = { type: 'row' };
const NONE: CellKeyIntent = { type: 'none' };

/**
 * Decides what a key pressed in a cell of a tree grid row does. A control keeps
 * every key it declares as its own; the remaining navigation keys move through the
 * row's stops and the column. Modified keys stay with the control and the browser,
 * except Ctrl+Home and Ctrl+End.
 */
export function getCellKeyIntent(event: CellKeyEvent, cell: CellKeyFacts): CellKeyIntent {
  const { key } = event;
  const { keys } = cell;
  const modified = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
  if (key === ' ' || key === 'Enter') {
    if (modified || event.defaultPrevented) {
      return CONTROL;
    }
    // A cell has no action of its own, so it acts on its row. The browser clicks a link
    // on Enter only.
    if (cell.focus === 'cell') {
      return ROW;
    }
    if (cell.focus !== 'link' || key !== ' ') {
      return CONTROL;
    }
    // Holding Space follows the link once, as the row ignores repeated keys.
    return event.repeat ? NONE : { type: 'click' };
  }
  if (!NAVIGATION_KEYS.has(key)) {
    return CONTROL;
  }
  const columnEdgeKey =
    (key === 'Home' || key === 'End') &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey;
  if (
    (event.defaultPrevented && !cell.disabledFocusable) ||
    (modified && !columnEdgeKey) ||
    isImeKeyDown(event.nativeEvent)
  ) {
    return CONTROL;
  }

  const forwardKey = cell.isRtl ? 'ArrowLeft' : 'ArrowRight';
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowRight': {
      if (keys.horizontal === 'control' || cell.keepsCaret) {
        return CONTROL;
      }
      const { index, count } = cell.getStops();
      // Bounded: backward from the first stop returns to the row, forward from
      // the last one stays put.
      if (key === forwardKey) {
        return index < count - 1 ? { type: 'stop', index: index + 1 } : NONE;
      }
      return index > 0
        ? { type: 'stop', index: index - 1 }
        : { type: 'focus-row', stopPropagation: false };
    }
    case 'ArrowDown':
    case 'ArrowUp':
      if (keys.vertical === 'control') {
        return CONTROL;
      }
      return {
        type: 'column',
        row: key === 'ArrowDown' ? getNextNavigableItem : getPreviousNavigableItem,
      };
    case 'Home':
    case 'End': {
      if (keys.homeEnd === 'control') {
        return CONTROL;
      }
      if (columnEdgeKey) {
        return {
          type: 'column',
          row: key === 'Home' ? getFirstNavigableItem : getLastNavigableItem,
        };
      }
      const { count } = cell.getStops();
      if (count === 0) {
        return { type: 'focus-row', stopPropagation: false };
      }
      return { type: 'stop', index: key === 'Home' ? 0 : count - 1 };
    }
    default:
      // Escape. Escape on the row itself is left to the containing UI.
      return keys.escape === 'control' ? CONTROL : { type: 'focus-row', stopPropagation: true };
  }
}
