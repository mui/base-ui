import { describe, expect, it, vi } from 'vitest';
import { createRenderer } from '#test-utils';
import { TreeGrid } from '..';

const items: TreeGrid.DefaultItem[] = [{ id: 'music', label: 'Music' }];

describe('<TreeGrid.RowCheckboxIndicator />', () => {
  const { render } = createRenderer();

  it('throws outside TreeGrid.RowCheckbox', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      render(
        <TreeGrid.Root items={items}>
          <TreeGrid.Table>
            {(item) => (
              <TreeGrid.Row itemId={item.id}>
                <TreeGrid.Cell>
                  <TreeGrid.RowCheckboxIndicator />
                  {item.label}
                </TreeGrid.Cell>
              </TreeGrid.Row>
            )}
          </TreeGrid.Table>
        </TreeGrid.Root>,
      ),
    ).rejects.toThrow(
      /<TreeGrid\.RowCheckboxIndicator> is rendered outside <TreeGrid\.RowCheckbox>/,
    );
  });
});
