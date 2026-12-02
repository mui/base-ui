'use client';
import * as React from 'react';
import { TreeGrid } from '@base-ui/react/tree-grid';
import styles from '../../_index.module.css';

const initialItems: TreeGrid.DefaultItem[] = [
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
  { id: 'notes', label: 'Notes.txt' },
  { id: 'todo', label: 'Todo.md' },
];

export default function ExampleTreeGridGrouped() {
  const [items, setItems] = React.useState(initialItems);
  const actionsRef = React.useRef<TreeGrid.Root.Actions>(null);
  const folders = React.useMemo(() => items.filter((item) => item.children), [items]);
  const files = React.useMemo(() => items.filter((item) => !item.children), [items]);

  function renderRows(rows: readonly TreeGrid.DefaultItem[]): React.ReactNode {
    return rows.map((item) => (
      <React.Fragment key={item.id}>
        <TreeGrid.Row
          itemId={item.id}
          className={styles.Row}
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
                  actionsRef.current?.applyTransaction((transaction) => transaction.remove(item.id))
                }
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
    <div className={styles.Field}>
      {/* @focus-start */}
      <TreeGrid.Root
        items={items}
        onItemsChange={setItems}
        actionsRef={actionsRef}
        defaultExpandedItems={['documents']}
      >
        <TreeGrid.Label className={styles.Label}>File system</TreeGrid.Label>
        <TreeGrid.Table className={styles.Table}>
          <TreeGrid.Group items={folders} className={styles.Group}>
            <TreeGrid.GroupLabel className={styles.GroupLabel}>Folders</TreeGrid.GroupLabel>
            {renderRows(folders)}
          </TreeGrid.Group>
          <TreeGrid.Group items={files} className={styles.Group}>
            <TreeGrid.GroupLabel className={styles.GroupLabel}>Files</TreeGrid.GroupLabel>
            {renderRows(files)}
          </TreeGrid.Group>
        </TreeGrid.Table>
      </TreeGrid.Root>
      {/* @focus-end */}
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

function RemoveIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
