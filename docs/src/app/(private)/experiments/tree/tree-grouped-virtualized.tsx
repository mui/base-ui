'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import { TreeGrid } from '@base-ui/react/tree-grid';
import { useVirtualizer } from '@tanstack/react-virtual';

import styles from './tree-grouped-virtualized.module.css';

// The rows and the group labels take this height too, so the virtualizer places them where
// they render.
const ROW_HEIGHT = 28;

/**
 * A grouped tree and a grouped tree grid, virtualized with `@tanstack/react-virtual`. The
 * virtual rows are the group labels and the items in view. The items are grouped in
 * `createItems()`, so the positions count every item of the group, rendered or not, and each
 * group with a row in the window renders its label and those rows.
 */
export default function TreeGroupedVirtualized() {
  return (
    <div className={styles.Page}>
      <div className={styles.Description}>
        <p>
          {GROUPS.length} groups of {ITEM_COUNT.toLocaleString()} items, grouped in{' '}
          <code>createItems()</code>, so screen readers announce the position of a top-level item
          among all the items of its group, while only the rows in view render.
        </p>
        <ul>
          <li>Move with the arrow keys from the last item of a group to the next group.</li>
          <li>Press Home and End, and type a letter (every name starts with a word).</li>
          <li>Scroll the focused row away, then press an arrow key: the list scrolls back.</li>
          <li>Expand the folders that start each tenth item.</li>
          <li>
            Filter: the groups without a match disappear, and the positions count the matches.
          </li>
        </ul>
      </div>
      <div className={styles.Panels}>
        <GroupedTree />
        <GroupedTreeGrid />
      </div>
    </div>
  );
}

function GroupedTree() {
  const windowRef = React.useRef<WindowHandle | null>(null);

  return (
    <Tree.FilterProvider>
      <Tree.Root
        items={ITEMS}
        defaultExpandedItems={DEFAULT_EXPANDED_ITEMS}
        onItemHighlighted={(_, eventDetails) => {
          if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
            windowRef.current?.scrollToItem(eventDetails.index);
          }
        }}
      >
        <div className={styles.Panel}>
          <Tree.Label className={styles.Label}>Tree</Tree.Label>
          <Tree.Input className={styles.Input} placeholder="Filter" />
          <VirtualizedTreeList windowRef={windowRef} />
        </div>
      </Tree.Root>
    </Tree.FilterProvider>
  );
}

function VirtualizedTreeList(props: { windowRef: React.Ref<WindowHandle> }) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const groupedWindow = useGroupedWindow(listRef, props.windowRef);

  return (
    <Tree.List ref={listRef} className={styles.List}>
      <div
        role="presentation"
        className={styles.Content}
        style={{ height: groupedWindow.virtualizer.getTotalSize() }}
      >
        {groupedWindow.groups.map((windowGroup) => (
          <Tree.Group
            key={windowGroup.group.id}
            items={windowGroup.group.items}
            className={styles.Group}
          >
            <Tree.GroupLabel
              className={styles.GroupLabel}
              style={{ transform: `translateY(${windowGroup.labelIndex * ROW_HEIGHT}px)` }}
            >
              {windowGroup.group.label}
            </Tree.GroupLabel>
            {windowGroup.rows.map((row) => (
              <Tree.Item
                key={row.item.id}
                itemId={row.item.id}
                className={styles.Item}
                style={{ transform: `translateY(${row.start}px)` }}
              >
                <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                  <ChevronIcon />
                </Tree.ItemExpansionTrigger>
                <span className={styles.ItemLabel}>{row.item.label}</span>
              </Tree.Item>
            ))}
          </Tree.Group>
        ))}
      </div>
    </Tree.List>
  );
}

function GroupedTreeGrid() {
  const windowRef = React.useRef<WindowHandle | null>(null);

  return (
    <TreeGrid.FilterProvider>
      <TreeGrid.Root
        items={ITEMS}
        defaultExpandedItems={DEFAULT_EXPANDED_ITEMS}
        onItemHighlighted={(_, eventDetails) => {
          if (eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
            windowRef.current?.scrollToItem(eventDetails.index);
          }
        }}
      >
        <div className={styles.Panel}>
          <TreeGrid.Label className={styles.Label}>Tree grid</TreeGrid.Label>
          <TreeGrid.Input className={styles.Input} placeholder="Filter" />
          <VirtualizedTreeGridTable windowRef={windowRef} />
        </div>
      </TreeGrid.Root>
    </TreeGrid.FilterProvider>
  );
}

function VirtualizedTreeGridTable(props: { windowRef: React.Ref<WindowHandle> }) {
  const tableRef = React.useRef<HTMLDivElement>(null);
  const groupedWindow = useGroupedWindow(tableRef, props.windowRef);

  return (
    <TreeGrid.Table
      ref={tableRef}
      className={styles.List}
      // The group labels are rows too.
      aria-rowcount={groupedWindow.rowCount}
    >
      <div
        role="presentation"
        className={styles.Content}
        style={{ height: groupedWindow.virtualizer.getTotalSize() }}
      >
        {groupedWindow.groups.map((windowGroup) => (
          <TreeGrid.Group
            key={windowGroup.group.id}
            items={windowGroup.group.items}
            className={styles.Group}
          >
            <TreeGrid.GroupLabel
              className={styles.GroupLabel}
              style={{ transform: `translateY(${windowGroup.labelIndex * ROW_HEIGHT}px)` }}
              aria-rowindex={windowGroup.labelIndex + 1}
            >
              {windowGroup.group.label}
            </TreeGrid.GroupLabel>
            {windowGroup.rows.map((row) => (
              <TreeGrid.Row
                key={row.item.id}
                itemId={row.item.id}
                className={styles.Item}
                style={{ transform: `translateY(${row.start}px)` }}
                aria-rowindex={row.index + 1}
              >
                <TreeGrid.Cell className={styles.Cell}>
                  <TreeGrid.RowExpansionTrigger className={styles.ExpansionTrigger}>
                    <ChevronIcon />
                  </TreeGrid.RowExpansionTrigger>
                  <span className={styles.ItemLabel}>{row.item.label}</span>
                </TreeGrid.Cell>
              </TreeGrid.Row>
            ))}
          </TreeGrid.Group>
        ))}
      </div>
    </TreeGrid.Table>
  );
}

interface WindowHandle {
  /** Scrolls to the item at `index` among the items in view. */
  scrollToItem: (index: number) => void;
}

interface Group {
  id: string;
  label: string;
  items: Tree.DefaultItem[];
}

type Row = { group: Group; item: Tree.DefaultItem | null };

/**
 * Virtualizes the group labels and the items in view, and returns the groups with a row
 * in the window, each with its rows there.
 */
function useGroupedWindow(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  windowRef: React.Ref<WindowHandle>,
) {
  // The same hook as `TreeGrid.useVisibleItems()`.
  const visibleItems = Tree.useVisibleItems<Tree.DefaultItem>();

  const layout = React.useMemo(() => {
    // A label row (`item: null`) starts each group, before its first top-level item in view.
    const rows: Row[] = [];
    const labelIndexes = new Map<Group, number>();
    // The row of each item in view: its index plus the label rows before it.
    const itemRowIndexes: number[] = [];
    let group: Group | undefined;
    for (const item of visibleItems) {
      // Nested items stay in the group of their top-level item.
      const itemGroup = GROUP_BY_TOP_LEVEL_ID.get(item.id);
      if (itemGroup !== undefined && itemGroup !== group) {
        group = itemGroup;
        labelIndexes.set(group, rows.length);
        rows.push({ group, item: null });
      }
      itemRowIndexes.push(rows.length);
      rows.push({ group: group!, item });
    }
    return { rows, labelIndexes, itemRowIndexes };
  }, [visibleItems]);

  const virtualizer = useVirtualizer({
    count: layout.rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 5,
  });

  React.useImperativeHandle(windowRef, () => ({
    scrollToItem: (index) => {
      const rowIndex = layout.itemRowIndexes[index];
      if (rowIndex !== undefined) {
        virtualizer.scrollToIndex(rowIndex);
      }
    },
  }));

  const groups: Array<{
    group: Group;
    labelIndex: number;
    rows: Array<{ item: Tree.DefaultItem; index: number; start: number }>;
  }> = [];
  for (const virtualRow of virtualizer.getVirtualItems()) {
    const row = layout.rows[virtualRow.index];
    let windowGroup = groups.at(-1);
    if (windowGroup === undefined || windowGroup.group !== row.group) {
      // The label renders with its group, even when its row is out of the window.
      windowGroup = { group: row.group, labelIndex: layout.labelIndexes.get(row.group)!, rows: [] };
      groups.push(windowGroup);
    }
    if (row.item !== null) {
      windowGroup.rows.push({ item: row.item, index: virtualRow.index, start: virtualRow.start });
    }
  }

  return { virtualizer, groups, rowCount: layout.rows.length };
}

const WORDS = [
  'Apple',
  'Birch',
  'Cedar',
  'Daisy',
  'Elm',
  'Fern',
  'Ginger',
  'Hazel',
  'Iris',
  'Juniper',
  'Kale',
  'Lilac',
  'Maple',
  'Nettle',
  'Olive',
  'Pine',
  'Quince',
  'Rose',
  'Sage',
  'Thyme',
  'Violet',
  'Willow',
  'Yarrow',
  'Zinnia',
];

// 20 groups of 60 to 180 top-level items. Every tenth item is a folder of 5 files.
const GROUPS: Group[] = Array.from({ length: 20 }, (_, groupIndex) => {
  const group = String(groupIndex + 1).padStart(2, '0');
  const count = 60 + ((groupIndex * 47) % 121);
  return {
    id: `group-${group}`,
    label: `Group ${group}`,
    items: Array.from({ length: count }, (__, itemIndex) => {
      const id = `${group}-${itemIndex + 1}`;
      const label = `${WORDS[(groupIndex * 7 + itemIndex) % WORDS.length]} ${id}`;
      if (itemIndex % 10 !== 0) {
        return { id, label };
      }
      return {
        id,
        label,
        children: Array.from({ length: 5 }, (___, fileIndex) => ({
          id: `${id}-${fileIndex + 1}`,
          label: `File ${id}-${fileIndex + 1}.txt`,
        })),
      };
    }),
  };
});

const ITEMS = Tree.createItems(GROUPS, {
  getId: (item) => item.id,
  getLabel: (item) => item.label,
  getChildren: (item) => item.children,
});

const ITEM_COUNT = GROUPS.flatMap((group) => group.items).reduce(
  (count, item) => count + 1 + (item.children?.length ?? 0),
  0,
);

const GROUP_BY_TOP_LEVEL_ID = new Map(
  GROUPS.flatMap((group) => group.items.map((item) => [item.id, group] as const)),
);

const DEFAULT_EXPANDED_ITEMS = [GROUPS[0].items[0].id];

function ChevronIcon() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4.5 2 8.5 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
