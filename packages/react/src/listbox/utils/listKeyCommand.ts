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
  /** How many items the list has, including those that aren't rendered. */
  count: number;
  multiple: boolean | 'opt-in';
  /** Whether the platform is macOS, which reserves Ctrl+Arrow and Cmd+Arrow. */
  mac: boolean;
  /** Whether the item at a position is rendered but hidden. Focus skips such items. */
  isHidden?: ((index: number) => boolean) | undefined;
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
  const optIn = multiple === 'opt-in';
  const step = getArrowStep(key.key, context);

  if (!shiftKey && !ctrlKey && !metaKey && !altKey) {
    if (count === 0) {
      return null;
    }

    const fromIndex = currentIndex ?? 0;
    let index: number;
    if (step !== 0) {
      index = findItem(fromIndex + step, step, context);
    } else if (key.key === 'Home') {
      index = findItem(0, 1, context);
    } else if (key.key === 'End') {
      index = findItem(count - 1, -1, context);
    } else {
      return null;
    }

    if (index === -1 || index === fromIndex) {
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

  // Opt-in mode: Ctrl+Arrow moves focus without changing the selection. macOS reserves
  // Ctrl+Arrow and uses Cmd+Arrow to jump to the ends, so Option+Arrow does it there.
  const moveWithoutSelecting = mac ? altKey && !ctrlOrMeta : ctrlOrMeta && !altKey;
  if (optIn && moveWithoutSelecting && !shiftKey && step !== 0 && currentIndex != null) {
    const index = findItem(currentIndex + step, step, context);
    return index !== -1 ? { type: 'move', index, focusOnly: true } : { type: 'none' };
  }

  if (shiftArrow) {
    const index = currentIndex != null ? findItem(currentIndex + step, step, context) : -1;
    return index !== -1 ? { type: 'extend', index } : { type: 'none' };
  }

  if (ctrlOrMeta && shiftKey && !altKey && (key.key === 'Home' || key.key === 'End')) {
    const focusIndex =
      key.key === 'Home' ? findItem(0, 1, context) : findItem(count - 1, -1, context);
    if (currentIndex == null || focusIndex === -1) {
      return { type: 'none' };
    }
    return key.key === 'Home'
      ? { type: 'selectRange', from: 0, to: currentIndex, focusIndex }
      : { type: 'selectRange', from: currentIndex, to: count - 1, focusIndex };
  }

  // The APG makes deselecting a fully selected list optional. On a layout without Latin letters,
  // the key in the position of A selects everything.
  const selectAllKey =
    key.key === 'a' || key.key === 'A' || (key.code === 'KeyA' && !/^[a-z]$/i.test(key.key));
  if (ctrlOrMeta && !altKey && selectAllKey) {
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

/**
 * The position of the first item that focus can move to, looking from `start` in the direction of
 * `step`, or `-1` when there's none.
 */
function findItem(start: number, step: -1 | 1, context: ListKeyContext): number {
  const { count, isHidden } = context;
  for (let index = start; index >= 0 && index < count; index += step) {
    if (!isHidden?.(index)) {
      return index;
    }
  }
  return -1;
}
