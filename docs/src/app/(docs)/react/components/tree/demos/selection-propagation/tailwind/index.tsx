'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';

const items: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume.pdf' },
      { value: 'cover-letter', label: 'Cover Letter.docx' },
      {
        value: 'invoices',
        label: 'Invoices',
        children: [
          { value: 'invoice-q1', label: 'Invoice_Q1.pdf' },
          { value: 'invoice-q2', label: 'Invoice_Q2.pdf' },
        ],
      },
    ],
  },
  {
    value: 'photos',
    label: 'Photos',
    children: [
      { value: 'sunset', label: 'Sunset.jpg' },
      { value: 'mountains', label: 'Mountains.png' },
      { value: 'family-dinner', label: 'Family Dinner.jpg' },
    ],
  },
  {
    value: 'music',
    label: 'Music',
    children: [
      { value: 'blue-in-green', label: 'Blue in Green.mp3' },
      { value: 'moonlight-sonata', label: 'Moonlight Sonata.flac' },
    ],
  },
  { value: 'notes', label: 'Notes.txt' },
];

// A leaf has no expansion trigger, so it takes the trigger's width to line up
// with its expandable siblings.
const ITEM_CLASS =
  'flex items-center gap-1 px-2 py-1 text-sm/[1.5] text-neutral-950 select-none dark:text-white ' +
  '[--leaf-offset:0rem] not-data-expandable:[--leaf-offset:1.5rem] ' +
  'hover:bg-neutral-100 dark:hover:bg-neutral-800 ' +
  'data-selected:bg-neutral-200 dark:data-selected:bg-neutral-700 ' +
  'border-s-2 border-transparent data-selected:border-neutral-950 dark:data-selected:border-white ' +
  'forced-colors:border-[color:Canvas] forced-colors:data-selected:border-[color:Highlight] ' +
  'data-disabled:cursor-default data-disabled:opacity-50 ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 dark:focus-visible:outline-white';

const TRIGGER_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-none bg-transparent p-0 text-neutral-500 ' +
  'hover:bg-neutral-200 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-white ' +
  '[&_svg]:size-3 [&_svg]:transition-transform [&_svg]:duration-150 [&_svg]:ease-[ease] data-expanded:[&_svg]:rotate-90';

const SUMMARY_CLASS =
  'ms-[calc(1.5rem*(var(--tree-item-level)-1))] flex min-w-0 flex-1 items-center gap-1 ' +
  'ps-[var(--leaf-offset)]';

const CHECKBOX_CLASS =
  'box-content inline-flex size-4 shrink-0 items-center justify-center border border-neutral-950 bg-white text-white ' +
  'data-checked:bg-neutral-950 data-indeterminate:bg-neutral-950 ' +
  'dark:border-white dark:bg-neutral-950 dark:text-neutral-950 dark:data-checked:bg-white dark:data-indeterminate:bg-white';

// `group` so the two icons below can react to the indicator's checked state.
const INDICATOR_CLASS = 'group inline-flex items-center justify-center';

export default function ExampleTreeSelectionPropagation() {
  const [propagateParents, setPropagateParents] = React.useState(true);
  const [propagateDescendants, setPropagateDescendants] = React.useState(true);

  return (
    <div className="flex flex-col gap-4">
      <fieldset className="mx-0.5 box-content flex gap-4 border border-neutral-200 px-4 py-3 text-sm/[1.5] text-neutral-950 dark:border-neutral-700 dark:text-white">
        <legend className="px-1 font-semibold">Selection propagation</legend>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={propagateParents}
            onChange={(event) => setPropagateParents(event.target.checked)}
          />
          parents
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={propagateDescendants}
            onChange={(event) => setPropagateDescendants(event.target.checked)}
          />
          descendants
        </label>
      </fieldset>
      <Tree.Root
        items={items}
        defaultExpandedValue={['documents']}
        multiple
        // @highlight-start @focus @padding 2
        checkboxSelectionPropagation={{
          parents: propagateParents,
          descendants: propagateDescendants,
        }}
        // @highlight-end
      >
        <Tree.List
          aria-label="File system"
          className="box-content w-56 border border-neutral-200 bg-white p-1 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value} className={ITEM_CLASS}>
              <Tree.Checkbox className={CHECKBOX_CLASS}>
                <Tree.CheckboxIndicator className={INDICATOR_CLASS}>
                  <CheckIcon className="hidden size-3 group-data-checked:block" />
                  <MinusIcon className="hidden size-3 group-data-indeterminate:block" />
                </Tree.CheckboxIndicator>
              </Tree.Checkbox>
              <Tree.Summary className={SUMMARY_CLASS}>
                <Tree.ItemExpansionTrigger className={TRIGGER_CLASS}>
                  <ChevronIcon />
                </Tree.ItemExpansionTrigger>
                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                  {item.label}
                </span>
              </Tree.Summary>
            </Tree.Item>
          )}
        </Tree.List>
        {/* Screen readers announce only the focused item, not the other items its selection changes */}
        <Tree.Status className="sr-only" />
      </Tree.Root>
    </div>
  );
}

function ChevronIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor" {...props}>
      <path
        d="M4.5 2L8.5 6L4.5 10"
        stroke="currentColor"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor" {...props}>
      <path d="M9.854 3.146a.5.5 0 010 .708l-4.5 4.5a.5.5 0 01-.708 0l-2-2a.5.5 0 01.708-.708L5 7.293l4.146-4.147a.5.5 0 01.708 0z" />
    </svg>
  );
}

function MinusIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor" {...props}>
      <path d="M2.5 6a.5.5 0 01.5-.5h6a.5.5 0 010 1H3a.5.5 0 01-.5-.5z" />
    </svg>
  );
}
