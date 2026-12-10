'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import type { Range } from '@tanstack/react-virtual';

// The rows take this height too, so the virtualizer places them where they render.
const ITEM_HEIGHT = 32;

const ITEM_CLASS =
  'absolute top-0 left-0 box-border flex w-full items-center gap-2 pe-2 select-none ' +
  'text-sm/[1.5] text-neutral-950 ' +
  'ps-[calc(0.5rem+1.5rem*(var(--tree-item-level)-1)+var(--leaf-offset))] ' +
  '[--leaf-offset:0rem] not-data-expandable:[--leaf-offset:3.25rem] ' +
  'hover:bg-neutral-100 ' +
  'data-selected:bg-neutral-200 focus-visible:outline-2 focus-visible:-outline-offset-1 ' +
  'focus-visible:outline-neutral-950 dark:text-white dark:hover:bg-neutral-800 ' +
  'dark:data-selected:bg-neutral-700 dark:focus-visible:outline-white ' +
  'border-s-2 border-transparent data-selected:border-neutral-950 dark:data-selected:border-white ' +
  'forced-colors:border-[color:Canvas] forced-colors:data-selected:border-[color:Highlight]';

const CONTROL_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-0 bg-transparent p-0 ' +
  'text-neutral-500 focus-visible:outline-2 focus-visible:outline-neutral-950 ' +
  'dark:text-neutral-400 dark:focus-visible:outline-white [&_svg]:size-3';

export default function ExampleTreeVirtualized() {
  const virtualizerRef = React.useRef<Virtualizer | null>(null);

  return (
    <div className="flex flex-col items-start gap-1">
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
        <Tree.Label className="cursor-default text-sm font-bold text-neutral-950 dark:text-white">
          File system
        </Tree.Label>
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
    <div className="box-border w-68 border border-neutral-200 bg-white text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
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
        // The list has focus while the highlighted item isn't rendered.
        className="h-80 overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 dark:focus-visible:outline-white"
      >
        <div
          role="presentation"
          className="relative w-full"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => {
            const item = visibleItems[virtualItem.index];
            return (
              <Tree.Item
                key={item.value}
                value={item.value}
                onFocus={() => setFocusedValue(item.value)}
                className={ITEM_CLASS}
                style={{ height: ITEM_HEIGHT, transform: `translateY(${virtualItem.start}px)` }}
              >
                <Tree.Summary className="flex min-w-0 flex-1 items-center gap-2">
                  <Tree.ItemExpansionTrigger
                    className={`${CONTROL_CLASS} data-expanded:[&_svg]:rotate-90`}
                  >
                    <ChevronIcon />
                  </Tree.ItemExpansionTrigger>
                  <Tree.ItemGroupIndicator className="inline-flex shrink-0 text-neutral-500 dark:text-neutral-400 [&_svg]:size-4">
                    <FolderIcon />
                  </Tree.ItemGroupIndicator>
                  <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                    {item.label}
                  </span>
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
