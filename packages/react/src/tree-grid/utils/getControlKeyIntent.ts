import type { TreeGridCellControlKeys } from '../cell-control/TreeGridCellControl';

/** What a key pressed on a control of a row does. */
export type ControlKeyIntent =
  /** The control or the browser keeps the key. */
  | { type: 'control' }
  /** The row handles the key as if it was pressed on the row. */
  | { type: 'row' }
  /** Focus moves to another control of the row. */
  | { type: 'focus-control'; index: number }
  /** Focus returns to the row. Escape also stops there, so an enclosing dialog stays open. */
  | { type: 'focus-row'; stopPropagation: boolean }
  /** The key is consumed and focus stays, such as forward from the last control. */
  | { type: 'none' };

/** The parts of the keyboard event the decision reads, as a React keyboard event has them. */
export interface ControlKeyEvent {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  defaultPrevented: boolean;
  /** `229` while an IME handles the key. */
  keyCode: number;
  nativeEvent: { isComposing: boolean };
}

/** What the grid knows about the focused control and its row. */
export interface ControlKeyFacts {
  isRtl: boolean;
  /**
   * Whether the control is disabled but stays focusable. It prevents every key to
   * block its activation, while the navigation keys still apply.
   */
  disabledFocusable: boolean;
  /** The keys the control keeps: none for a control that can't act on keys. */
  keys: TreeGridCellControlKeys;
  /** Whether a text field moves its caret with the horizontal arrow pressed. */
  keepsCaret: boolean;
  /** The index of the focused control among the row's focusable controls, `-1` when it isn't one. */
  index: number;
  /** The number of focusable controls of the row. */
  count: number;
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

/** Whether a key pressed on a control can do anything else than reach the control. */
export function isNavigationKey(key: string): boolean {
  return NAVIGATION_KEYS.has(key);
}

const CONTROL: ControlKeyIntent = { type: 'control' };
const ROW: ControlKeyIntent = { type: 'row' };
const NONE: ControlKeyIntent = { type: 'none' };

/**
 * Decides what a key pressed on a control of a tree grid row does. The control
 * keeps every key it declares as its own; the remaining navigation keys move
 * through the row and the tree. Modified keys stay with the control and the browser.
 */
export function getControlKeyIntent(
  event: ControlKeyEvent,
  control: ControlKeyFacts,
): ControlKeyIntent {
  const { key } = event;
  const { keys, index, count } = control;
  if (
    !isNavigationKey(key) ||
    (event.defaultPrevented && !control.disabledFocusable) ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing ||
    // Safari fires `compositionend` before the keydown that ends a composition, so
    // only the key code tells it apart.
    event.keyCode === 229
  ) {
    return CONTROL;
  }

  const forwardKey = control.isRtl ? 'ArrowLeft' : 'ArrowRight';
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowRight':
      if (keys.horizontal === 'control' || control.keepsCaret) {
        return CONTROL;
      }
      // Bounded: backward from the first control returns to the row, forward from
      // the last one stays put.
      if (key === forwardKey) {
        return index < count - 1 ? { type: 'focus-control', index: index + 1 } : NONE;
      }
      return index > 0
        ? { type: 'focus-control', index: index - 1 }
        : { type: 'focus-row', stopPropagation: false };
    case 'ArrowDown':
    case 'ArrowUp':
      return keys.vertical === 'control' ? CONTROL : ROW;
    case 'Home':
    case 'End':
      if (keys.homeEnd === 'control') {
        return CONTROL;
      }
      if (count === 0) {
        return { type: 'focus-row', stopPropagation: false };
      }
      return { type: 'focus-control', index: key === 'Home' ? 0 : count - 1 };
    default:
      // Escape. Escape on the row itself is left to the containing UI.
      return keys.escape === 'control' ? CONTROL : { type: 'focus-row', stopPropagation: true };
  }
}
