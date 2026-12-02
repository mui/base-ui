import { describe, expect, it, vi } from 'vitest';
import { createRenderer } from '#test-utils';
import { Tree } from '../..';

const items: Tree.DefaultItem[] = [{ id: 'music', label: 'Music' }];

describe('<Tree.RowCheckboxIndicator />', () => {
  const { render } = createRenderer();

  it('throws outside Tree.RowCheckbox', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      render(
        <Tree.ControlProvider>
          <Tree.Root items={items}>
            <Tree.List>
              {(item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Cell>
                    <Tree.RowCheckboxIndicator />
                    {item.label}
                  </Tree.Cell>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      ),
    ).rejects.toThrow(/<Tree\.RowCheckboxIndicator> is rendered outside <Tree\.RowCheckbox>/);
  });
});
