import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '.';
import type { TreeDefaultItem } from './store/types';

const { render } = createRenderer();

describe('Tree roles', () => {
  it('renders a tree of tree items', async () => {
    await render(
      <Tree.Root
        items={[
          { id: 'documents', label: 'Documents', children: [{ id: 'resume', label: 'Resume' }] },
          { id: 'music', label: 'Music' },
        ]}
      >
        <Tree.List aria-label="Files">
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.ItemExpansionTrigger />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByRole('tree', { name: 'Files' })).toBeInTheDocument();
    expect(screen.getAllByRole('treeitem')).toHaveLength(2);
    expect(screen.getByRole('treeitem', { name: 'Documents' })).toBeInTheDocument();
    expect(screen.queryByRole('treegrid')).toBeNull();
    expect(screen.queryByRole('row')).toBeNull();
  });
});

const renderSimpleItem = (item: TreeDefaultItem) => (
  <Tree.Item itemId={item.id}>
    <Tree.ItemExpansionTrigger />
    {item.label}
  </Tree.Item>
);

describe('nested tree ownership', () => {
  it.each([
    { target: 'row', getTarget: () => screen.getByText('inner') },
    { target: 'list', getTarget: () => screen.getByRole('tree', { name: 'Inner' }) },
  ])(
    'isolates a click on the $target of a nested tree from the enclosing row',
    async ({ getTarget }) => {
      const outerChange = vi.fn();
      await render(
        <Tree.Root items={[{ id: 'outer', label: 'outer' }]} onSelectedItemsChange={outerChange}>
          <Tree.List>
            {() => (
              <Tree.Item itemId="outer">
                outer
                <Tree.Root items={[{ id: 'inner', label: 'inner' }]}>
                  <Tree.List aria-label="Inner">{renderSimpleItem}</Tree.List>
                </Tree.Root>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );
      fireEvent.click(getTarget());
      expect(outerChange).not.toHaveBeenCalled();
    },
  );
});
