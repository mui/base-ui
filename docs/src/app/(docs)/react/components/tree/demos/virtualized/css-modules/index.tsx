'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range } from '@tanstack/react-virtual';
import styles from './index.module.css';

// The rows take this height too, so the virtualizer places them where they render.
const ITEM_HEIGHT = 32;

export default function ExampleTreeVirtualized() {
  const virtualizerRef = React.useRef<Virtualizer | null>(null);

  return (
    <div className={styles.Field}>
      <Tree.Root
        items={items}
        defaultExpandedValue={folderValues}
        onItemHighlighted={(_, eventDetails) => {
          // Scroll the highlighted item into view.
          if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
            virtualizerRef.current?.scrollToIndex(eventDetails.index);
          }
        }}
      >
        <Tree.Label className={styles.Label}>File system</Tree.Label>
        <VirtualizedList virtualizerRef={virtualizerRef} />
      </Tree.Root>
    </div>
  );
}

function VirtualizedList(props: { virtualizerRef: React.RefObject<Virtualizer | null> }) {
  // The items whose ancestors are expanded, in order.
  const visibleItems = Tree.useVisibleItems<Tree.DefaultItem>();
  const listRef = React.useRef<HTMLDivElement>(null);
  const [focusedValue, setFocusedValue] = React.useState<Tree.ItemValue | null>(null);

  // Keep the focused item rendered, so it keeps focus when the list scrolls away from it.
  // It's found by value, since expanding or collapsing the items above it moves it.
  const focusedIndex = React.useMemo(
    () => visibleItems.findIndex((item) => item.value === focusedValue),
    [visibleItems, focusedValue],
  );
  const rangeExtractor = React.useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (focusedIndex === -1 || indexes.includes(focusedIndex)) {
        return indexes;
      }
      return [...indexes, focusedIndex].sort((a, b) => a - b);
    },
    [focusedIndex],
  );

  const virtualizer = useVirtualizer({
    count: visibleItems.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => ITEM_HEIGHT,
    overscan: 5,
    rangeExtractor,
  });

  React.useImperativeHandle(props.virtualizerRef, () => virtualizer);

  return (
    // The background is on this wrapper, not on the scrolling list,
    // so the browser doesn't scroll past rows that haven't rendered yet.
    <div className={styles.Panel}>
      <Tree.List
        ref={listRef}
        onBlur={(event) => {
          // Focus left the list. When the window loses focus instead, the item keeps it.
          if (
            !event.currentTarget.contains(event.relatedTarget) &&
            !event.currentTarget.contains(document.activeElement)
          ) {
            setFocusedValue(null);
          }
        }}
        className={styles.List}
      >
        <div
          role="presentation"
          className={styles.Content}
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => {
            const item = visibleItems[virtualItem.index];
            return (
              <Tree.Item
                key={item.value}
                value={item.value}
                onFocus={() => setFocusedValue(item.value)}
                className={styles.Item}
                style={{ height: ITEM_HEIGHT, transform: `translateY(${virtualItem.start}px)` }}
              >
                <Tree.Summary className={styles.Summary}>
                  <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                    <ChevronIcon />
                  </Tree.ItemExpansionTrigger>
                  <Tree.ItemGroupIndicator className={styles.GroupIndicator}>
                    <FolderIcon />
                  </Tree.ItemGroupIndicator>
                  <span className={styles.ItemLabel}>{item.label}</span>
                </Tree.Summary>
              </Tree.Item>
            );
          })}
        </div>
      </Tree.List>
    </div>
  );
}

type Virtualizer = ReturnType<typeof useVirtualizer<HTMLDivElement, Element>>;

const items: Tree.DefaultItem[] = Array.from({ length: 100 }, (_, folderIndex) => {
  const folder = String(folderIndex + 1).padStart(3, '0');
  return {
    value: `folder-${folder}`,
    label: `Folder ${folder}`,
    children: Array.from({ length: 50 }, (__, fileIndex) => {
      const file = String(fileIndex + 1).padStart(2, '0');
      return { value: `file-${folder}-${file}`, label: `File ${file}.txt` };
    }),
  };
});

// Every folder starts expanded, so 5,100 items are in view.
const folderValues = items.map((item) => item.value);

function ChevronIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4.5 2 8.5 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M1.5 4.5A1.5 1.5 0 0 1 3 3h3.4l1.8 1.7H13a1.5 1.5 0 0 1 1.5 1.5v5.3A1.5 1.5 0 0 1 13 13H3a1.5 1.5 0 0 1-1.5-1.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    </svg>
  );
}
