'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';

interface Page {
  id: string;
  label: string;
  children?: Page[];
}

const pages: Page[] = [
  {
    id: 'getting-started',
    label: 'Getting started',
    children: [
      { id: 'quick-start', label: 'Quick start' },
      { id: 'accessibility', label: 'Accessibility' },
    ],
  },
  {
    id: 'meeting-notes',
    label: 'Meeting notes',
    children: [{ id: 'weekly-sync', label: 'Weekly sync' }],
  },
  { id: 'roadmap', label: 'Roadmap' },
];

const items = Tree.createItems(pages, {
  getId: (page) => page.id,
  getLabel: (page) => page.label,
  getChildren: (page) => page.children,
  setChildren: (page, children) => ({ ...page, children: [...children] }),
  // @highlight-start
  // The current page is marked as active, so nothing can be selected.
  isSelectionDisabled: () => true,
  // @highlight-end
});

let pageCount = 0;

// A page without subpages has no expansion trigger, so it takes the trigger's width.
const ROW_CLASS =
  'flex items-center gap-0.5 py-0.5 pe-1 ps-[calc(0.25rem+1rem*(var(--tree-item-level)-1))] ' +
  'not-data-expandable:ps-[calc(0.25rem+1rem*(var(--tree-item-level)-1)+1.5rem)] ' +
  'select-none text-sm/[1.5] text-neutral-950 outline-none dark:text-white ' +
  'hover:bg-neutral-100 dark:hover:bg-neutral-800 ' +
  'has-[[aria-current=page]]:bg-neutral-200 has-[[aria-current=page]]:font-medium ' +
  'dark:has-[[aria-current=page]]:bg-neutral-700 ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 ' +
  'dark:focus-visible:outline-white ' +
  'forced-colors:border-s-2 forced-colors:border-[color:Canvas] ' +
  'forced-colors:has-[[aria-current=page]]:border-[color:Highlight] group/row';

const SUMMARY_CLASS = 'flex min-w-0 flex-1 items-center gap-1 py-0.5';

const TRIGGER_CLASS =
  'relative after:absolute after:-inset-0.5 ' +
  'inline-flex size-5 shrink-0 items-center justify-center border-none bg-transparent p-0 text-neutral-500 ' +
  'hover:bg-neutral-200 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-white ' +
  '[&_svg]:size-3 [&_svg]:transition-transform [&_svg]:duration-150 [&_svg]:ease-[ease] data-expanded:[&_svg]:rotate-90';

const LINK_CLASS =
  'min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-inherit no-underline outline-none ' +
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-950 ' +
  'dark:focus-visible:outline-white';

// With a mouse, the actions show on the row under the pointer or with focus.
const ACTION_CLASS =
  'inline-flex size-6 shrink-0 items-center justify-center border-none bg-transparent p-0 ' +
  'text-neutral-500 dark:text-neutral-400 [&_svg]:size-3.5 ' +
  '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 ' +
  '[@media(hover:hover)]:group-focus-within/row:opacity-100 ' +
  'hover:bg-neutral-200 hover:text-neutral-950 dark:hover:bg-neutral-700 dark:hover:text-white ' +
  'focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-neutral-950 ' +
  'dark:focus-visible:outline-white';

export default function ExampleTreeLinks() {
  const actionsRef = React.useRef<Tree.Root.Actions<Page>>(null);
  const [currentPage, setCurrentPage] = React.useState('quick-start');

  const addPage = (parentId: string) => {
    pageCount += 1;
    const page = { id: `page-${pageCount}`, label: `Untitled ${pageCount}` };
    void actionsRef.current?.applyTransaction((transaction) => {
      transaction.add(page, { parentId });
    });
    actionsRef.current?.setItemExpansion(parentId, true);
  };

  return (
    // @highlight-start @focus @padding 1
    <Tree.ActionProvider>
      {/* @highlight-end */}
      <Tree.Root
        defaultItems={items}
        defaultExpandedItems={['getting-started']}
        actionsRef={actionsRef}
      >
        <Tree.List
          aria-label="Pages"
          aria-description="Press Tab to reach the page actions"
          className="box-border w-60 border border-neutral-200 bg-white p-1 text-neutral-950 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
        >
          {(page: Page) => (
            <Tree.Item itemId={page.id} className={ROW_CLASS}>
              <Tree.Summary className={SUMMARY_CLASS}>
                <Tree.ItemExpansionTrigger className={TRIGGER_CLASS}>
                  <ChevronIcon />
                </Tree.ItemExpansionTrigger>
                {/* @highlight-start */}
                <Tree.LinkAction
                  href="#"
                  active={page.id === currentPage}
                  onClick={(event) => {
                    event.preventDefault();
                    setCurrentPage(page.id);
                  }}
                  className={LINK_CLASS}
                >
                  {page.label}
                </Tree.LinkAction>
                {/* @highlight-end */}
              </Tree.Summary>
              <Tree.Action>
                <button
                  type="button"
                  aria-label={`Add a page in ${page.label}`}
                  className={ACTION_CLASS}
                  onClick={() => addPage(page.id)}
                >
                  <PlusIcon />
                </button>
              </Tree.Action>
              <Tree.Action>
                <button
                  type="button"
                  aria-label={`Delete ${page.label}`}
                  className={ACTION_CLASS}
                  onClick={() =>
                    actionsRef.current?.applyTransaction((transaction) =>
                      transaction.remove(page.id),
                    )
                  }
                >
                  <TrashIcon />
                </button>
              </Tree.Action>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ActionProvider>
  );
}

function ChevronIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" {...props}>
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

function PlusIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" {...props}>
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function TrashIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" {...props}>
      <path
        d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5"
        stroke="currentColor"
        strokeWidth="1.25"
        fill="none"
        strokeLinejoin="round"
      />
    </svg>
  );
}
