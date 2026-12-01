import { describe, expect, it, vi } from 'vitest';
import { createRenderer } from '#test-utils';
import { TreeGrid } from '..';

const { render } = createRenderer();

describe('<TreeGrid.Cell />', () => {
  const items: TreeGrid.DefaultItem[] = [
    { id: 'documents', label: 'Documents', children: [{ id: 'resume', label: 'Resume' }] },
    { id: 'music', label: 'Music' },
  ];

  it.each([
    { name: 'no cell', cells: 0, message: 'A <TreeGrid.Row> renders no cell.' },
    { name: 'several cells', cells: 2, message: 'A <TreeGrid.Row> renders 2 cells.' },
  ])('warns when a row renders $name', async ({ cells, message }) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <TreeGrid.Root items={items}>
        <TreeGrid.Table aria-label="Files">
          {(item) => (
            <TreeGrid.Row itemId={item.id}>
              {Array.from({ length: item.id === 'music' ? cells : 1 }, (_, index) => (
                <TreeGrid.Cell key={index}>{item.label}</TreeGrid.Cell>
              ))}
            </TreeGrid.Row>
          )}
        </TreeGrid.Table>
      </TreeGrid.Root>,
    );

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(message));
  });
});
