import { describe, it, expect } from 'vitest';
import { screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY } from '../../internals/useInitialLiveRegionTextMutation';
import { Tree } from '..';

const ITEMS: Tree.DefaultItem[] = [
  { value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] },
  { value: 'b', label: 'B' },
];

function EmptyTree(props: { items: Tree.DefaultItem[] }) {
  return (
    <Tree.Root items={props.items}>
      <Tree.List>
        {(item: Tree.DefaultItem) => <Tree.Item value={item.value}>{item.label}</Tree.Item>}
      </Tree.List>
      <Tree.Empty data-testid="empty">Nothing here</Tree.Empty>
    </Tree.Root>
  );
}

/** A tree whose list has a description of its own, and an optional filter. */
function DescribedTree(props: { items: Tree.DefaultItem[]; describedBy?: string; query?: string }) {
  const tree = (
    <Tree.Root items={props.items}>
      <span id="hint">Press Tab to reach the controls</span>
      <Tree.List aria-label="Files" aria-describedby={props.describedBy}>
        {(item: Tree.DefaultItem) => <Tree.Item value={item.value}>{item.label}</Tree.Item>}
      </Tree.List>
      <Tree.Empty data-testid="empty">Nothing here</Tree.Empty>
    </Tree.Root>
  );
  return props.query === undefined ? (
    tree
  ) : (
    <Tree.FilterProvider value={props.query} mode="collapse-non-matches">
      {tree}
    </Tree.FilterProvider>
  );
}

describe('<Tree.Empty />', () => {
  const { render } = createRenderer();

  describe('description of the list', () => {
    it('describes the list with its message while the tree is empty', async () => {
      const { rerender } = await render(<DescribedTree items={ITEMS} />);
      const list = screen.getByRole('tree');
      expect(list).not.toHaveAttribute('aria-describedby');

      await rerender(<DescribedTree items={[]} />);
      expect(list).toHaveAccessibleDescription('Nothing here');

      await rerender(<DescribedTree items={ITEMS} />);
      expect(list).not.toHaveAttribute('aria-describedby');
    });

    it('describes a list that starts empty with an element inside it that has no status role', async () => {
      await render(<DescribedTree items={[]} />);
      const describedBy = screen.getByRole('tree').getAttribute('aria-describedby');
      const message = document.getElementById(describedBy ?? '');
      expect(screen.getByTestId('empty')).toContainElement(message);
      // Firefox drops a description taken from an element with the status role.
      expect(message).not.toHaveAttribute('role');
      expect(message).toHaveTextContent('Nothing here');
    });

    it('adds its message after the description the list is given', async () => {
      const { rerender } = await render(<DescribedTree items={ITEMS} describedBy="hint" />);
      const list = screen.getByRole('tree');
      expect(list).toHaveAttribute('aria-describedby', 'hint');

      await rerender(<DescribedTree items={[]} describedBy="hint" />);
      expect(list.getAttribute('aria-describedby')).toMatch(/^hint \S+$/);
      expect(list).toHaveAccessibleDescription('Press Tab to reach the controls Nothing here');
    });

    it('describes the list when nothing matches, even while rows that do not match stay', async () => {
      const { rerender } = await render(<DescribedTree items={ITEMS} query="" />);
      const list = screen.getByRole('tree');
      expect(list).not.toHaveAttribute('aria-describedby');

      await rerender(<DescribedTree items={ITEMS} query="missing" />);
      expect(screen.getByRole('treeitem', { name: 'B' })).toBeVisible();
      expect(list).toHaveAccessibleDescription('Nothing here');
    });
  });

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
