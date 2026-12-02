import * as React from 'react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM } from '#test-utils';
import { TreeGrid } from '.';

const items: TreeGrid.DefaultItem[] = [
  {
    id: 'documents',
    label: 'Documents',
    children: [
      { id: 'resume', label: 'Resume.pdf' },
      { id: 'invoices', label: 'Invoices', children: [{ id: 'q1', label: 'Invoice Q1.pdf' }] },
    ],
  },
  { id: 'notes', label: 'Notes.txt' },
];

function formatViolation(violation: axe.Result) {
  const targets = violation.nodes.map((node) => node.target.join(' ')).join(', ');
  return `${violation.id}: ${violation.help} (${targets})`;
}

async function expectNoAxeViolations(container: HTMLElement) {
  const results = await axe.run(container, { resultTypes: ['violations'] });
  expect(results.violations.map(formatViolation)).toEqual([]);
}

// Each test checks that the tree reached the state under test before running axe on it.
describe.skipIf(isJSDOM)('TreeGrid axe checks', () => {
  const { render } = createRenderer();

  it('item controls that show text', async () => {
    const { container } = await render(
      <TreeGrid.Root items={items} multiple="opt-in" defaultExpandedItems={['documents']}>
        <TreeGrid.Table aria-label="Files">
          {(item) => (
            <TreeGrid.Row itemId={item.id}>
              <TreeGrid.Cell>
                <TreeGrid.RowCheckbox>
                  <TreeGrid.RowCheckboxIndicator />
                </TreeGrid.RowCheckbox>
                <TreeGrid.RowExpansionTrigger />
                {item.label}
                <TreeGrid.CellInput aria-label={`Rename ${item.label}`} defaultValue={item.label} />
                <TreeGrid.CellButton aria-label={`Delete ${item.label}`}>
                  Delete
                </TreeGrid.CellButton>
              </TreeGrid.Cell>
            </TreeGrid.Row>
          )}
        </TreeGrid.Table>
      </TreeGrid.Root>,
    );
    expect(screen.getByRole('treegrid', { name: 'Files' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delete Resume.pdf' })).toHaveTextContent('Delete');

    await expectNoAxeViolations(container);
  });

  it('groups', async () => {
    const [documents, notes] = items;
    const groups = [
      { label: 'Folders', items: [documents] },
      { label: 'Files', items: [notes] },
    ];
    function renderRows(groupItems: readonly TreeGrid.DefaultItem[]): React.ReactNode {
      return groupItems.map((item) => (
        <React.Fragment key={item.id}>
          <TreeGrid.Row itemId={item.id}>
            <TreeGrid.Cell>
              <TreeGrid.RowExpansionTrigger />
              {item.label}
              <TreeGrid.CellButton aria-label={`Delete ${item.label}`}>Delete</TreeGrid.CellButton>
            </TreeGrid.Cell>
          </TreeGrid.Row>
          {item.children && renderRows(item.children)}
        </React.Fragment>
      ));
    }
    const { container } = await render(
      <TreeGrid.Root
        items={TreeGrid.createItems(groups, {
          getId: (item) => item.id,
          getLabel: (item) => item.label,
          getChildren: (item) => item.children,
        })}
        defaultExpandedItems={['documents']}
      >
        <TreeGrid.Table aria-label="Files">
          {groups.map((group) => (
            <TreeGrid.Group key={group.label} items={group.items}>
              <TreeGrid.GroupLabel>{group.label}</TreeGrid.GroupLabel>
              {renderRows(group.items)}
            </TreeGrid.Group>
          ))}
        </TreeGrid.Table>
      </TreeGrid.Root>,
    );
    expect(screen.getByRole('rowgroup', { name: 'Files' })).toContainElement(
      screen.getByRole('row', { name: 'Notes.txt' }),
    );

    await expectNoAxeViolations(container);
  });
});
