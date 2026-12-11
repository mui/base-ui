'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import styles from './index.module.css';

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

export default function ExampleTreeFiltering() {
  const inputId = React.useId();
  const [mode, setMode] = React.useState<Tree.FilterMode>('hide-non-matches');

  return (
    <div className={styles.Demo}>
      <label className={styles.Field}>
        Show
        <select
          className={styles.ModeSelect}
          value={mode}
          onChange={(event) => setMode(event.target.value as Tree.FilterMode)}
        >
          <option value="hide-non-matches">Only matching branches</option>
          <option value="collapse-non-matches">All branches, unrelated collapsed</option>
          <option value="expand-matches">Entire tree</option>
        </select>
      </label>
      {/* @focus-start */}
      {/* @highlight-start */}
      <Tree.FilterProvider defaultValue="invoice" mode={mode}>
        {/* @highlight-end */}
        <Tree.Root items={items}>
          <div className={styles.FilterField}>
            <label htmlFor={inputId} className={styles.FilterLabel}>
              Filter files
            </label>
            <div className={styles.Panel}>
              <div className={styles.InputContainer}>
                {/* @highlight-start */}
                <Tree.Input id={inputId} className={styles.Input} placeholder="e.g. invoice" />
                <Tree.Clear className={styles.Clear}>
                  <ClearIcon />
                </Tree.Clear>
                {/* @highlight-end */}
                {/* @focus-end */}
              </div>
              <Tree.List aria-label="File system" className={styles.Tree}>
                {(item: Tree.DefaultItem) => (
                  <Tree.Item
                    value={item.value}
                    className={styles.Item}
                    // Screen readers don't announce `data-filter-match`, so describe matches.
                    render={(props, state) => (
                      <div {...props} aria-description={state.filterMatch ? 'Match' : undefined} />
                    )}
                  >
                    <Tree.Summary className={styles.Summary}>
                      <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                        <ChevronIcon />
                      </Tree.ItemExpansionTrigger>
                      <span className={styles.Label}>{item.label}</span>
                    </Tree.Summary>
                  </Tree.Item>
                )}
              </Tree.List>
              <Tree.Status className={styles.VisuallyHidden} />
              {/* @highlight-start */}
              <Tree.Empty className={styles.Empty}>No files found.</Tree.Empty>
              {/* @highlight-end */}
            </div>
          </div>
        </Tree.Root>
      </Tree.FilterProvider>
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

function ClearIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" {...props}>
      <path d="m3.5 3.5 9 9m0-9-9 9" />
    </svg>
  );
}
