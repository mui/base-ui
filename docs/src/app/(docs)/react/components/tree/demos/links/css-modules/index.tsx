'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import styles from './index.module.css';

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
  getValue: (page) => page.id,
  getLabel: (page) => page.label,
  getChildren: (page) => page.children,
  setChildren: (page, children) => ({ ...page, children: [...children] }),
  // @highlight-start
  // The current page is marked as active, so nothing can be selected.
  isSelectionDisabled: () => true,
  // @highlight-end
});

let pageCount = 0;

export default function ExampleTreeLinks() {
  const actionsRef = React.useRef<Tree.Root.Actions<Page>>(null);
  const [currentPage, setCurrentPage] = React.useState('quick-start');

  const addPage = (parentValue: string) => {
    pageCount += 1;
    const page = { id: `page-${pageCount}`, label: `Untitled ${pageCount}` };
    void actionsRef.current?.applyTransaction((transaction) => {
      transaction.add(page, { parentValue });
    });
    actionsRef.current?.setItemExpansion(parentValue, true);
  };

  return (
    // @highlight-start @focus @padding 1
    <Tree.ActionProvider>
      {/* @highlight-end */}
      <Tree.Root
        defaultItems={items}
        defaultExpandedValue={['getting-started']}
        actionsRef={actionsRef}
      >
        <Tree.List
          aria-label="Pages"
          aria-description="Press Tab to reach the page actions"
          className={styles.List}
        >
          {(page: Page) => (
            <Tree.Item value={page.id} className={styles.Item}>
              <Tree.Summary className={styles.Summary}>
                <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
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
                  className={styles.Link}
                >
                  {page.label}
                </Tree.LinkAction>
                {/* @highlight-end */}
              </Tree.Summary>
              <Tree.Action>
                <button
                  type="button"
                  aria-label={`Add a page in ${page.label}`}
                  className={styles.Action}
                  onClick={() => addPage(page.id)}
                >
                  <PlusIcon />
                </button>
              </Tree.Action>
              <Tree.Action>
                <button
                  type="button"
                  aria-label={`Delete ${page.label}`}
                  className={styles.Action}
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
