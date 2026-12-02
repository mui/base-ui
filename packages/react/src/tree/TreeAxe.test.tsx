import * as React from 'react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM } from '#test-utils';
import { Tree } from '.';

const items: Tree.DefaultItem[] = [
  {
    id: 'documents',
    label: 'Documents',
    children: [
      { id: 'resume', label: 'Resume.pdf' },
      { id: 'invoices', label: 'Invoices', children: [{ id: 'q1', label: 'Invoice Q1.pdf' }] },
    ],
  },
  { id: 'photos', label: 'Photos', children: [{ id: 'sunset', label: 'Sunset.jpg' }] },
  { id: 'notes', label: 'Notes.txt' },
];

const ROW_STYLE: React.CSSProperties = {
  height: 28,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
};

function renderItem(item: Tree.DefaultItem) {
  return (
    <Tree.Item itemId={item.id} style={ROW_STYLE}>
      <Tree.ItemExpansionTrigger />
      {item.label}
    </Tree.Item>
  );
}

function renderCheckboxItem(item: Tree.DefaultItem) {
  return (
    <Tree.Item itemId={item.id}>
      <Tree.Checkbox data-testid={`checkbox-${item.id}`}>
        <Tree.CheckboxIndicator />
      </Tree.Checkbox>
      <Tree.ItemExpansionTrigger />
      {item.label}
    </Tree.Item>
  );
}

function FilterableTree(props: { query: string }) {
  return (
    <Tree.FilterProvider defaultValue={props.query}>
      <Tree.Root items={items}>
        <Tree.Input aria-label="Filter files" />
        <Tree.Clear>Clear</Tree.Clear>
        <Tree.List aria-label="Files">{renderItem}</Tree.List>
        <Tree.Empty>No results</Tree.Empty>
      </Tree.Root>
    </Tree.FilterProvider>
  );
}

// Items for the trees with controls.
const controlItems: Tree.DefaultItem[] = [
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
describe.skipIf(isJSDOM)('Tree axe checks', () => {
  const { render } = createRenderer();

  it('default', async () => {
    const { container } = await render(
      <Tree.Root items={items} defaultExpandedItems={['documents']} defaultSelectedItems="resume">
        <Tree.List aria-label="Files">{renderItem}</Tree.List>
      </Tree.Root>,
    );
    expect(screen.getByRole('treeitem', { name: 'Resume.pdf' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await expectNoAxeViolations(container);
  });

  it('checkbox selection', async () => {
    const { container } = await render(
      <Tree.Root
        items={items}
        multiple="opt-in"
        defaultExpandedItems={['documents']}
        defaultSelectedItems={['resume']}
      >
        <Tree.List aria-label="Files">{renderCheckboxItem}</Tree.List>
      </Tree.Root>,
    );
    expect(screen.getByRole('treeitem', { name: 'Documents' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');

    await expectNoAxeViolations(container);
  });

  it('filtering with matches', async () => {
    const { container } = await render(<FilterableTree query="resume" />);
    expect(screen.getByRole('treeitem', { name: 'Resume.pdf' })).toBeVisible();
    expect(screen.queryByRole('treeitem', { name: 'Notes.txt' })).toBeNull();

    await expectNoAxeViolations(container);
  });

  // axe reports the empty tree under "needs review" (aria-required-children), not as a
  // violation.
  it('filtering with no matches', async () => {
    const { container } = await render(<FilterableTree query="nothing matches this" />);
    expect(screen.queryAllByRole('treeitem')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('No results');

    await expectNoAxeViolations(container);
  });

  it('Tree.Label', async () => {
    const { container } = await render(
      <Tree.Root items={items}>
        <Tree.Label>Files</Tree.Label>
        <Tree.List>{renderItem}</Tree.List>
      </Tree.Root>,
    );
    expect(screen.getByRole('tree', { name: 'Files' })).toBeVisible();

    await expectNoAxeViolations(container);
  });

  it('link items', async () => {
    const { container } = await render(
      <Tree.Root items={items} defaultExpandedItems={['documents']}>
        <Tree.List aria-label="Files">
          {(item: Tree.DefaultItem) => (
            <Tree.LinkItem itemId={item.id} href={`#${item.id}`} active={item.id === 'resume'}>
              <Tree.ItemExpansionTrigger />
              {item.label}
            </Tree.LinkItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    expect(screen.getByRole('treeitem', { name: 'Resume.pdf' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await expectNoAxeViolations(container);
  });

  it('groups', async () => {
    const [documents, photos, notes] = items;
    const groups = [
      { label: 'Folders', items: [documents, photos] },
      { label: 'Files', items: [notes] },
    ];
    function renderItems(groupItems: readonly Tree.DefaultItem[]): React.ReactNode {
      return groupItems.map((item) => (
        <React.Fragment key={item.id}>
          {renderItem(item)}
          {item.children && renderItems(item.children)}
        </React.Fragment>
      ));
    }
    const { container } = await render(
      <Tree.Root
        items={Tree.createItems(groups, {
          getId: (item) => item.id,
          getLabel: (item) => item.label,
          getChildren: (item) => item.children,
        })}
        defaultExpandedItems={['documents']}
      >
        <Tree.List aria-label="Files">
          {groups.map((group) => (
            <Tree.Group key={group.label} items={group.items}>
              <Tree.GroupLabel>{group.label}</Tree.GroupLabel>
              {renderItems(group.items)}
            </Tree.Group>
          ))}
        </Tree.List>
      </Tree.Root>,
    );
    expect(screen.getByRole('group', { name: 'Files' })).toContainElement(
      screen.getByRole('treeitem', { name: 'Notes.txt' }),
    );

    await expectNoAxeViolations(container);
  });
});

describe.skipIf(isJSDOM)('Tree with ControlProvider axe checks', () => {
  const { render } = createRenderer();

  it('item controls that show text', async () => {
    const { container } = await render(
      <Tree.ControlProvider>
        <Tree.Root items={controlItems} multiple="opt-in" defaultExpandedItems={['documents']}>
          <Tree.List aria-label="Files">
            {(item) => (
              <Tree.Item itemId={item.id}>
                <Tree.Cell>
                  <Tree.Checkbox>
                    <Tree.CheckboxIndicator />
                  </Tree.Checkbox>
                  <Tree.ItemExpansionTrigger />
                  {item.label}
                  <Tree.CellInput aria-label={`Rename ${item.label}`} defaultValue={item.label} />
                  <Tree.CellButton aria-label={`Delete ${item.label}`}>Delete</Tree.CellButton>
                </Tree.Cell>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );
    expect(screen.getByRole('treegrid', { name: 'Files' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delete Resume.pdf' })).toHaveTextContent('Delete');

    await expectNoAxeViolations(container);
  });

  // The checkbox is hidden from assistive technology, so the row still owns only its cell.
  it('checkbox selection with the checkbox outside the cell', async () => {
    const { container } = await render(
      <Tree.ControlProvider>
        <Tree.Root
          items={controlItems}
          multiple="opt-in"
          defaultExpandedItems={['documents']}
          defaultSelectedItems={['resume']}
        >
          <Tree.List aria-label="Files">
            {(item) => (
              <Tree.Item itemId={item.id}>
                <Tree.Checkbox data-testid={`checkbox-${item.id}`}>
                  <Tree.CheckboxIndicator />
                </Tree.Checkbox>
                <Tree.Cell>
                  <Tree.ItemExpansionTrigger />
                  {item.label}
                  <Tree.CellButton aria-label={`Delete ${item.label}`}>Delete</Tree.CellButton>
                </Tree.Cell>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );
    expect(screen.getByRole('row', { name: 'Documents' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');

    await expectNoAxeViolations(container);
  });

  it('groups', async () => {
    const [documents, notes] = controlItems;
    const groups = [
      { label: 'Folders', items: [documents] },
      { label: 'Files', items: [notes] },
    ];
    function renderRows(groupItems: readonly Tree.DefaultItem[]): React.ReactNode {
      return groupItems.map((item) => (
        <React.Fragment key={item.id}>
          <Tree.Item itemId={item.id}>
            <Tree.Cell>
              <Tree.ItemExpansionTrigger />
              {item.label}
              <Tree.CellButton aria-label={`Delete ${item.label}`}>Delete</Tree.CellButton>
            </Tree.Cell>
          </Tree.Item>
          {item.children && renderRows(item.children)}
        </React.Fragment>
      ));
    }
    const { container } = await render(
      <Tree.ControlProvider>
        <Tree.Root
          items={Tree.createItems(groups, {
            getId: (item) => item.id,
            getLabel: (item) => item.label,
            getChildren: (item) => item.children,
          })}
          defaultExpandedItems={['documents']}
        >
          <Tree.List aria-label="Files">
            {groups.map((group) => (
              <Tree.Group key={group.label} items={group.items}>
                <Tree.GroupLabel>{group.label}</Tree.GroupLabel>
                {renderRows(group.items)}
              </Tree.Group>
            ))}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );
    expect(screen.getByRole('rowgroup', { name: 'Files' })).toContainElement(
      screen.getByRole('row', { name: 'Notes.txt' }),
    );

    await expectNoAxeViolations(container);
  });
});
