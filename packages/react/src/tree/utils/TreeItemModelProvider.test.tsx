import * as React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { screen, act } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

const { render } = createRenderer();

describe('TreeItemModelProvider', () => {
  it('skips unchanged models across parent renders and expansion, and renders changed models', async () => {
    const items = [
      { value: 'a', label: 'A', children: [{ value: 'child', label: 'Child' }] },
      { value: 'b', label: 'B' },
    ];
    const actionsRef = React.createRef<Tree.Root.Actions<Tree.DefaultItem>>();
    const renderItem = vi.fn((item: Tree.DefaultItem) => (
      <Tree.Item value={item.value}>{item.label}</Tree.Item>
    ));
    function App() {
      return (
        <Tree.Root defaultItems={items} actionsRef={actionsRef}>
          <Tree.List>{renderItem}</Tree.List>
        </Tree.Root>
      );
    }
    // Counts `renderItem` calls, which Strict Mode would double.
    const { rerender } = await render(<App />, { strict: false });
    renderItem.mockClear();
    await rerender(<App />);
    expect(renderItem).not.toHaveBeenCalled();
    act(() => actionsRef.current!.setItemExpansion('a', true));
    expect(renderItem.mock.calls.map(([item]) => item.value)).toEqual(['child']);
    renderItem.mockClear();
    act(() => {
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.update('b', { label: 'Renamed' }),
      );
    });
    expect(renderItem.mock.calls.map(([item]) => item.value)).toEqual(['b']);
    expect(screen.getByRole('treeitem', { name: 'Renamed' })).toBeVisible();
  });

  it.each([
    { name: 'Tree.List', virtualized: false },
    { name: 'Tree.useVisibleItems', virtualized: true },
  ])('omits deleted IDs from $name as soon as the parent removes them', async ({ virtualized }) => {
    function VisibleRows({ children }: { children: (id: string) => React.ReactNode }) {
      return <Tree.List>{Tree.useVisibleItems<string>().map(children)}</Tree.List>;
    }

    function Files({ files }: { files: Record<string, { name: string }> }) {
      const items = Tree.createItems(Object.keys(files), {
        getValue: (id) => id,
        getLabel: (id) => id,
      });
      const List = virtualized ? VisibleRows : Tree.List;
      return (
        <Tree.Root items={items}>
          <List>
            {(id: string) => (
              <Tree.Item key={id} value={id}>
                {files[id].name}
              </Tree.Item>
            )}
          </List>
        </Tree.Root>
      );
    }

    const remaining = { b: { name: 'B' } };
    const { rerender } = await render(<Files files={{ a: { name: 'A' }, ...remaining }} />);
    expect(screen.getByText('A')).toBeVisible();
    await rerender(<Files files={remaining} />);
    expect(screen.queryByText('A')).toBeNull();
    expect(screen.getByText('B')).toBeVisible();
  });

  it('updates rows when the render callback changes', async () => {
    const items = [{ value: 'a', label: 'A' }];
    const item = (label: string) =>
      function RenderItem() {
        return <Tree.Item value="a">{label}</Tree.Item>;
      };
    const { rerender } = await render(
      <Tree.Root items={items}>
        <Tree.List>{item('Before')}</Tree.List>
      </Tree.Root>,
    );
    await rerender(
      <Tree.Root items={items}>
        <Tree.List>{item('After')}</Tree.List>
      </Tree.Root>,
    );
    expect(screen.getByText('After')).toBeVisible();
    expect(screen.queryByText('Before')).toBeNull();
  });
});
