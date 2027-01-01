'use client';
import * as React from 'react';
import { Tree } from '@base-ui/react/tree';
import styles from '../../_index.module.css';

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

export default function ExampleTreeIndentGuides() {
  return (
    <div className={styles.Field}>
      <Tree.Root items={items} defaultExpandedValue={['documents', 'invoices', 'photos']}>
        <Tree.Label className={styles.Label}>File system</Tree.Label>
        <Tree.List className={styles.Tree}>
          {(item: Tree.DefaultItem) => (
            // @focus-start
            <Tree.Item value={item.value} className={styles.Item}>
              {/* @highlight-start */}
              <Tree.ItemIndentGuide className={styles.IndentGuide} />
              {/* @highlight-end */}
              <Tree.Summary className={styles.Summary}>
                <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                  <ChevronIcon />
                </Tree.ItemExpansionTrigger>
                <Tree.ItemGroupIndicator className={styles.GroupIndicator}>
                  <FolderIcon />
                </Tree.ItemGroupIndicator>
                <span className={styles.ItemLabel}>{item.label}</span>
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
