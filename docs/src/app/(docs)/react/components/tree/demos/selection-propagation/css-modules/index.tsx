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

export default function ExampleTreeSelectionPropagation() {
  const [propagateParents, setPropagateParents] = React.useState(true);
  const [propagateDescendants, setPropagateDescendants] = React.useState(true);

  return (
    <div className={styles.Demo}>
      <fieldset className={styles.Controls}>
        <legend>Selection propagation</legend>
        <label className={styles.ControlLabel}>
          <input
            type="checkbox"
            checked={propagateParents}
            onChange={(event) => setPropagateParents(event.target.checked)}
          />
          parents
        </label>
        <label className={styles.ControlLabel}>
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
        <Tree.List aria-label="File system" className={styles.Tree}>
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value} className={styles.Item}>
              <Tree.Checkbox className={styles.Checkbox}>
                <Tree.CheckboxIndicator className={styles.CheckboxIndicator}>
                  <CheckIcon className={styles.CheckIcon} />
                  <MinusIcon className={styles.MinusIcon} />
                </Tree.CheckboxIndicator>
              </Tree.Checkbox>
              <Tree.Summary className={styles.Summary}>
                <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                  <ChevronIcon />
                </Tree.ItemExpansionTrigger>
                <span className={styles.Label}>{item.label}</span>
              </Tree.Summary>
            </Tree.Item>
          )}
        </Tree.List>
        {/* Screen readers announce only the focused item, not the other items its selection changes */}
        <Tree.Status className={styles.VisuallyHidden} />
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
