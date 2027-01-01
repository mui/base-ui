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

const visuallyHidden: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

export default function CheckboxStatusTree() {
  return (
    <Tree.Root items={items} defaultExpandedValue={['documents']} multiple>
      <Tree.List aria-label="Files to share">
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
            <Tree.ItemExpansionTrigger>
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                <path d="M4.5 2 8.5 6l-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </Tree.ItemExpansionTrigger>
            {item.label}
          </Tree.Item>
        )}
      </Tree.List>
      <Tree.Status style={visuallyHidden} />
    </Tree.Root>
  );
}
