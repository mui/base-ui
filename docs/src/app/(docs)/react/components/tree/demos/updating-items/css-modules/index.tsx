'use client';
import * as React from 'react';
import { Button } from '@base-ui/react/button';
import { Tree } from '@base-ui/react/tree';
import styles from './index.module.css';

const INITIAL_ITEMS: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume.pdf' },
      { value: 'notes', label: 'Notes.txt' },
      { value: 'budget', label: 'Budget.xlsx' },
    ],
  },
  {
    value: 'photos',
    label: 'Photos',
    children: [
      { value: 'sunset', label: 'Sunset.jpg' },
      { value: 'beach', label: 'Beach.png' },
    ],
  },
  { value: 'todo', label: 'Todo.md' },
];

let fileCount = 0;

export default function ExampleTreeUpdatingItems() {
  const actionsRef = React.useRef<Tree.Root.Actions>(null);
  const [items, setItems] = React.useState(INITIAL_ITEMS);
  const [selected, setSelected] = React.useState<Tree.ItemValue | null>('documents');
  // Screen readers don't see the tree change, so a status message confirms each action.
  const [status, setStatus] = React.useState('');
  // Where each archived item was, so Unarchive can put it back.
  const origins = React.useRef(
    new Map<Tree.ItemValue, { parentValue: Tree.ItemValue | null; index: number }>(),
  );

  const archiveFolder = items.find((item) => item.value === 'archive');
  const isArchived = selected != null && containsItem(archiveFolder?.children, selected);

  const addFile = () => {
    const actions = actionsRef.current;
    if (actions == null || selected == null) {
      return;
    }
    fileCount += 1;
    const file = { value: `file-${fileCount}`, label: `Untitled ${fileCount}.txt` };
    // Folders have `children`, even when empty.
    const inFolder = actions.getItemModel(selected)?.children != null;
    // @highlight-start
    void actions.applyTransaction((transaction) => {
      // Inside the selected folder, or right after the selected file.
      transaction.add(file, inFolder ? { parentValue: selected } : { after: selected });
    });
    // @highlight-end
    if (inFolder) {
      actions.setItemExpansion(selected, true);
    }
    setSelected(file.value);
    setStatus(`Added ${file.label}`);
  };

  const sortFolder = () => {
    const actions = actionsRef.current;
    if (actions == null || selected == null) {
      return;
    }
    // The selected folder, or the folder of the selected file: `null` for the top level.
    const folderValue =
      actions.getItemModel(selected)?.children != null
        ? selected
        : actions.getParentValue(selected);
    const children = [...actions.getItemModels(actions.getChildValues(folderValue))].sort((a, b) =>
      a.label.localeCompare(b.label),
    );
    void actions.applyTransaction((transaction) => {
      // Each move puts an item last, so the items end up in sorted order.
      for (const child of children) {
        transaction.move(child.value, { parentValue: folderValue });
      }
    });
    setStatus(
      `Sorted ${folderValue == null ? 'the top level' : actions.getItemModel(folderValue)?.label}`,
    );
  };

  const archive = () => {
    const actions = actionsRef.current;
    if (actions == null || selected == null) {
      return;
    }
    origins.current.set(selected, {
      parentValue: actions.getParentValue(selected),
      index: actions.getItemIndex(selected),
    });
    // @highlight-start @focus @padding 2
    void actions.applyTransaction((transaction) => {
      // The move goes into the folder an earlier operation of the same transaction adds.
      if (archiveFolder == null) {
        transaction.add({ value: 'archive', label: 'Archive', children: [] });
      }
      transaction.move(selected, { parentValue: 'archive' });
    });
    // @highlight-end
    actions.setItemExpansion('archive', true);
    setStatus(`Archived ${actions.getItemModel(selected)?.label}`);
  };

  const unarchive = () => {
    const actions = actionsRef.current;
    if (actions == null || selected == null) {
      return;
    }
    const origin = origins.current.get(selected);
    origins.current.delete(selected);
    // Back where it was, or to the root when that folder is gone or archived too.
    const restoresOrigin =
      origin != null &&
      (origin.parentValue == null ||
        (actions.hasItem(origin.parentValue) &&
          !containsItem(archiveFolder?.children, origin.parentValue)));
    void actions.applyTransaction((transaction) => {
      transaction.move(selected, restoresOrigin ? origin : { parentValue: null });
      // The Archive folder goes away with its last item.
      if (archiveFolder?.children?.every((item) => item.value === selected)) {
        transaction.remove('archive');
      }
    });
    setStatus(`Unarchived ${actions.getItemModel(selected)?.label}`);
  };

  const remove = () => {
    const actions = actionsRef.current;
    if (actions == null || selected == null) {
      return;
    }
    const label = actions.getItemModel(selected)?.label;
    void actions.applyTransaction((transaction) => transaction.remove(selected));
    setStatus(`Deleted ${label}`);
  };

  return (
    <div className={styles.Container}>
      <div className={styles.Toolbar}>
        <Button
          className={styles.Button}
          focusableWhenDisabled
          disabled={selected == null}
          onClick={addFile}
        >
          New file
        </Button>
        <Button
          className={styles.Button}
          focusableWhenDisabled
          disabled={selected == null}
          onClick={sortFolder}
        >
          Sort
        </Button>
        <Button
          className={styles.Button}
          focusableWhenDisabled
          disabled={selected == null || selected === 'archive'}
          onClick={isArchived ? unarchive : archive}
        >
          {isArchived ? 'Unarchive' : 'Archive'}
        </Button>
        <Button
          className={styles.Button}
          focusableWhenDisabled
          disabled={selected == null}
          onClick={remove}
        >
          Delete
        </Button>
      </div>
      <Tree.Root
        items={items}
        onItemsChange={setItems}
        defaultExpandedValue={['documents']}
        // @highlight-start
        actionsRef={actionsRef}
        // @highlight-end
        selectedValue={selected}
        onSelectedValueChange={setSelected}
      >
        <Tree.List aria-label="File system" className={styles.Tree}>
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value} className={styles.Item}>
              <Tree.Summary className={styles.Summary}>
                <Tree.ItemExpansionTrigger className={styles.ExpansionTrigger}>
                  <ChevronIcon />
                </Tree.ItemExpansionTrigger>
                <Tree.ItemGroupIndicator className={styles.GroupIndicator}>
                  <FolderIcon />
                </Tree.ItemGroupIndicator>
                <span className={styles.Label}>{item.label}</span>
              </Tree.Summary>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
      <div role="status" className={styles.VisuallyHidden}>
        {status}
      </div>
    </div>
  );
}

function containsItem(
  items: readonly Tree.DefaultItem[] | undefined,
  itemValue: Tree.ItemValue,
): boolean {
  return (
    items?.some((item) => item.value === itemValue || containsItem(item.children, itemValue)) ??
    false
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
