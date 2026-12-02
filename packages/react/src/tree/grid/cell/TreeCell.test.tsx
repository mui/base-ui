import { describe, expect, it, vi } from 'vitest';
import { createRenderer } from '#test-utils';
import { Tree } from '../..';

const { render } = createRenderer();

describe('<Tree.Cell />', () => {
  const items: Tree.DefaultItem[] = [
    { id: 'documents', label: 'Documents', children: [{ id: 'resume', label: 'Resume' }] },
    { id: 'music', label: 'Music' },
  ];

  it.each([
    { name: 'no cell', cells: 0, message: 'A <Tree.Item> renders no cell.' },
    { name: 'several cells', cells: 2, message: 'A <Tree.Item> renders 2 cells.' },
  ])('warns when a row renders $name', async ({ cells, message }) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Tree.ControlProvider>
        <Tree.Root items={items}>
          <Tree.List aria-label="Files">
            {(item) => (
              <Tree.Item itemId={item.id}>
                {Array.from({ length: item.id === 'music' ? cells : 1 }, (_, index) => (
                  <Tree.Cell key={index}>{item.label}</Tree.Cell>
                ))}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ControlProvider>,
    );

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(message));
  });
});
