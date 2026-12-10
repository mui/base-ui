import * as React from 'react';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM } from '#test-utils';
import { Tree } from '.';

const items: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume.pdf' },
      {
        value: 'invoices',
        label: 'Invoices',
        children: [{ value: 'q1', label: 'Invoice Q1.pdf' }],
      },
    ],
  },
  { value: 'photos', label: 'Photos', children: [{ value: 'sunset', label: 'Sunset.jpg' }] },
  { value: 'notes', label: 'Notes.txt' },
];

const ROW_STYLE: React.CSSProperties = {
  height: 28,
  boxSizing: 'border-box',
  display: 'flex',
  alignItems: 'center',
};

function renderItem(item: Tree.DefaultItem) {
  return (
    <Tree.Item value={item.value} style={ROW_STYLE}>
      <Tree.ItemExpansionTrigger />
      {item.label}
    </Tree.Item>
  );
}

function renderCheckboxItem(item: Tree.DefaultItem) {
  return (
    <Tree.Item value={item.value}>
      <Tree.Checkbox data-testid={`checkbox-${item.value}`}>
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
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume.pdf' },
      {
        value: 'invoices',
        label: 'Invoices',
        children: [{ value: 'q1', label: 'Invoice Q1.pdf' }],
      },
    ],
  },
  { value: 'notes', label: 'Notes.txt' },
];

function formatViolation(violation: axe.Result) {
  const targets = violation.nodes.map((node) => node.target.join(' ')).join(', ');
  return `${violation.id}: ${violation.help} (${targets})`;
}

async function expectNoAxeViolations(container: HTMLElement) {
  // The focus guards around a tree grid are tabbable but hidden from assistive technology, as
  // in Base UI popups: they pass focus on as soon as they get it, which axe can't tell.
  const results = await axe.run(
    { include: [container], exclude: [['[data-base-ui-focus-guard]']] },
    { resultTypes: ['violations'] },
  );
  expect(results.violations.map(formatViolation)).toEqual([]);
}

// Each test checks that the tree reached the state under test before running axe on it.
describe.skipIf(isJSDOM)('Tree axe checks', () => {
  const { render } = createRenderer();

  it('default', async () => {
    const { container } = await render(
      <Tree.Root items={items} defaultExpandedValue={['documents']} defaultSelectedValue="resume">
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
        defaultExpandedValue={['documents']}
        defaultSelectedValue={['resume']}
      >
        <Tree.List aria-label="Files">{renderCheckboxItem}</Tree.List>
      </Tree.Root>,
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

  it('groups', async () => {
    const [documents, photos, notes] = items;
    const groups = [
      { label: 'Folders', items: [documents, photos] },
      { label: 'Files', items: [notes] },
    ];
    function renderItems(groupItems: readonly Tree.DefaultItem[]): React.ReactNode {
      return groupItems.map((item) => (
        <React.Fragment key={item.value}>
          {renderItem(item)}
          {item.children && renderItems(item.children)}
        </React.Fragment>
      ));
    }
    const { container } = await render(
      <Tree.Root
        items={Tree.createItems(groups, {
          getValue: (item) => item.value,
          getLabel: (item) => item.label,
          getChildren: (item) => item.children,
        })}
        defaultExpandedValue={['documents']}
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

describe.skipIf(isJSDOM)('Tree with ActionProvider axe checks', () => {
  const { render } = createRenderer();

  // A row owns only its cells: the checkbox outside them is hidden from assistive technology.
  it('summaries, links and controls', async () => {
    const { container } = await render(
      <Tree.ActionProvider>
        <Tree.Root
          items={controlItems}
          multiple="opt-in"
          defaultExpandedValue={['documents']}
          defaultSelectedValue={['resume']}
        >
          <Tree.List aria-label="Files">
            {(item) => (
              <Tree.Item value={item.value}>
                <Tree.Checkbox data-testid={`checkbox-${item.value}`}>
                  <Tree.CheckboxIndicator />
                </Tree.Checkbox>
                <Tree.Summary>
                  <Tree.ItemExpansionTrigger />
                  <Tree.LinkAction href={`#${item.value}`} active={item.value === 'resume'}>
                    {item.label}
                  </Tree.LinkAction>
                </Tree.Summary>
                <Tree.Action>
                  <input aria-label={`Rename ${item.label}`} defaultValue={item.label} />
                </Tree.Action>
                <Tree.Action>
                  <button type="button" aria-label={`Delete ${item.label}`}>
                    Delete
                  </button>
                </Tree.Action>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );
    const row = screen.getByRole('row', { name: 'Documents' });
    expect(row).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('data-indeterminate');
    expect(screen.getByRole('link', { name: 'Resume.pdf' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(
      Array.from(row.children, (child) => child.getAttribute('role') ?? child.ariaHidden),
    ).toEqual(['true', 'rowheader', 'gridcell', 'gridcell']);

    await expectNoAxeViolations(container);
  });

  it('a row with a summary only', async () => {
    const { container } = await render(
      <Tree.ActionProvider>
        <Tree.Root items={controlItems} defaultExpandedValue={['documents']}>
          <Tree.List aria-label="Files">
            {(item) => (
              <Tree.Item value={item.value}>
                <Tree.Summary>
                  <Tree.ItemExpansionTrigger />
                  {item.label}
                </Tree.Summary>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );
    expect(screen.getByRole('rowheader', { name: /Notes\.txt/ })).toBeVisible();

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
        <React.Fragment key={item.value}>
          <Tree.Item value={item.value}>
            <Tree.Summary>
              <Tree.ItemExpansionTrigger />
              {item.label}
            </Tree.Summary>
            <Tree.Action>
              <button type="button" aria-label={`Delete ${item.label}`}>
                Delete
              </button>
            </Tree.Action>
          </Tree.Item>
          {item.children && renderRows(item.children)}
        </React.Fragment>
      ));
    }
    const { container } = await render(
      <Tree.ActionProvider>
        <Tree.Root
          items={Tree.createItems(groups, {
            getValue: (item) => item.value,
            getLabel: (item) => item.label,
            getChildren: (item) => item.children,
          })}
          defaultExpandedValue={['documents']}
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
      </Tree.ActionProvider>,
    );
    expect(screen.getByRole('rowgroup', { name: 'Files' })).toContainElement(
      screen.getByRole('row', { name: 'Notes.txt' }),
    );
    expect(screen.getByRole('rowheader', { name: 'Files' })).toHaveAttribute('aria-colspan', '2');

    await expectNoAxeViolations(container);
  });
});
