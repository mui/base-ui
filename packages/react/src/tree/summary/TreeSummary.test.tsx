import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';
import { SingleRowTree, TestTree } from '../grid/utils/test-utils';

const { render } = createRenderer();

const ITEMS: Tree.DefaultItem[] = [
  { id: 'documents', label: 'Documents' },
  { id: 'music', label: 'Music' },
];

describe('<Tree.Summary />', () => {
  it('renders a plain element in a tree without Tree.ControlProvider', async () => {
    await render(
      <Tree.Root items={ITEMS}>
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.Summary data-testid={`summary-${item.id}`}>{item.label}</Tree.Summary>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByTestId('summary-music')).not.toHaveAttribute('role');
    expect(screen.getByRole('treeitem', { name: 'Music' })).toContainElement(
      screen.getByTestId('summary-music'),
    );
  });

  it('renders the row header of its row with Tree.ControlProvider', async () => {
    await render(<TestTree />);

    expect(screen.getByTestId('summary-music')).toHaveAttribute('role', 'rowheader');
    expect(screen.getByRole('rowheader', { name: /Music/ })).toBe(
      screen.getByTestId('summary-music'),
    );
  });

  it('is navigated as its row when the row has no controls', async () => {
    await render(<SingleRowTree>{null}</SingleRowTree>);

    const row = screen.getByTestId('row-documents');
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'ArrowRight' });

    expect(row).toHaveFocus();
    expect(screen.getByTestId('summary-documents')).not.toHaveAttribute('tabindex');
  });

  it('takes focus as a cell while the keyboard is on it, and gives it back to the row on a click', async () => {
    const { user } = await render(<TestTree />);

    const row = screen.getByTestId('row-music');
    const summary = screen.getByTestId('summary-music');
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(summary).toHaveFocus();
    expect(summary).toHaveAttribute('tabindex', '-1');

    await user.click(screen.getByTestId('row-documents'));
    expect(summary).not.toHaveAttribute('tabindex');

    await user.click(summary);
    expect(row).toHaveFocus();
  });

  it('stays focusable while focus leaves the page, so it gets focus back', async () => {
    await render(<TestTree />);

    const row = screen.getByTestId('row-music');
    const summary = screen.getByTestId('summary-music');
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(summary).toHaveFocus();

    // Switching windows blurs the page without focusing anything else in it.
    act(() => summary.blur());
    expect(summary).toHaveAttribute('tabindex', '-1');
    act(() => summary.focus());
    expect(summary).toHaveFocus();

    act(() => screen.getByTestId('edit-music').focus());
    expect(summary).not.toHaveAttribute('tabindex');
  });

  describe('warnings', () => {
    it.each([
      { name: 'no summary', summaries: 0, message: 'A <Tree.Item> renders no <Tree.Summary>.' },
      {
        name: 'several summaries',
        summaries: 2,
        message: 'A <Tree.Item> renders 2 <Tree.Summary> parts.',
      },
    ])('warns when a row renders $name', async ({ summaries, message }) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={ITEMS}>
            <Tree.List aria-label="Files">
              {(item) => (
                <Tree.Item itemId={item.id}>
                  {Array.from({ length: item.id === 'music' ? summaries : 1 }, (_, index) => (
                    <Tree.Summary key={index}>{item.label}</Tree.Summary>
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

    it('does not warn about the summaries of a tree without Tree.ControlProvider', async () => {
      const warn = vi.spyOn(console, 'warn');
      await render(
        <Tree.Root items={ITEMS}>
          <Tree.List>{(item) => <Tree.Item itemId={item.id}>{item.label}</Tree.Item>}</Tree.List>
        </Tree.Root>,
      );

      expect(screen.getAllByRole('treeitem')).toHaveLength(2);
      expect(warn).not.toHaveBeenCalled();
    });

    it('warns when it does not show the label of its item', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <Tree.Root items={ITEMS}>
          <Tree.List>
            {(item) => (
              <Tree.Item itemId={item.id}>
                <Tree.Summary>{item.id === 'music' ? 'Songs' : ` ${item.label}  (3)`}</Tree.Summary>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(
          'The <Tree.Summary> of the item "music" doesn\'t show its label "Music".',
        ),
      );
    });
  });
});
