'use client';
import * as React from 'react';
import { TreeGrid } from '@base-ui/react/tree-grid';
import { useVirtualizer } from '@tanstack/react-virtual';
import styles from './index.module.css';

// The rows take this height too, so the virtualizer places them where they render.
const ROW_HEIGHT = 32;

export default function ExampleTreeGridVirtualized() {
  const [items, setItems] = React.useState(initialItems);
  const actionsRef = React.useRef<TreeGrid.Root.Actions>(null);
  const virtualizerRef = React.useRef<Virtualizer | null>(null);

  return (
    <div className={styles.Field}>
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
        <TreeGrid.Label className={styles.Label}>File system</TreeGrid.Label>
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
      className={styles.Table}
      // The number of rows in view, as only some are rendered.
      aria-rowcount={visibleItems.length}
    >
      <div
        role="presentation"
        className={styles.Content}
        style={{ height: virtualizer.getTotalSize() }}
      >
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = visibleItems[virtualItem.index];
          return (
            <TreeGrid.Row
              key={item.id}
              itemId={item.id}
              className={styles.Row}
              style={{ height: ROW_HEIGHT, transform: `translateY(${virtualItem.start}px)` }}
              aria-rowindex={virtualItem.index + 1}
              aria-description={item.children ? undefined : 'Press Tab to reach the remove button'}
            >
              <TreeGrid.Cell className={styles.Cell}>
                <TreeGrid.RowExpansionTrigger className={styles.ExpansionTrigger}>
                  <ChevronIcon />
                </TreeGrid.RowExpansionTrigger>
                <span className={styles.RowLabel}>{item.label}</span>
                {item.children ? null : (
                  <TreeGrid.CellButton
                    aria-label={`Remove ${item.label}`}
                    className={styles.RemoveButton}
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
