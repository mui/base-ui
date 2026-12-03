import { describe, it, expect } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY } from '../../internals/useInitialLiveRegionTextMutation';
import { Tree } from '..';

const ITEMS: Tree.DefaultItem[] = [
  { id: 'a', label: 'A', children: [{ id: 'a1', label: 'A1' }] },
  { id: 'b', label: 'B' },
];

function EmptyTree(props: { items: Tree.DefaultItem[] }) {
  return (
    <Tree.Root items={props.items}>
      <Tree.List>
        {(item: Tree.DefaultItem) => <Tree.Item itemId={item.id}>{item.label}</Tree.Item>}
      </Tree.List>
      <Tree.Empty data-testid="empty">Nothing here</Tree.Empty>
    </Tree.Root>
  );
}

describe('<Tree.Empty />', () => {
  const { render } = createRenderer();

  it('shows its children only while the tree has no items', async () => {
    const { rerender } = await render(<EmptyTree items={[]} />);
    expect(screen.getByTestId('empty')).toHaveTextContent('Nothing here');

    await rerender(<EmptyTree items={ITEMS} />);
    // The live region itself stays mounted — a `role="status"` added at the
    // moment it fills is not reliably announced — but it empties out.
    expect(screen.getByTestId('empty')).toBeEmptyDOMElement();
    expect(screen.getByTestId('empty')).toHaveAttribute('aria-live', 'polite');
  });

  describe('with fake timers', () => {
    const { render: renderWithClock, clock } = createRenderer();
    clock.withFakeTimers();

    it('marks the message it mounts with so that Safari announces it', async () => {
      await renderWithClock(<EmptyTree items={[]} />);
      expect(screen.getByTestId('empty').textContent).toBe('Nothing here⁠');

      clock.tick(INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY);
      expect(screen.getByTestId('empty').textContent).toBe('Nothing here');
    });
  });
});
