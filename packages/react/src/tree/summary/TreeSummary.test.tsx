import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';
import { FLAT_ITEMS, SingleRowTree, TestTree } from '../grid/utils/test-utils';
import type { Item } from '../grid/utils/test-utils';

const { render } = createRenderer();

const ITEMS: Tree.DefaultItem[] = [
  { value: 'documents', label: 'Documents' },
  { value: 'music', label: 'Music' },
];

describe('<Tree.Summary />', () => {
  it('renders a plain element in a tree without Tree.ActionProvider', async () => {
    await render(
      <Tree.Root items={ITEMS}>
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.Summary data-testid={`summary-${item.value}`}>{item.label}</Tree.Summary>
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

  it('renders the row header of its row with Tree.ActionProvider', async () => {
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

  describe('in a row without controls', () => {
    function ControlsTree(props: { controlsIn: string[]; summaryKey?: string }) {
      return (
        <Tree.ActionProvider>
          <Tree.Root items={FLAT_ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item value={item.value}>
                  <Tree.Summary key={props.summaryKey} data-testid={`summary-${item.value}`}>
                    {item.label}
                  </Tree.Summary>
                  {props.controlsIn.includes(item.value) && (
                    <React.Fragment>
                      <Tree.Action>
                        <button type="button">Edit</button>
                      </Tree.Action>
                      <Tree.Action>
                        <button type="button">Info</button>
                      </Tree.Action>
                    </React.Fragment>
                  )}
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>
      );
    }

    it('spans the columns of the rows that have controls', async () => {
      await render(<ControlsTree controlsIn={['documents']} />);

      const summary = screen.getByTestId('summary-music');
      expect(summary).toHaveAttribute('aria-colspan', '3');
      expect(summary).toHaveAttribute('data-spanning');
      expect(screen.getByTestId('summary-documents')).not.toHaveAttribute('aria-colspan');
      expect(screen.getByTestId('summary-documents')).not.toHaveAttribute('data-spanning');
    });

    it('does not span when no row has controls', async () => {
      await render(<ControlsTree controlsIn={[]} />);

      expect(screen.getByTestId('summary-music')).not.toHaveAttribute('aria-colspan');
      expect(screen.getByTestId('summary-music')).not.toHaveAttribute('data-spanning');
    });

    it('follows the controls the rows add and remove', async () => {
      const { setProps } = await render(<ControlsTree controlsIn={['documents']} />);
      const documents = screen.getByTestId('summary-documents');
      const music = screen.getByTestId('summary-music');
      expect(music).toHaveAttribute('aria-colspan', '3');

      await setProps({ controlsIn: ['documents', 'music'] });
      expect(music).not.toHaveAttribute('aria-colspan');

      await setProps({ controlsIn: ['music'] });
      expect(documents).toHaveAttribute('aria-colspan', '3');
      expect(music).not.toHaveAttribute('aria-colspan');
    });

    it('returns focus to its row with Home once it no longer spans the row', async () => {
      const { setProps } = await render(<ControlsTree controlsIn={['documents']} />);
      const row = screen.getByRole('row', { name: 'Music' });
      const summary = screen.getByTestId('summary-music');
      act(() => row.focus());
      fireEvent.keyDown(row, { key: 'ArrowRight' });
      expect(summary).toHaveFocus();

      await setProps({ controlsIn: [] });
      expect(summary).not.toHaveAttribute('aria-colspan');
      expect(summary).toHaveFocus();

      fireEvent.keyDown(summary, { key: 'Home' });
      expect(row).toHaveFocus();
    });

    it('spans the row once it mounts again in a row already mounted', async () => {
      const { setProps } = await render(<ControlsTree controlsIn={['documents']} summaryKey="a" />);
      expect(screen.getByTestId('summary-music')).toHaveAttribute('aria-colspan', '3');

      await setProps({ summaryKey: 'b' });
      expect(screen.getByTestId('summary-music')).toHaveAttribute('aria-colspan', '3');
    });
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
        <Tree.ActionProvider>
          <Tree.Root items={ITEMS}>
            <Tree.List aria-label="Files">
              {(item) => (
                <Tree.Item value={item.value}>
                  {Array.from({ length: item.value === 'music' ? summaries : 1 }, (_, index) => (
                    <Tree.Summary key={index}>{item.label}</Tree.Summary>
                  ))}
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(message));
    });

    it('does not warn about the summaries of a tree without Tree.ActionProvider', async () => {
      const warn = vi.spyOn(console, 'warn');
      await render(
        <Tree.Root items={ITEMS}>
          <Tree.List>{(item) => <Tree.Item value={item.value}>{item.label}</Tree.Item>}</Tree.List>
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
              <Tree.Item value={item.value}>
                <Tree.Summary>
                  {item.value === 'music' ? 'Songs' : ` ${item.label}  (3)`}
                </Tree.Summary>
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
