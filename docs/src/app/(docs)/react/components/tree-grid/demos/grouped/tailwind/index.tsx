'use client';
import * as React from 'react';
import { TreeGrid } from '@base-ui/react/tree-grid';

interface FileGroup {
  label: string;
  items: TreeGrid.DefaultItem[];
}

const initialGroups: FileGroup[] = [
  {
    label: 'Folders',
    items: [
      {
        id: 'documents',
        label: 'Documents',
        children: [
          { id: 'resume', label: 'Resume.pdf' },
          { id: 'cover-letter', label: 'Cover Letter.docx' },
        ],
      },
      {
        id: 'photos',
        label: 'Photos',
        children: [
          { id: 'sunset', label: 'Sunset.jpg' },
          { id: 'mountains', label: 'Mountains.png' },
        ],
      },
    ],
  },
  {
    label: 'Files',
    items: [
      { id: 'notes', label: 'Notes.txt' },
      { id: 'todo', label: 'Todo.md' },
    ],
  },
];

// Lines up with the names of the items.
const GROUP_LABEL_CLASS =
  'py-2 pe-2 ps-[calc(2.25rem+2px)] text-sm leading-4 text-neutral-500 select-none ' +
  'dark:text-neutral-400';

const ROW_CLASS =
  'flex items-center gap-2 px-2 py-1 select-none text-sm/[1.5] text-neutral-950 ' +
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

export default function ExampleTreeGridGrouped() {
  const [groups, setGroups] = React.useState(initialGroups);
  const items = React.useMemo(
    () =>
      TreeGrid.createItems(groups, {
        getId: (item) => item.id,
        getLabel: (item) => item.label,
        getChildren: (item) => item.children,
      }),
    [groups],
  );

  function removeFile(fileId: TreeGrid.ItemId) {
    setGroups((current) =>
      current.map((group) => ({ ...group, items: withoutItem(group.items, fileId) })),
    );
  }

  function renderRows(rows: readonly TreeGrid.DefaultItem[]): React.ReactNode {
    return rows.map((item) => (
      <React.Fragment key={item.id}>
        <TreeGrid.Row
          itemId={item.id}
          className={ROW_CLASS}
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
                onClick={() => removeFile(item.id)}
              >
                <RemoveIcon />
              </TreeGrid.CellButton>
            )}
          </TreeGrid.Cell>
        </TreeGrid.Row>
        {item.children && renderRows(item.children)}
      </React.Fragment>
    ));
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {/* @focus-start */}
      <TreeGrid.Root items={items} defaultExpandedItems={['documents']}>
        <TreeGrid.Label className="cursor-default text-sm font-bold text-neutral-950 dark:text-white">
          File system
        </TreeGrid.Label>
        <TreeGrid.Table className="box-border w-96 max-w-full border border-neutral-200 bg-white p-1 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
          {groups.map((group) => (
            <TreeGrid.Group key={group.label} items={group.items} className="block pb-2 last:pb-0">
              <TreeGrid.GroupLabel className={GROUP_LABEL_CLASS}>{group.label}</TreeGrid.GroupLabel>
              {renderRows(group.items)}
            </TreeGrid.Group>
          ))}
        </TreeGrid.Table>
      </TreeGrid.Root>
      {/* @focus-end */}
    </div>
  );
}

function withoutItem(
  items: readonly TreeGrid.DefaultItem[],
  itemId: TreeGrid.ItemId,
): TreeGrid.DefaultItem[] {
  return items
    .filter((item) => item.id !== itemId)
    .map((item) =>
      item.children ? { ...item, children: withoutItem(item.children, itemId) } : item,
    );
}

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
