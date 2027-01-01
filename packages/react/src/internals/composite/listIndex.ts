import {
  getComputedStyle,
  getParentNode,
  isElement,
  isLastTraversableNode,
} from '@floating-ui/utils/dom';

import { closest } from '@base-ui/utils/shadowDom';
import { isElementDisabled } from '@base-ui/utils/isElementDisabled';
import type { Dimensions } from '@floating-ui/utils';
import { stopEvent } from '../../utils/popups/event';
import { ARROW_DOWN, ARROW_LEFT, ARROW_RIGHT, ARROW_UP } from '../../utils/popups/constants';

export type DisabledIndices = ReadonlyArray<number> | ((index: number) => boolean);

export function isIndexOutOfListBounds(list: ReadonlyArray<HTMLElement | null>, index: number) {
  return index < 0 || index >= list.length;
}

export function getMinListIndex(
  listRef: React.RefObject<ReadonlyArray<HTMLElement | null>>,
  disabledIndices?: DisabledIndices | undefined,
) {
  return findNonDisabledListIndex(listRef.current, { disabledIndices });
}

export function getMaxListIndex(
  listRef: React.RefObject<Array<HTMLElement | null>>,
  disabledIndices?: DisabledIndices | undefined,
) {
  return findNonDisabledListIndex(listRef.current, {
    decrement: true,
    startingIndex: listRef.current.length,
    disabledIndices,
  });
}

export interface ListStepOptions {
  /** Whether the step moves toward the start of the list. */
  decrement: boolean;
  loopFocus: boolean;
  /** Whether stepping past either end leaves the list instead of wrapping. */
  allowEscape: boolean;
  disabledIndices?: DisabledIndices | undefined;
  /** The first navigable index. */
  minIndex: number;
  /** The last navigable index. */
  maxIndex: number;
}

/**
 * The index one arrow step moves the highlight to from `currentIndex`, or `-1` when the step
 * leaves the list. `wrapped` reports a jump from one end of the list to the other.
 */
export function getNextListIndex(
  list: ReadonlyArray<HTMLElement | null>,
  currentIndex: number,
  options: ListStepOptions,
): { index: number; wrapped: boolean } {
  const { decrement, loopFocus, allowEscape, disabledIndices, minIndex, maxIndex } = options;
  const step = () =>
    findNonDisabledListIndex(list, { startingIndex: currentIndex, decrement, disabledIndices });

  let index: number;
  let wrapped = false;

  if (!loopFocus) {
    index = decrement ? Math.max(minIndex, step()) : Math.min(maxIndex, step());
  } else if (decrement ? currentIndex <= minIndex : currentIndex >= maxIndex) {
    // Escaping is only possible from inside the list: from outside it, a step enters at the far
    // end.
    const outside = decrement ? -1 : list.length;
    if (allowEscape && currentIndex !== outside) {
      index = -1;
    } else {
      index = decrement ? maxIndex : minIndex;
      wrapped = true;
    }
  } else {
    index = step();
  }

  return { index: isIndexOutOfListBounds(list, index) ? -1 : index, wrapped };
}

export function findNonDisabledListIndex(
  list: ReadonlyArray<HTMLElement | null>,
  {
    startingIndex = -1,
    decrement,
    disabledIndices,
    amount = 1,
  }: {
    startingIndex?: number | undefined;
    decrement?: boolean | undefined;
    disabledIndices?: DisabledIndices | undefined;
    amount?: number | undefined;
  } = {},
): number {
  let index = startingIndex;
  do {
    index += decrement ? -amount : amount;
  } while (
    index >= 0 &&
    index <= list.length - 1 &&
    isListIndexDisabled(list, index, disabledIndices)
  );

  return index;
}

export interface GridNavigationOptions {
  event: React.KeyboardEvent;
  loopFocus: boolean;
  onLoop?:
    ((event: React.KeyboardEvent, prevIndex: number, nextIndex: number) => number) | undefined;
  cols: number;
  disabledIndices: DisabledIndices | undefined;
  minIndex: number;
  maxIndex: number;
  prevIndex: number;
  stopEvent?: boolean | undefined;
}

/**
 * The index ArrowUp or ArrowDown moves to in a grid, or `prevIndex` for any other key. Separate
 * from the horizontal keys so grids that only move across rows don't bundle those.
 */
export function getGridRowNavigatedIndex(
  list: Array<HTMLElement | null>,
  {
    event,
    loopFocus,
    onLoop,
    cols,
    disabledIndices,
    minIndex,
    maxIndex,
    prevIndex,
    stopEvent: stop,
  }: GridNavigationOptions,
) {
  const isUp = event.key === ARROW_UP;

  if (!isUp && event.key !== ARROW_DOWN) {
    return prevIndex;
  }

  if (stop) {
    stopEvent(event);
  }

  const loop = (index: number) => (onLoop ? onLoop(event, prevIndex, index) : index);

  let nextIndex = prevIndex;
  const rows: number[][] = [];
  let currentRowEl: Element | null = null;
  let hasRoleRow = false;
  let visibleItemCount = 0;
  let maxRowLength = 0;

  list.forEach((el, index) => {
    if (el == null) {
      return;
    }

    const rowEl = closest(el, '[role="row"]');
    if (rowEl !== currentRowEl || visibleItemCount === 0) {
      currentRowEl = rowEl;
      rows.push([]);
    }

    hasRoleRow ||= rowEl != null;
    visibleItemCount += 1;
    maxRowLength = Math.max(maxRowLength, rows[rows.length - 1].push(index));
  });

  const hasDomRows = hasRoleRow && rows.some((row) => row.length !== cols);
  const verticalCols = hasRoleRow ? maxRowLength : cols;

  let rowIndex: number | undefined;
  if (hasDomRows) {
    const hasVirtualizedGaps = visibleItemCount < list.length;
    rowIndex = getIndexInNextRow(
      rows.length,
      findRow(prevIndex),
      (row) => rows[row],
      loopFocus && !hasVirtualizedGaps,
      loop,
    );

    if (rowIndex === undefined && hasVirtualizedGaps) {
      // The next row may not be mounted, so infer the rows from the widest mounted one.
      // Only the rows it visits are built, as a virtualized grid can have many.
      rowIndex = getIndexInNextRow(
        Math.floor(maxIndex / verticalCols) + 1,
        Math.floor(prevIndex / verticalCols),
        (row) => {
          const start = row * verticalCols;
          const length = Math.min(verticalCols, maxIndex + 1 - start);
          return Array.from({ length }, (_, col) => start + col);
        },
        loopFocus,
      );
    }
  }

  if (rowIndex !== undefined) {
    nextIndex = rowIndex;
  } else if (prevIndex === -1) {
    nextIndex = isUp ? maxIndex : minIndex;
  } else {
    nextIndex = findNonDisabledListIndex(list, {
      startingIndex: prevIndex,
      amount: verticalCols,
      decrement: isUp,
      disabledIndices,
    });

    const col = prevIndex % verticalCols;

    if (loopFocus && isUp && (prevIndex - verticalCols < minIndex || nextIndex < 0)) {
      const maxCol = maxIndex % verticalCols;
      nextIndex = loop(maxIndex - maxCol + col - (maxCol < col ? verticalCols : 0));
    } else if (loopFocus && !isUp && prevIndex + verticalCols > maxIndex) {
      nextIndex = loop(
        findNonDisabledListIndex(list, {
          startingIndex: col - verticalCols,
          amount: verticalCols,
          disabledIndices,
        }),
      );
    }
  }

  return isIndexOutOfListBounds(list, nextIndex) ? prevIndex : nextIndex;

  function findRow(index: number) {
    return rows.findIndex((row) => row.includes(index));
  }

  /** The enabled item closest to the current column in the next row that has one. */
  function getIndexInNextRow(
    rowCount: number,
    currentRow: number,
    getRow: (row: number) => number[],
    wraps: boolean,
    onWrap?: (nextIndex: number) => number,
  ) {
    if (currentRow === -1) {
      return undefined;
    }

    let row = currentRow;
    const colInRow = getRow(row).indexOf(prevIndex);

    for (let i = 0; i < rowCount; i += 1) {
      row += isUp ? -1 : 1;

      if (row < 0 || row >= rowCount) {
        if (!wraps) {
          return undefined;
        }

        row = isUp ? rowCount - 1 : 0;
        if (onWrap) {
          const wrappedItems = getRow(row);
          const returnedRow = findRow(
            onWrap(wrappedItems[Math.min(colInRow, wrappedItems.length - 1)]),
          );
          row = returnedRow === -1 ? row : returnedRow;
        }
      }

      const items = getRow(row);
      for (let col = Math.min(colInRow, items.length - 1); col >= 0; col -= 1) {
        const candidate = items[col];
        if (!isListIndexDisabled(list, candidate, disabledIndices)) {
          return candidate;
        }
      }
    }

    return undefined;
  }
}

/** For each cell index, gets the item index that occupies that cell */
export function createGridCellMap(sizes: Dimensions[], cols: number, dense: boolean) {
  const cellMap: (number | undefined)[] = [];
  let startIndex = 0;
  sizes.forEach(({ width, height }, index) => {
    if (width > cols) {
      if (process.env.NODE_ENV !== 'production') {
        // TODO: fix mui/no-guarded-throw
        // eslint-disable-next-line mui/no-guarded-throw
        throw new Error(
          `[Floating UI]: Invalid grid - item width at index ${index} is greater than grid columns`,
        );
      }
    }
    let itemPlaced = false;
    if (dense) {
      startIndex = 0;
    }
    while (!itemPlaced) {
      const targetCells: number[] = [];
      for (let i = 0; i < width; i += 1) {
        for (let j = 0; j < height; j += 1) {
          targetCells.push(startIndex + i + j * cols);
        }
      }
      if (
        (startIndex % cols) + width <= cols &&
        targetCells.every((cell) => cellMap[cell] == null)
      ) {
        targetCells.forEach((cell) => {
          cellMap[cell] = index;
        });
        itemPlaced = true;
      } else {
        startIndex += 1;
      }
    }
  });

  // convert into a non-sparse array
  return [...cellMap];
}

/** Gets cell index of an item's corner or -1 when index is -1. */
export function getGridCellIndexOfCorner(
  index: number,
  sizes: Dimensions[],
  cellMap: (number | undefined)[],
  cols: number,
  corner: 'tl' | 'tr' | 'bl' | 'br',
) {
  if (index === -1) {
    return -1;
  }

  const firstCellIndex = cellMap.indexOf(index);
  const sizeItem = sizes[index];

  switch (corner) {
    case 'tl':
      return firstCellIndex;
    case 'tr':
      if (!sizeItem) {
        return firstCellIndex;
      }
      return firstCellIndex + sizeItem.width - 1;
    case 'bl':
      if (!sizeItem) {
        return firstCellIndex;
      }
      return firstCellIndex + (sizeItem.height - 1) * cols;
    case 'br':
      return cellMap.lastIndexOf(index);
    default:
      return -1;
  }
}

/** Gets all cell indices that correspond to the specified indices */
export function getGridCellIndices(
  indices: (number | undefined)[],
  cellMap: (number | undefined)[],
) {
  return cellMap.flatMap((index, cellIndex) => (indices.includes(index) ? [cellIndex] : []));
}

export function isListIndexDisabled(
  list: ReadonlyArray<HTMLElement | null>,
  index: number,
  disabledIndices?: DisabledIndices,
  isVisible: (element: HTMLElement) => boolean = isElementVisible,
) {
  const isExplicitlyDisabled =
    typeof disabledIndices === 'function'
      ? disabledIndices(index)
      : disabledIndices?.includes(index);

  if (isExplicitlyDisabled) {
    return true;
  }

  const element = list[index];
  if (!element) {
    return false;
  }

  // A natively disabled element can never receive focus, so it must always be
  // skipped, even when `disabledIndices` marks it as enabled. Only
  // `aria-disabled` items can be focusable-while-disabled.
  if (element.matches(':disabled') || (!disabledIndices && isElementDisabled(element))) {
    return true;
  }

  // Checked last because resolving visibility is the costly part.
  return !isVisible(element);
}

export function isHiddenByStyles(styles: CSSStyleDeclaration) {
  return styles.visibility === 'hidden' || styles.visibility === 'collapse';
}

export function isElementVisible(
  element: Element | null,
  styles: CSSStyleDeclaration | null = element ? getComputedStyle(element) : null,
) {
  if (!element || !element.isConnected || !styles || isHiddenByStyles(styles)) {
    return false;
  }

  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility();
  }

  return styles.display !== 'contents' && isDisplayed(element, styles);
}

// A wrapper with display: none hides its descendants without changing their own display.
export function isDisplayed(element: Element, styles: CSSStyleDeclaration, root?: Element | null) {
  let node: Node = element;
  while (isElement(node) && node !== root) {
    if ((node === element ? styles : getComputedStyle(node)).display === 'none') {
      return false;
    }
    if (isLastTraversableNode(node)) {
      break;
    }
    node = getParentNode(node);
  }
  return true;
}

export function getGridNavigatedIndex(
  list: Array<HTMLElement | null>,
  options: GridNavigationOptions & {
    orientation: 'horizontal' | 'vertical' | 'both';
    rtl: boolean;
  },
) {
  const { event, orientation, loopFocus, onLoop, rtl, cols, disabledIndices, maxIndex, prevIndex } =
    options;

  const isBackward = event.key === (rtl ? ARROW_RIGHT : ARROW_LEFT);

  if (orientation !== 'both' || (!isBackward && event.key !== (rtl ? ARROW_LEFT : ARROW_RIGHT))) {
    return getGridRowNavigatedIndex(list, options);
  }

  if (options.stopEvent) {
    stopEvent(event);
  }

  const loop = (index: number) => (onLoop ? onLoop(event, prevIndex, index) : index);

  const col = prevIndex % cols;
  const row = Math.floor(prevIndex / cols);
  const isAtRowEnd = col === (isBackward ? 0 : cols - 1);
  const findFrom = (startingIndex: number) =>
    findNonDisabledListIndex(list, { startingIndex, decrement: isBackward, disabledIndices });

  let nextIndex = prevIndex;

  if (!isAtRowEnd) {
    nextIndex = findFrom(prevIndex);
  }

  if (loopFocus && (isAtRowEnd || Math.floor(nextIndex / cols) !== row)) {
    nextIndex = loop(findFrom(prevIndex - col + (isBackward ? cols : -1)));
  }

  if (Math.floor(nextIndex / cols) !== row) {
    return prevIndex;
  }

  // The last row can be shorter than the others.
  if (isIndexOutOfListBounds(list, nextIndex) && loopFocus && Math.floor(maxIndex / cols) === row) {
    return loop(isBackward ? maxIndex : findFrom(prevIndex - col - 1));
  }

  return isIndexOutOfListBounds(list, nextIndex) ? prevIndex : nextIndex;
}
