'use client';
import * as React from 'react';
import { TreeGrid } from '@base-ui/react/tree-grid';
import { useVirtualizer } from '@tanstack/react-virtual';

// The rows take this height too, so the virtualizer places them where they render.
const ROW_HEIGHT = 32;

const ROW_CLASS =
  'absolute top-0 left-0 box-border flex w-full items-center gap-2 px-2 select-none ' +
  'text-sm/[1.5] text-neutral-950 ' +
  '[--leaf-offset:0rem] not-data-expandable:[--leaf-offset:1.75rem] ' +
  'hover:bg-neutral-100 ' +
  'data-selected:bg-neutral-200 focus-visible:outline-2 focus-visible:-outline-offset-1 ' +
  'focus-visible:outline-neutral-950 dark:text-white dark:hover:bg-neutral-800 ' +
  'dark:data-selected:bg-neutral-700 dark:focus-visible:outline-white ' +
  'border-s-2 border-transparent data-selected:border-neutral-950 dark:data-selected:border-white ' +
  'forced-colors:border-[color:Canvas] forced-colors:data-selected:border-[color:Highlight]';

const CELL_CLASS =
  'ms-[calc(1.5rem*(var(--tree-item-level)-1))] flex min-w-0 flex-1 items-center gap-2 ' +
  'ps-[var(--leaf-offset)]';

const ICON_BUTTON_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-0 bg-transparent p-0 ' +
  'text-neutral-500 hover:text-neutral-950 focus-visible:outline-2 ' +
  'focus-visible:outline-neutral-950 dark:text-neutral-400 dark:hover:text-white ' +
  'dark:focus-visible:outline-white';

export default function ExampleTreeGridVirtualized() {
  const [items, setItems] = React.useState(initialItems);
  const actionsRef = React.useRef<TreeGrid.Root.Actions>(null);
  const virtualizerRef = React.useRef<Virtualizer | null>(null);

  return (
    <div className="flex flex-col items-start gap-1">
      <TreeGrid.Root
        items={items}
        onItemsChange={setItems}
        actionsRef={actionsRef}
        defaultExpandedItems={folderIds}
        onItemHighlighted={(_, eventDetails) => {
          // Scroll the highlighted row into view.
          if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
            virtualizerRef.current?.scrollToIndex(eventDetails.index);
          }
        }}
      >
        <TreeGrid.Label className="cursor-default text-sm font-bold text-neutral-950 dark:text-white">
          File system
        </TreeGrid.Label>
        <VirtualizedTable actionsRef={actionsRef} virtualizerRef={virtualizerRef} />
      </TreeGrid.Root>
    </div>
  );
}

function VirtualizedTable(props: {
  actionsRef: React.RefObject<TreeGrid.Root.Actions | null>;
  virtualizerRef: React.RefObject<Virtualizer | null>;
}) {
  const { actionsRef, virtualizerRef } = props;
  // The items whose ancestors are expanded, in order.
  const visibleItems = TreeGrid.useVisibleItems<TreeGrid.DefaultItem>();
  const tableRef = React.useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: visibleItems.length,
    getScrollElement: () => tableRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 5,
  });

  React.useImperativeHandle(virtualizerRef, () => virtualizer);

  return (
    <TreeGrid.Table
      ref={tableRef}
      // The number of rows in view, as only some are rendered.
      aria-rowcount={visibleItems.length}
      // The table has focus while the highlighted row isn't rendered.
      className="box-border h-80 w-96 max-w-full overflow-y-auto border border-neutral-200 bg-white text-neutral-950 focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:focus-visible:outline-white"
    >
      <div
        role="presentation"
        className="relative w-full"
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = visibleItems[virtualItem.index];
          return (
            <TreeGrid.Row
              key={item.id}
              itemId={item.id}
              className={ROW_CLASS}
              style={{ height: ROW_HEIGHT, transform: `translateY(${virtualItem.start}px)` }}
              aria-rowindex={virtualItem.index + 1}
              aria-description={item.children ? undefined : 'Press Tab to reach the remove button'}
            >
              <TreeGrid.Cell className={CELL_CLASS}>
                <TreeGrid.RowExpansionTrigger
                  className={`${ICON_BUTTON_CLASS} data-expanded:[&_svg]:rotate-90 [&_svg]:size-3`}
                >
                  <ChevronIcon />
                </TreeGrid.RowExpansionTrigger>
                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                  {item.label}
                </span>
                {item.children ? null : (
                  <TreeGrid.CellButton
                    aria-label={`Remove ${item.label}`}
                    className={`${ICON_BUTTON_CLASS} [&_svg]:size-3.5`}
                    onClick={() =>
                      actionsRef.current?.applyTransaction((transaction) =>
                        transaction.remove(item.id),
                      )
                    }
                  >
                    <RemoveIcon />
                  </TreeGrid.CellButton>
                )}
              </TreeGrid.Cell>
            </TreeGrid.Row>
          );
        })}
      </div>
    </TreeGrid.Table>
  );
}

type Virtualizer = ReturnType<typeof useVirtualizer<HTMLDivElement, Element>>;

const initialItems: TreeGrid.DefaultItem[] = Array.from({ length: 100 }, (_, folderIndex) => {
  const folder = String(folderIndex + 1).padStart(3, '0');
  return {
    id: `folder-${folder}`,
    label: `Folder ${folder}`,
    children: Array.from({ length: 50 }, (__, fileIndex) => {
      const file = String(fileIndex + 1).padStart(2, '0');
      return { id: `file-${folder}-${file}`, label: `File ${file}.txt` };
    }),
  };
});

// Every folder starts expanded, so 5,100 rows are in view.
const folderIds = initialItems.map((item) => item.id);

function ChevronIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4.5 2 8.5 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
