import { LIST_PAGE_SIZE, PAGE_DOWN, PAGE_UP } from '../../utils/popups/constants';

export interface ListKey {
  key: string;
  /** The physical key, which stays the same on keyboard layouts that don't produce Latin letters. */
  code?: string | undefined;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export interface ListKeyContext {
  orientation: 'vertical' | 'horizontal';
  rtl: boolean;
  /** The index of the item that holds the tab stop. */
  currentIndex: number | null;
  /** Whether the list has focus itself, such as while the item that holds the tab stop isn't rendered. */
  listFocused: boolean;
  /** Whether the user scrolled the item at `currentIndex` out of view in a list that can go back to it. */
  scrolledAway?: boolean | undefined;
  /** How many items the list has, including those that aren't rendered. */
  count: number;
  multiple: boolean | 'opt-in';
  activateOnFocus: boolean;
  /** Whether the platform is macOS, which reserves Ctrl+Arrow and Cmd+Arrow. */
  mac: boolean;
}

export type ListKeyCommand =
  /**
   * Moves focus to an item. With `focusOnly`, the user asked to move focus without it counting as
   * navigation that the selection can follow.
   */
  | { type: 'move'; index: number; focusOnly: boolean }
  /** Moves focus to an item and selects the range from the range anchor to it. */
  | { type: 'extend'; index: number }
  /** Selects a range and moves focus to `focusIndex`, which also becomes the range anchor. */
  | { type: 'selectRange'; from: number; to: number; focusIndex: number }
  | { type: 'selectAll' }
  /** The list owns the key, but there's nothing to do, such as an arrow key at the end. */
  | { type: 'none' };

/**
 * Whether a key press is Option+Space on macOS, which toggles the focused item with multiple
 * selection. macOS reserves Ctrl+Space and Cmd+Space, and Option+Space types a non-breaking space,
 * so the physical key is matched.
 */
export function isMacToggleKey(key: ListKey, context: Pick<ListKeyContext, 'multiple' | 'mac'>) {
  return (
    context.mac &&
    context.multiple !== false &&
    key.altKey &&
    !key.ctrlKey &&
    !key.metaKey &&
    key.code === 'Space'
  );
}

/**
 * Resolves a key press to the modifiers it presses the focused item with, or `null` when the key
 * doesn't press it. Used when the item can't handle the key itself, because it isn't rendered.
 */
export function resolveItemKeyPress(
  key: ListKey,
  context: Pick<ListKeyContext, 'multiple' | 'mac'>,
): { shiftKey: boolean; ctrlKey: boolean } | null {
  if (isMacToggleKey(key, context)) {
    return { shiftKey: key.shiftKey, ctrlKey: true };
  }
  // An item's button presses on these keys whatever modifiers are held, so the list does too.
  if (key.key === ' ' || key.key === 'Enter') {
    return { shiftKey: key.shiftKey, ctrlKey: key.ctrlKey || key.metaKey };
  }
  return null;
}

/**
 * Resolves a key press on the list to what it does, following the APG listbox pattern.
 * Returns `null` for keys that the list doesn't handle.
 */
export function resolveListKeyCommand(
  key: ListKey,
  context: ListKeyContext,
): ListKeyCommand | null {
  const { currentIndex, count, multiple, mac } = context;
  const { shiftKey, ctrlKey, metaKey, altKey } = key;
  const step = getArrowStep(key.key, context);

  if (!shiftKey && !ctrlKey && !metaKey && !altKey) {
    if (count === 0) {
      return null;
    }

    const fromIndex = currentIndex ?? 0;
    const offset = step || getPageOffset(key.key, context);
    let index: number;
    if (offset !== 0) {
      index = Math.min(Math.max(fromIndex + offset, 0), count - 1);
    } else if (key.key === 'Home') {
      index = 0;
    } else if (key.key === 'End') {
      index = count - 1;
    } else {
      return null;
    }

    // When the list has focus, the item at `fromIndex` doesn't, so focus still moves to it. When
    // it's scrolled out of view, the list goes back to it.
    if (index === fromIndex && !context.listFocused && !context.scrolledAway) {
      return { type: 'none' };
    }
    return { type: 'move', index, focusOnly: false };
  }

  const ctrlOrMeta = ctrlKey || metaKey;
  const shiftArrow = shiftKey && !ctrlOrMeta && !altKey && step !== 0;

  if (!multiple) {
    // The list owns the arrow keys even when they do nothing, so the page doesn't scroll.
    return shiftArrow ? { type: 'none' } : null;
  }

  // Ctrl+Arrow moves focus without changing the selection. macOS reserves
  // Ctrl+Arrow and uses Cmd+Arrow to jump to the ends, so Option+Arrow does it there.
  const moveWithoutSelecting = mac ? altKey && !ctrlOrMeta : ctrlOrMeta && !altKey;
  if (
    (multiple === 'opt-in' || context.activateOnFocus) &&
    moveWithoutSelecting &&
    !shiftKey &&
    step !== 0 &&
    currentIndex != null
  ) {
    const index = currentIndex + step;
    return isInList(index, count) ? { type: 'move', index, focusOnly: true } : { type: 'none' };
  }

  if (shiftArrow) {
    const index = (currentIndex ?? -1) + step;
    return currentIndex != null && isInList(index, count)
      ? { type: 'extend', index }
      : { type: 'none' };
  }

  if (ctrlOrMeta && shiftKey && !altKey && (key.key === 'Home' || key.key === 'End')) {
    if (currentIndex == null || count === 0) {
      return { type: 'none' };
    }
    return key.key === 'Home'
      ? { type: 'selectRange', from: 0, to: currentIndex, focusIndex: 0 }
      : { type: 'selectRange', from: currentIndex, to: count - 1, focusIndex: count - 1 };
  }

  // The APG makes deselecting a fully selected list optional. On a layout without Latin letters,
  // the key in the position of A selects everything.
  const selectAllKey =
    key.key === 'a' || key.key === 'A' || (key.code === 'KeyA' && !/^[a-z]$/i.test(key.key));
  if (ctrlOrMeta && !shiftKey && !altKey && selectAllKey) {
    return { type: 'selectAll' };
  }

  return null;
}

/** `1` for the arrow key that moves forward, `-1` for the one that moves backward, else `0`. */
function getArrowStep(key: string, context: ListKeyContext): -1 | 0 | 1 {
  let forwardKey = 'ArrowDown';
  let backwardKey = 'ArrowUp';
  if (context.orientation === 'horizontal') {
    forwardKey = context.rtl ? 'ArrowLeft' : 'ArrowRight';
    backwardKey = context.rtl ? 'ArrowRight' : 'ArrowLeft';
  }
  if (key === forwardKey) {
    return 1;
  }
  return key === backwardKey ? -1 : 0;
}

/** How far a page key moves. A horizontal list leaves the page keys to the browser. */
function getPageOffset(key: string, context: ListKeyContext) {
  if (context.orientation === 'horizontal') {
    return 0;
  }
  if (key === PAGE_DOWN) {
    return LIST_PAGE_SIZE;
  }
  return key === PAGE_UP ? -LIST_PAGE_SIZE : 0;
}

function isInList(index: number, count: number) {
  return index >= 0 && index < count;
}
