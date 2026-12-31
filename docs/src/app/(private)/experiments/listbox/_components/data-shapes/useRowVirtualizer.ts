'use client';
import * as React from 'react';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range } from '@tanstack/react-virtual';

const ROW_SIZE = 32;

/**
 * Virtualizes the rows of a list. The row passed to `keepRowRendered` stays rendered, so the
 * focused item keeps focus when the list scrolls away from it.
 */
export function useRowVirtualizer(count: number) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const [keptRow, keepRowRendered] = React.useState(-1);

  const rangeExtractor = React.useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (keptRow === -1 || indexes.includes(keptRow)) {
        return indexes;
      }
      return [...indexes, keptRow].sort((a, b) => a - b);
    },
    [keptRow],
  );

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => listRef.current,
    estimateSize: () => ROW_SIZE,
    overscan: 5,
    rangeExtractor,
  });

  return { listRef, virtualizer, keepRowRendered };
}
