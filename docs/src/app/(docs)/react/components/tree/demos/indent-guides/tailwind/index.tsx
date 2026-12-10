'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';

const items: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      {
        value: 'invoices',
        label: 'Invoices',
        children: [
          { value: 'invoice-q1', label: 'Invoice_Q1.pdf' },
          { value: 'invoice-q2', label: 'Invoice_Q2.pdf' },
        ],
      },
      { value: 'resume', label: 'Resume.pdf' },
    ],
  },
  {
    value: 'photos',
    label: 'Photos',
    children: [
      { value: 'sunset', label: 'Sunset.jpg' },
      { value: 'mountains', label: 'Mountains.png' },
    ],
  },
  { value: 'notes', label: 'Notes.txt' },
];

const ITEM_CLASS =
  'relative flex items-center gap-2 py-1 pe-2 select-none text-sm/[1.5] text-neutral-950 ' +
  'ps-[calc(0.5rem+1.5rem*(var(--tree-item-level)-1)+var(--leaf-offset))] ' +
  '[--leaf-offset:0rem] not-data-expandable:[--leaf-offset:3.25rem] ' +
  'hover:bg-neutral-100 ' +
  'data-selected:bg-neutral-200 focus-visible:outline-2 focus-visible:-outline-offset-1 ' +
  'focus-visible:outline-neutral-950 dark:text-white dark:hover:bg-neutral-800 ' +
  'dark:data-selected:bg-neutral-700 dark:focus-visible:outline-white ' +
  'border-s-2 border-transparent data-selected:border-neutral-950 dark:data-selected:border-white ' +
  'forced-colors:border-[color:Canvas] forced-colors:data-selected:border-[color:Highlight]';

// The lines are placed against the item, so the wrapper takes no room in the row.
// Each line sits under the center of its ancestor's expansion trigger.
const INDENT_GUIDE_CLASS =
  'contents [&>span]:absolute [&>span]:inset-y-0 ' +
  '[&>span]:start-[calc(1.125rem+1.5rem*(var(--tree-indent-guide-level)-1))] ' +
  '[&>span]:border-s [&>span]:border-neutral-300 dark:[&>span]:border-neutral-600';

const CONTROL_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-0 bg-transparent p-0 ' +
  'text-neutral-500 focus-visible:outline-2 focus-visible:outline-neutral-950 ' +
  'dark:text-neutral-400 dark:focus-visible:outline-white [&_svg]:size-3';

export default function ExampleTreeIndentGuides() {
  return (
    <div className="flex flex-col items-start gap-1">
      <Tree.Root items={items} defaultExpandedValue={['documents', 'invoices', 'photos']}>
        <Tree.Label className="cursor-default text-sm font-bold text-neutral-950 dark:text-white">
          File system
        </Tree.Label>
        <Tree.List className="box-content w-68 border border-neutral-200 bg-white p-1 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white">
          {(item: Tree.DefaultItem) => (
            // @focus-start
            <Tree.Item value={item.value} className={ITEM_CLASS}>
              {/* @highlight-start */}
              <Tree.ItemIndentGuide className={INDENT_GUIDE_CLASS} />
              {/* @highlight-end */}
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
            // @focus-end
          )}
        </Tree.List>
      </Tree.Root>
    </div>
  );
}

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
