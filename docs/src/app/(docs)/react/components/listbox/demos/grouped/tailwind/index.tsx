'use client';
import * as React from 'react';
import { ListboxPreview as Listbox } from '@base-ui/react/listbox';

interface Folder {
  label: string;
  value: string;
}

interface FolderGroup {
  label: string;
  items: Folder[];
}

const groups: FolderGroup[] = [
  {
    label: 'Mailboxes',
    items: [
      { label: 'Inbox', value: 'inbox' },
      { label: 'Archive', value: 'archive' },
      { label: 'Drafts', value: 'drafts' },
    ],
  },
  {
    label: 'Folders',
    items: [
      { label: 'Projects', value: 'projects' },
      { label: 'Receipts', value: 'receipts' },
      { label: 'Travel', value: 'travel' },
    ],
  },
];

const items = Listbox.createItems<Folder | FolderGroup, string>(groups, {
  getValue: (node) => ('items' in node ? null : node.value),
  getLabel: (node) => node.label,
  getChildren: (node) => ('items' in node ? node.items : null),
});

export default function ExampleListboxGrouped() {
  return (
    <Listbox.Root items={items} defaultValue="archive">
      <div className="w-64 border border-neutral-950 bg-white text-neutral-950 dark:border-white dark:bg-neutral-950 dark:text-white has-[[role=listbox]:focus-visible]:outline-2 has-[[role=listbox]:focus-visible]:-outline-offset-1 has-[[role=listbox]:focus-visible]:outline-neutral-950 dark:has-[[role=listbox]:focus-visible]:outline-white">
        <div className="border-b border-neutral-200 px-3.5 py-3 dark:border-neutral-800">
          <Listbox.Label className="cursor-default text-sm font-bold">Move to</Listbox.Label>
        </div>
        <Listbox.List className="max-h-80 overflow-y-auto outline-hidden">
          {(group: FolderGroup) => (
            <Listbox.Group key={group.label} items={group.items} className="pb-2 last:pb-0">
              <Listbox.GroupLabel className="py-2 pr-3.5 pl-10.5 text-sm leading-4 text-neutral-500 select-none dark:text-neutral-400">
                {group.label}
              </Listbox.GroupLabel>
              <Listbox.Collection>
                {(item: Folder) => (
                  <Listbox.Item
                    key={item.value}
                    value={item.value}
                    className="grid cursor-default grid-cols-[1rem_1fr] items-center gap-3 px-3.5 py-1.5 text-sm outline-0 select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-950 dark:focus-visible:outline-white data-highlighted:bg-neutral-100 dark:data-highlighted:bg-neutral-800 data-disabled:text-neutral-500 dark:data-disabled:text-neutral-400"
                  >
                    <Listbox.ItemIndicator className="col-start-1">
                      <CheckIcon />
                    </Listbox.ItemIndicator>
                    <span className="col-start-2">{item.label}</span>
                  </Listbox.Item>
                )}
              </Listbox.Collection>
            </Listbox.Group>
          )}
        </Listbox.List>
      </div>
    </Listbox.Root>
  );
}

function CheckIcon(props: React.ComponentProps<'svg'>) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      {...props}
      style={{ display: 'block', ...props.style }}
    >
      <path d="m2.5 8.5 4 4 7-9" />
    </svg>
  );
}
