import * as React from 'react';
import { Tree } from '@base-ui/react/tree';

const items: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume' },
      { value: 'cover-letter', label: 'Cover letter' },
    ],
  },
  { value: 'notes', label: 'Notes' },
];

export default function CheckboxSelectionTree() {
  return (
    <Tree.Root items={items} defaultExpandedValue={['documents']} multiple>
      <Tree.Label>Files to share</Tree.Label>
      <Tree.List>
        {(item: Tree.DefaultItem) => (
          <Tree.Item
            value={item.value}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
              paddingInlineStart: 'calc((var(--tree-item-level) - 1) * 1.5rem)',
            }}
          >
            <Tree.Checkbox
              style={{
                display: 'inline-flex',
                width: '0.875rem',
                height: '0.875rem',
                border: '1px solid',
              }}
            >
              <Tree.CheckboxIndicator>
                <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                  <path
                    d="M2.5 6.5 5 9l4.5-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                  />
                </svg>
              </Tree.CheckboxIndicator>
            </Tree.Checkbox>
            {item.label}
          </Tree.Item>
        )}
      </Tree.List>
    </Tree.Root>
  );
}
