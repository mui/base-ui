import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

const ITEMS: Tree.DefaultItem[] = [
  { value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] },
  { value: 'b', label: 'B' },
];

describe('<Tree.ItemGroupIndicator />', () => {
  const { render } = createRenderer();

  function IndicatorTree() {
    return (
      <Tree.Root items={ITEMS}>
        <Tree.List>
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value}>
              <Tree.ItemGroupIndicator data-testid={`indicator-${item.value}`} />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    );
  }

  it('renders nothing for an item that cannot be expanded', async () => {
    await render(<IndicatorTree />);

    expect(screen.getByTestId('indicator-a')).toBeInTheDocument();
    expect(screen.queryByTestId('indicator-b')).toBe(null);
  });

  it('marks whether its item is expanded', async () => {
    await render(<IndicatorTree />);
    const indicator = screen.getByTestId('indicator-a');
    expect(indicator).toHaveAttribute('data-collapsed');
    expect(indicator).not.toHaveAttribute('data-expanded');

    const row = screen.getByRole('treeitem', { name: 'A' });
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'ArrowRight' });

    expect(indicator).toHaveAttribute('data-expanded');
    expect(indicator).not.toHaveAttribute('data-collapsed');
  });
});
