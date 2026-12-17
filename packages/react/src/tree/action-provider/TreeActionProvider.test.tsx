import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { activeElement } from '@base-ui/utils/shadowDom';
import { createRenderer, isJSDOM, waitSingleFrame } from '#test-utils';
import { Combobox } from '../../combobox';
import { Dialog } from '../../dialog';
import { DirectionProvider } from '../../direction-provider';
import { Menu } from '../../menu';
import { Popover } from '../../popover';
import { Select } from '../../select';
import { Switch } from '../../switch';
import { Tree } from '..';
import type { TreeDefaultItem } from '../store/types';
import { FLAT_ITEMS, ITEMS, SingleRowTree, TestTree } from '../grid/utils/test-utils';
import type { Item } from '../grid/utils/test-utils';

const { render } = createRenderer();

type User = Awaited<ReturnType<typeof render>>['user'];

function press(element: Element, key: string, options?: object) {
  fireEvent.keyDown(element, { key, ...options });
}

describe('<Tree.ActionProvider />', () => {
  describe('with Tree.FilterProvider', () => {
    const items: Tree.DefaultItem[] = [
      { value: 'documents', label: 'Documents' },
      { value: 'music', label: 'Music' },
    ];
    const list = (
      <Tree.List aria-label="Files">
        {(item: Tree.DefaultItem) => (
          <Tree.Item value={item.value}>
            <Tree.Summary>{item.label}</Tree.Summary>
          </Tree.Item>
        )}
      </Tree.List>
    );

    // The shared `describeTree` suites cover a Tree.FilterProvider around Tree.ActionProvider.
    it('filters the rows of a treegrid with Tree.FilterProvider inside it', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.FilterProvider defaultValue="mus">
            <Tree.Root items={items}>{list}</Tree.Root>
          </Tree.FilterProvider>
        </Tree.ActionProvider>,
      );

      expect(screen.getByRole('treegrid', { name: 'Files' })).toBeInTheDocument();
      expect(screen.getAllByRole('row').map((row) => row.dataset.itemValue)).toEqual(['music']);
    });
  });

  describe('roles and names', () => {
    it('renders a treegrid whose rows hold a row header and a cell per control', async () => {
      await render(<TestTree />);

      expect(screen.getByRole('treegrid', { name: 'Files' })).toBeInTheDocument();
      expect(screen.queryByRole('treeitem')).toBeNull();
      const row = screen.getByRole('row', { name: 'Documents' });
      // The checkbox is hidden from assistive technology, so the row owns only its cells.
      expect(
        Array.from(row.children, (child) => child.getAttribute('role') ?? child.ariaHidden),
      ).toEqual(['true', 'rowheader', 'gridcell', 'gridcell']);
      // The cells take their name from their content (label in name). A header with an
      // expansion trigger includes the trigger's name, as in "Expand Documents".
      expect(screen.getByTestId('summary-music')).toHaveAccessibleName('Music');
      expect(screen.getAllByRole('gridcell', { name: 'Edit' })).toHaveLength(2);
      // The columns are always rendered, so they need no column metadata.
      expect(screen.getAllByRole('gridcell')[0]).not.toHaveAttribute('aria-colindex');
    });

    it('names the expansion trigger by its action and keeps it out of the tab order', async () => {
      await render(<TestTree />);

      // Without the item's name, which the row header already includes.
      const trigger = screen.getByRole('button', { name: 'Expand' });
      expect(trigger).toHaveAttribute('tabindex', '-1');
      // VoiceOver would read an `aria-label` on the row header, then its content.
      expect(screen.getByTestId('summary-documents')).not.toHaveAttribute('aria-label');

      fireEvent.click(trigger);

      expect(trigger).toHaveAccessibleName('Collapse');
      // The row carries the state; the trigger's label already names the action.
      expect(trigger).not.toHaveAttribute('aria-expanded');
      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-expanded', 'true');
    });

    it('lets aria-label replace the name of the expansion trigger', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={ITEMS}>
            <Tree.List aria-label="Files">
              {(item) => (
                <Tree.Item value={item.value}>
                  <Tree.Summary>
                    <Tree.ItemExpansionTrigger
                      render={(props, state) => (
                        <button
                          {...props}
                          aria-label={`${state.expanded ? 'Réduire' : 'Développer'} ${item.label}`}
                        />
                      )}
                    />
                    {item.label}
                  </Tree.Summary>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      const trigger = screen.getByRole('button', { name: 'Développer Documents' });

      fireEvent.click(trigger);
      expect(trigger).toHaveAccessibleName('Réduire Documents');
    });

    it('updates the row name when an item label changes', async () => {
      function Example({ label }: { label: string }) {
        return (
          <Tree.ActionProvider>
            <Tree.Root items={[{ value: 'documents', label }]}>
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item value={item.value}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
        );
      }

      const { rerender } = await render(<Example label="Documents" />);
      expect(screen.getByRole('row')).toHaveAccessibleName('Documents');

      await rerender(<Example label="Docs" />);
      expect(screen.getByRole('row')).toHaveAccessibleName('Docs');
    });
  });

  describe('highlight reason', () => {
    it('reports pointer focus on an item control with the pointer reason', async () => {
      const onItemHighlighted = vi.fn();
      await render(<TestTree onItemHighlighted={onItemHighlighted} />);

      const documents = screen.getByTestId('row-documents');
      const musicEdit = screen.getByTestId('edit-music');
      act(() => documents.focus());
      onItemHighlighted.mockClear();

      fireEvent.mouseDown(musicEdit);
      act(() => musicEdit.focus());

      expect(onItemHighlighted).toHaveBeenCalledWith(
        'music',
        expect.objectContaining({ reason: 'pointer' }),
      );
    });

    it('does not leak a pointer reason after pointer focus returns to the same row', async () => {
      const onItemHighlighted = vi.fn();
      await render(
        <TestTree onItemHighlighted={onItemHighlighted} defaultExpandedValue={['documents']} />,
      );

      const edit = screen.getByTestId('edit-documents');
      const trigger = screen.getByRole('button', { name: 'Collapse' });
      act(() => edit.focus());
      onItemHighlighted.mockClear();

      fireEvent.mouseDown(trigger);
      act(() => screen.getByTestId('row-documents').focus());
      press(screen.getByTestId('row-documents'), 'ArrowDown');

      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        'resume',
        expect.objectContaining({ reason: 'keyboard' }),
      );
    });

    it('clears the pointer focus reason when a nested control does not take focus', async () => {
      vi.useFakeTimers();
      const onItemHighlighted = vi.fn();

      try {
        await render(
          <Tree.ActionProvider>
            <Tree.Root items={ITEMS} onItemHighlighted={onItemHighlighted}>
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`reason-row-${item.value}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Action>
                      <button type="button" disabled data-testid={`disabled-${item.value}`}>
                        Disabled action
                      </button>
                    </Tree.Action>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>,
        );

        act(() => screen.getByTestId('reason-row-documents').focus());
        onItemHighlighted.mockClear();
        fireEvent.mouseDown(screen.getByTestId('disabled-documents'));
        act(() => vi.runAllTimers());
        act(() => screen.getByTestId('reason-row-music').focus());

        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          'music',
          expect.objectContaining({ reason: 'none' }),
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('keyboard navigation', () => {
    it('prevents native scrolling at the last row from a control', async () => {
      await render(<TestTree />);

      const lastAction = screen.getByTestId('action-music');
      act(() => lastAction.focus());
      expect(fireEvent.keyDown(lastAction, { key: 'ArrowDown' })).toBe(false);
      expect(lastAction).toHaveFocus();
    });

    it('expands, then moves through the cells without wrapping', async () => {
      await render(<TestTree />);

      const row = screen.getByTestId('row-documents');
      const summary = screen.getByTestId('summary-documents');
      const edit = screen.getByTestId('edit-documents');
      const action = screen.getByTestId('action-documents');

      act(() => row.focus());
      press(row, 'ArrowRight');
      expect(row).toHaveAttribute('aria-expanded', 'true');
      expect(row).toHaveFocus();

      press(row, 'ArrowRight');
      expect(summary).toHaveFocus();

      press(summary, 'ArrowRight');
      expect(edit).toHaveFocus();

      press(edit, 'ArrowRight');
      expect(action).toHaveFocus();

      expect(fireEvent.keyDown(action, { key: 'ArrowRight' })).toBe(false);
      expect(action).toHaveFocus();

      press(action, 'ArrowLeft');
      expect(edit).toHaveFocus();

      press(edit, 'ArrowLeft');
      expect(summary).toHaveFocus();

      press(summary, 'ArrowLeft');
      expect(row).toHaveFocus();

      press(row, 'ArrowLeft');
      expect(row).toHaveAttribute('aria-expanded', 'false');
      expect(row).toHaveFocus();
    });

    it('does not enter the cells with the backward arrow on a root row', async () => {
      await render(<TestTree />);

      const row = screen.getByTestId('row-music');
      act(() => row.focus());
      press(row, 'ArrowLeft');

      expect(row).toHaveFocus();
    });

    it('leaves modified horizontal arrows untouched', async () => {
      await render(<TestTree />);

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      expect(fireEvent.keyDown(row, { key: 'ArrowRight', ctrlKey: true })).toBe(true);
      expect(row).toHaveAttribute('aria-expanded', 'false');
      expect(row).toHaveFocus();

      const edit = screen.getByTestId('edit-documents');
      act(() => edit.focus());
      expect(fireEvent.keyDown(edit, { key: 'ArrowRight', metaKey: true })).toBe(true);
      expect(fireEvent.keyDown(edit, { key: 'ArrowLeft', altKey: true })).toBe(true);
      expect(fireEvent.keyDown(edit, { key: 'ArrowDown', shiftKey: true })).toBe(true);
      expect(edit).toHaveFocus();
    });

    it.each([
      { name: 'a control', path: ['summary-music', 'edit-music', 'action-music'] },
      { name: 'a row header', path: ['summary-music'] },
    ])('moves to the same column of another row from $name', async ({ path }) => {
      await render(<TestTree />);

      let current = screen.getByTestId('row-music');
      act(() => current.focus());
      for (const testId of path) {
        press(current, 'ArrowRight');
        current = screen.getByTestId(testId);
        expect(current).toHaveFocus();
      }
      const above = screen.getByTestId(path.at(-1)!.replace('music', 'documents'));

      press(current, 'ArrowUp');
      expect(above).toHaveFocus();

      press(above, 'ArrowDown');
      expect(current).toHaveFocus();
    });

    it('moves the selection with the cell to another row with multiple="opt-in"', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={FLAT_ITEMS} multiple="opt-in">
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Action>
                    <button type="button" data-testid={`edit-${item.value}`}>
                      Edit
                    </button>
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      const edit = screen.getByTestId('edit-documents');
      act(() => edit.focus());
      expect(screen.getByTestId('row-music')).toHaveAttribute('aria-selected', 'false');
      press(edit, 'ArrowDown');

      expect(screen.getByTestId('edit-music')).toHaveFocus();
      expect(screen.getByTestId('row-music')).toHaveAttribute('aria-selected', 'true');
    });

    it('ends the typeahead search when it moves to another row in the column', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={FLAT_ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                  <Tree.Summary data-testid={`summary-${item.value}`}>{item.label}</Tree.Summary>
                  <Tree.Action>
                    <button type="button">Edit</button>
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      // Typing starts a search, which a Space typed next continues instead of selecting.
      press(row, 'm');
      expect(screen.getByTestId('row-music')).toHaveFocus();
      press(screen.getByTestId('row-music'), 'ArrowRight');
      expect(screen.getByTestId('summary-music')).toHaveFocus();

      press(screen.getByTestId('summary-music'), 'ArrowUp');
      expect(screen.getByTestId('summary-documents')).toHaveFocus();

      press(screen.getByTestId('summary-documents'), ' ');
      expect(row).toHaveAttribute('aria-selected', 'true');
    });

    describe('in rows with different cells', () => {
      const items: Item[] = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
        { value: 'c', label: 'C', disabled: true },
        { value: 'd', label: 'D' },
      ];
      // A has 2 controls, B 1, C 2 but is disabled, D 2, of which the first can't take focus.
      function ColumnTree(props: { itemFocusableWhenDisabled?: boolean }) {
        return (
          <Tree.ActionProvider>
            <Tree.Root items={items} itemFocusableWhenDisabled={props.itemFocusableWhenDisabled}>
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                    <Tree.Summary data-testid={`summary-${item.value}`}>{item.label}</Tree.Summary>
                    <Tree.Action data-testid={`first-cell-${item.value}`}>
                      <button
                        type="button"
                        disabled={item.value === 'd'}
                        data-testid={`first-${item.value}`}
                      >
                        First
                      </button>
                    </Tree.Action>
                    {item.value === 'b' ? null : (
                      <Tree.Action>
                        <button type="button" data-testid={`second-${item.value}`}>
                          Second
                        </button>
                      </Tree.Action>
                    )}
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
        );
      }

      it('moves to the row when the next row has no cell in the column', async () => {
        await render(<ColumnTree />);

        const second = screen.getByTestId('second-a');
        act(() => second.focus());
        press(second, 'ArrowDown');

        expect(screen.getByTestId('row-b')).toHaveFocus();
      });

      it('skips the rows of disabled items that cannot be focused', async () => {
        await render(<ColumnTree itemFocusableWhenDisabled={false} />);

        const second = screen.getByTestId('second-a');
        act(() => second.focus());
        press(second, 'End', { ctrlKey: true });
        expect(screen.getByTestId('second-d')).toHaveFocus();

        const first = screen.getByTestId('first-b');
        act(() => first.focus());
        press(first, 'ArrowDown');
        // C is disabled, so the column move lands on D, whose control is disabled: its cell.
        expect(screen.getByTestId('first-cell-d')).toHaveFocus();
      });

      it('moves to the same column of a disabled item that can be focused', async () => {
        await render(<ColumnTree />);

        const first = screen.getByTestId('first-b');
        act(() => first.focus());
        press(first, 'ArrowDown');

        expect(screen.getByTestId('first-c')).toHaveFocus();
      });

      it('moves to the same column of the first and last rows with Ctrl+Home and Ctrl+End', async () => {
        await render(<ColumnTree />);

        const summary = screen.getByTestId('summary-b');
        const row = screen.getByTestId('row-b');
        act(() => row.focus());
        press(row, 'ArrowRight');
        expect(summary).toHaveFocus();
        // Shift leaves them to the browser.
        expect(fireEvent.keyDown(summary, { key: 'End', ctrlKey: true, shiftKey: true })).toBe(
          true,
        );
        expect(summary).toHaveFocus();

        press(summary, 'End', { ctrlKey: true });
        const last = screen.getByTestId('summary-d');
        expect(last).toHaveFocus();

        press(last, 'Home', { metaKey: true });
        expect(screen.getByTestId('summary-a')).toHaveFocus();
      });

      it('moves to the first and last cell of the row with Home and End', async () => {
        await render(<ColumnTree />);

        const second = screen.getByTestId('second-a');
        act(() => second.focus());
        press(second, 'Home');
        const summary = screen.getByTestId('summary-a');
        expect(summary).toHaveFocus();

        press(summary, 'End');
        expect(second).toHaveFocus();
      });
    });

    describe('across a row without controls', () => {
      const items: Item[] = [
        { value: 'a', label: 'A' },
        { value: 'b', label: 'B' },
        { value: 'c', label: 'C' },
      ];
      // B has no controls, so its summary spans the columns of the controls of A and C.
      function SpanningTree() {
        return (
          <Tree.ActionProvider>
            <Tree.Root items={items}>
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                    <Tree.Summary data-testid={`summary-${item.value}`}>{item.label}</Tree.Summary>
                    {item.value === 'b' ? null : (
                      <React.Fragment>
                        <Tree.Action>
                          <button type="button" data-testid={`first-${item.value}`}>
                            First
                          </button>
                        </Tree.Action>
                        <Tree.Action>
                          <button type="button" data-testid={`second-${item.value}`}>
                            Second
                          </button>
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

      it('enters the summary that spans the row with Arrow Right', async () => {
        await render(<SpanningTree />);

        const row = screen.getByTestId('row-b');
        act(() => row.focus());
        press(row, 'ArrowRight');

        expect(screen.getByTestId('summary-b')).toHaveFocus();
      });

      it('moves through the summary that spans the row, then on in the column it came from', async () => {
        await render(<SpanningTree />);

        const second = screen.getByTestId('second-a');
        const summary = screen.getByTestId('summary-b');
        act(() => second.focus());
        press(second, 'ArrowDown');
        expect(summary).toHaveFocus();

        press(summary, 'ArrowDown');
        expect(screen.getByTestId('second-c')).toHaveFocus();

        press(screen.getByTestId('second-c'), 'ArrowUp');
        expect(summary).toHaveFocus();
        press(summary, 'ArrowUp');
        expect(second).toHaveFocus();
      });

      it('moves in the column of the summary once focus left it and came back', async () => {
        await render(<SpanningTree />);

        const second = screen.getByTestId('second-a');
        const summary = screen.getByTestId('summary-b');
        const row = screen.getByTestId('row-b');
        act(() => second.focus());
        press(second, 'ArrowDown');
        expect(summary).toHaveFocus();

        press(summary, 'ArrowLeft');
        expect(row).toHaveFocus();
        press(row, 'ArrowRight');
        expect(summary).toHaveFocus();

        press(summary, 'ArrowDown');
        expect(screen.getByTestId('summary-c')).toHaveFocus();
      });
    });

    it('keeps typeahead and selection on the row from a control', async () => {
      await render(<TestTree />);

      const action = screen.getByTestId('action-documents');
      act(() => action.focus());
      expect(fireEvent.keyDown(action, { key: 'm' })).toBe(true);
      expect(fireEvent.keyDown(action, { key: ' ' })).toBe(true);

      expect(action).toHaveFocus();
      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-selected', 'false');
    });

    it.each([
      { name: 'Space selects', key: ' ', expanded: 'true', selected: 'true' },
      { name: 'Enter collapses', key: 'Enter', expanded: 'false', selected: 'false' },
    ])('acts on the row from a row header: $name it', async ({ key, expanded, selected }) => {
      await render(<TestTree />);

      const row = screen.getByTestId('row-documents');
      const summary = screen.getByTestId('summary-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      press(row, 'ArrowRight');
      expect(summary).toHaveFocus();
      expect(row).toHaveAttribute('aria-expanded', 'true');
      expect(row).toHaveAttribute('aria-selected', 'false');

      expect(fireEvent.keyDown(summary, { key })).toBe(false);

      expect(row).toHaveAttribute('aria-expanded', expanded);
      expect(row).toHaveAttribute('aria-selected', selected);
    });

    it('leaves Shift+Space on a row header to the browser', async () => {
      await render(<TestTree />);

      const row = screen.getByTestId('row-music');
      const summary = screen.getByTestId('summary-music');
      act(() => row.focus());
      press(row, 'ArrowRight');
      expect(summary).toHaveFocus();

      expect(fireEvent.keyDown(summary, { key: ' ', shiftKey: true })).toBe(true);
      expect(row).toHaveAttribute('aria-selected', 'false');

      // Without Shift, it selects the row.
      press(summary, ' ');
      expect(row).toHaveAttribute('aria-selected', 'true');
    });

    it('keeps an enclosing dialog open when Escape returns to the row', async () => {
      const onOpenChange = vi.fn();
      await render(
        <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
          <Dialog.Portal>
            <Dialog.Popup>
              <SingleRowTree>
                <Tree.Action>
                  <button type="button" data-testid="action">
                    Action
                  </button>
                </Tree.Action>
              </SingleRowTree>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      const row = screen.getByTestId('row-documents');
      const action = screen.getByTestId('action');
      act(() => action.focus());
      expect(action).toHaveFocus();
      expect(fireEvent.keyDown(action, { key: 'Escape' })).toBe(false);
      expect(row).toHaveFocus();
      expect(onOpenChange).not.toHaveBeenCalled();

      // Escape on the row is left to the dialog.
      press(row, 'Escape');
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
    });

    it.skipIf(isJSDOM)(
      'lets Escape clear a search field before leaving its cell or dismissing a dialog',
      async () => {
        const { userEvent: browserUser } = await import('vitest/browser');
        await render(
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup>
                <SingleRowTree>
                  <Tree.Action>
                    <input type="search" defaultValue="query" />
                  </Tree.Action>
                </SingleRowTree>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>,
        );
        const input = screen.getByRole('searchbox');
        act(() => input.focus());
        expect(input).toHaveValue('query');
        await act(async () => browserUser.keyboard('{Escape}'));
        expect(input).toHaveFocus();
        expect(input).toHaveValue('');
        await act(async () => browserUser.keyboard('{Escape}'));
        expect(screen.getByTestId('row-documents')).toHaveFocus();
      },
    );

    it('leaves Escape to a control that handles it', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action>
            <button
              type="button"
              data-testid="action"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                }
              }}
            >
              Close
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const action = screen.getByTestId('action');
      act(() => action.focus());
      press(action, 'Escape');

      expect(action).toHaveFocus();
    });

    it('leaves the keys to the other elements of a cell', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action>
            <input aria-label="Name" />
            <button type="button" tabIndex={-1} data-testid="clear">
              Clear
            </button>
          </Tree.Action>
          <Tree.Action>
            <button type="button">Action</button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const clear = screen.getByTestId('clear');
      act(() => clear.focus());
      for (const key of ['ArrowRight', 'ArrowDown', 'End', 'Escape']) {
        press(clear, key);
        expect(clear).toHaveFocus();
      }
    });

    it('enters a radio group at its checked radio', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <SingleRowTree>
          <Tree.Action>
            <input type="radio" name="size" aria-label="Small" />
            <input type="radio" name="size" aria-label="Large" defaultChecked />
          </Tree.Action>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      press(screen.getByTestId('summary-documents'), 'ArrowRight');

      expect(screen.getByRole('radio', { name: 'Large' })).toHaveFocus();
      await waitSingleFrame();
      // The group is a single control.
      expect(warn).not.toHaveBeenCalled();
    });

    it('focuses the cell of a control that cannot take focus, and skips hidden cells', async () => {
      // The control hidden from assistive technology isn't one.
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <SingleRowTree>
          <Tree.Action data-testid="disabled-cell">
            <fieldset disabled>
              <button type="button">Disabled</button>
            </fieldset>
          </Tree.Action>
          <Tree.Action hidden>
            <button type="button">Hidden</button>
          </Tree.Action>
          <Tree.Action data-testid="aria-hidden-cell">
            <span aria-hidden="true">
              <button type="button">ARIA hidden</button>
            </span>
          </Tree.Action>
          <Tree.Action>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      let current = row;
      for (const testId of ['summary-documents', 'disabled-cell', 'aria-hidden-cell', 'action']) {
        press(current, 'ArrowRight');
        current = screen.getByTestId(testId);
        expect(current).toHaveFocus();
      }
      await waitSingleFrame();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('A <Tree.Action> holds no element that can take focus.'),
      );
    });

    it('reaches a visible control inside a hidden cell', async () => {
      await render(
        <SingleRowTree>
          <Tree.Action style={{ visibility: 'hidden' }}>
            <button type="button" style={{ visibility: 'visible' }} data-testid="visible">
              Visible
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      press(screen.getByTestId('summary-documents'), 'ArrowRight');

      expect(screen.getByTestId('visible')).toHaveFocus();
    });

    it('skips a cell inside a hidden wrapper', async () => {
      await render(
        <SingleRowTree>
          <div hidden>
            <Tree.Action>
              <button type="button">Hidden</button>
            </Tree.Action>
          </div>
          <Tree.Action>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      press(screen.getByTestId('summary-documents'), 'ArrowRight');

      expect(screen.getByTestId('action')).toHaveFocus();
    });

    it('follows slot assignment to order cells in a shadow root', async () => {
      function ReversedSlots(props: { children: React.ReactNode }) {
        const setHost = React.useCallback((host: HTMLSpanElement | null) => {
          if (host == null || host.shadowRoot != null) {
            return;
          }
          const shadowRoot = host.attachShadow({ mode: 'open' });
          for (const name of ['second', 'first']) {
            const slot = host.ownerDocument.createElement('slot');
            slot.name = name;
            shadowRoot.append(slot);
          }
        }, []);
        return <span ref={setHost}>{props.children}</span>;
      }

      await render(
        <SingleRowTree>
          <ReversedSlots>
            <Tree.Action slot="first">
              <button type="button" data-testid="first">
                First
              </button>
            </Tree.Action>
            <Tree.Action slot="second">
              <button type="button" data-testid="second">
                Second
              </button>
            </Tree.Action>
          </ReversedSlots>
        </SingleRowTree>,
      );

      const summary = screen.getByTestId('summary-documents');
      act(() => screen.getByTestId('row-documents').focus());
      press(screen.getByTestId('row-documents'), 'ArrowRight');
      expect(summary).toHaveFocus();
      press(summary, 'ArrowRight');
      expect(screen.getByTestId('second')).toHaveFocus();

      press(screen.getByTestId('second'), 'ArrowRight');
      expect(screen.getByTestId('first')).toHaveFocus();
    });

    it('leaves focusable elements outside the cells and the link out of the navigation', async () => {
      await render(
        <SingleRowTree
          summary={
            <button type="button" data-testid="in-summary">
              Info
            </button>
          }
        >
          <Tree.Action>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Action>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      press(screen.getByTestId('summary-documents'), 'ArrowRight');
      expect(screen.getByTestId('action')).toHaveFocus();

      const plain = screen.getByTestId('in-summary');
      act(() => plain.focus());
      expect(fireEvent.keyDown(plain, { key: 'ArrowDown' })).toBe(true);
      expect(fireEvent.keyDown(plain, { key: 'Escape' })).toBe(true);
      expect(plain).toHaveFocus();
    });

    it('reverses horizontal traversal in RTL', async () => {
      await render(<TestTree direction="rtl" />);

      const row = screen.getByTestId('row-music');
      act(() => row.focus());
      press(row, 'ArrowLeft');
      const summary = screen.getByTestId('summary-music');
      expect(summary).toHaveFocus();

      press(summary, 'ArrowLeft');
      const edit = screen.getByTestId('edit-music');
      expect(edit).toHaveFocus();

      press(edit, 'ArrowRight');
      expect(summary).toHaveFocus();

      press(summary, 'ArrowRight');
      expect(row).toHaveFocus();
    });

    it.skipIf(isJSDOM).each([
      { name: 'ltr', direction: 'ltr' },
      { name: 'rtl', direction: 'rtl' },
    ] as const)(
      'scrolls a control reached with the arrows into view horizontally ($name)',
      async ({ direction }) => {
        function renderRow(item: Item) {
          return (
            <Tree.Item
              value={item.value}
              data-testid={`row-${item.value}`}
              style={{ width: 600, display: 'flex', height: 28 }}
            >
              <Tree.Summary>{item.label}</Tree.Summary>
              <Tree.Action style={{ marginInlineStart: 'auto' }}>
                <button type="button" data-testid={`action-${item.value}`}>
                  Info
                </button>
              </Tree.Action>
            </Tree.Item>
          );
        }
        await render(
          <DirectionProvider direction={direction}>
            <div dir={direction}>
              <Tree.ActionProvider>
                <Tree.Root items={FLAT_ITEMS}>
                  <div data-testid="scroller" style={{ width: 200, height: 40, overflow: 'auto' }}>
                    <Tree.List aria-label="Files">{renderRow}</Tree.List>
                  </div>
                </Tree.Root>
              </Tree.ActionProvider>
            </div>
          </DirectionProvider>,
        );

        const scroller = screen.getByTestId('scroller');
        const row = screen.getByTestId('row-documents');
        const action = screen.getByTestId('action-documents');
        act(() => action.focus());
        act(() => row.focus());
        scroller.scrollLeft = 0;
        const scrollTop = scroller.scrollTop;
        const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
        press(row, forward);
        press(row.querySelector('[role="rowheader"]')!, forward);

        expect(action).toHaveFocus();
        const scrollerRect = scroller.getBoundingClientRect();
        const actionRect = action.getBoundingClientRect();
        expect(actionRect.left).toBeGreaterThanOrEqual(scrollerRect.left);
        expect(actionRect.right).toBeLessThanOrEqual(scrollerRect.left + scroller.clientWidth + 1);
        expect(scroller.scrollTop).toBe(scrollTop);
      },
    );

    describe.skipIf(isJSDOM)('when the focused row was scrolled out of view', () => {
      const MANY_ITEMS: Item[] = Array.from({ length: 20 }, (_, index) => ({
        value: `file-${index}`,
        label: `File ${index}`,
      }));

      function isInScrollport(element: HTMLElement, scroller: HTMLElement) {
        const rect = element.getBoundingClientRect();
        const top = scroller.getBoundingClientRect().top + scroller.clientTop;
        return rect.bottom > top && rect.top < top + scroller.clientHeight;
      }

      async function renderScrolledAwayGrid() {
        await render(
          <Tree.ActionProvider>
            <Tree.Root items={MANY_ITEMS}>
              <div data-testid="scroller" style={{ height: 100, overflow: 'auto' }}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item
                      value={item.value}
                      data-testid={`row-${item.value}`}
                      style={{ display: 'flex', height: 28 }}
                    >
                      <Tree.Summary data-testid={`summary-${item.value}`}>
                        {item.label}
                      </Tree.Summary>
                      <Tree.Action>
                        <button type="button" data-testid={`action-${item.value}`}>
                          Info
                        </button>
                      </Tree.Action>
                    </Tree.Item>
                  )}
                </Tree.List>
              </div>
            </Tree.Root>
          </Tree.ActionProvider>,
        );
        return { scroller: screen.getByTestId('scroller'), row: screen.getByTestId('row-file-0') };
      }

      // The wheel or the scrollbar scrolls without moving focus.
      function scrollAway(element: HTMLElement, scroller: HTMLElement) {
        scroller.scrollTop = 300;
        expect(isInScrollport(element, scroller)).toBe(false);
      }

      it('scrolls the cell reached with Arrow Right into view', async () => {
        const { scroller, row } = await renderScrolledAwayGrid();
        act(() => row.focus());
        scrollAway(row, scroller);

        press(row, 'ArrowRight');

        const summary = screen.getByTestId('summary-file-0');
        expect(summary).toHaveFocus();
        expect(isInScrollport(summary, scroller)).toBe(true);
      });

      it.each([
        { key: 'ArrowLeft', path: ['summary-file-0'] },
        { key: 'Escape', path: ['summary-file-0', 'action-file-0'] },
      ])(
        'scrolls the row into view when $key moves focus back to it from a cell',
        async ({ key, path }) => {
          const { scroller, row } = await renderScrolledAwayGrid();
          let current = row;
          act(() => current.focus());
          for (const testId of path) {
            press(current, 'ArrowRight');
            current = screen.getByTestId(testId);
            expect(current).toHaveFocus();
          }
          scrollAway(current, scroller);

          press(current, key);

          expect(row).toHaveFocus();
          expect(isInScrollport(row, scroller)).toBe(true);
        },
      );
    });

    it.each([
      { name: 'row', part: 'row' },
      { name: 'control cell', part: 'control cell' },
    ] as const)(
      'does not navigate when a $name keydown handler prevents the Base UI handler',
      async ({ part }) => {
        const preventArrowDown = (
          event: React.KeyboardEvent & { preventBaseUIHandler: () => void },
        ) => {
          if (event.key === 'ArrowDown') {
            event.preventBaseUIHandler();
          }
        };
        await render(
          <Tree.ActionProvider>
            <Tree.Root items={FLAT_ITEMS}>
              <Tree.List>
                {(item: TreeDefaultItem) => (
                  <Tree.Item
                    value={item.value}
                    onKeyDown={part === 'row' ? preventArrowDown : undefined}
                  >
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Action onKeyDown={part === 'row' ? undefined : preventArrowDown}>
                      <button type="button">Open {item.label}</button>
                    </Tree.Action>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>,
        );

        const target =
          part === 'row'
            ? screen.getByRole('row', { name: 'Documents' })
            : screen.getByRole('button', { name: 'Open Documents' });
        act(() => target.focus());
        fireEvent.keyDown(target, { key: 'ArrowDown' });

        expect(target).toHaveFocus();
      },
    );
  });

  describe('tab sequence', () => {
    function TabTree(props: { children?: React.ReactNode; selectedValue?: string[] }) {
      return (
        <React.Fragment>
          <button type="button">Before</button>
          <Tree.ActionProvider>
            <Tree.Root items={ITEMS} multiple="opt-in" defaultSelectedValue={props.selectedValue}>
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`tab-row-${item.value}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Action>
                      <button type="button" data-testid={`tab-edit-${item.value}`}>
                        Edit
                      </button>
                    </Tree.Action>
                    <Tree.Action>
                      <button type="button" data-testid={`tab-action-${item.value}`}>
                        Info
                      </button>
                    </Tree.Action>
                    {props.children}
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
          <button type="button">After</button>
        </React.Fragment>
      );
    }

    const getButton = (name: string) => screen.getByRole('button', { name });

    /** Focuses the last control of the documents row, from where Tab leaves its controls. */
    function focusLastDocumentsControl() {
      act(() => screen.getByTestId('tab-action-documents').focus());
    }

    it('renders focus guards beside the treegrid, hidden from assistive technology', async () => {
      await render(<TabTree />);
      const treegrid = screen.getByRole('treegrid');

      for (const guard of [treegrid.previousElementSibling, treegrid.nextElementSibling]) {
        expect(guard).toHaveAttribute('data-base-ui-focus-guard');
        expect(guard).toHaveAttribute('aria-hidden', 'true');
      }
    });

    it.skipIf(isJSDOM)('skips the focus guards of a hidden list', async () => {
      const { user } = await render(
        <React.Fragment>
          <button type="button">Before</button>
          <Tree.ActionProvider>
            <Tree.Root items={ITEMS}>
              <Tree.List aria-label="Files" hidden>
                {(item: Item) => (
                  <Tree.Item value={item.value}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
          <button type="button">After</button>
        </React.Fragment>,
      );
      act(() => getButton('Before').focus());

      await user.tab();
      expect(getButton('After')).toHaveFocus();
      await user.tab({ shift: true });
      expect(getButton('Before')).toHaveFocus();
    });

    it('renders no focus guards around a tree without Tree.ActionProvider', async () => {
      await render(
        <React.Fragment>
          <button type="button">Before</button>
          <Tree.Root items={ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => <Tree.Item value={item.value}>{item.label}</Tree.Item>}
            </Tree.List>
          </Tree.Root>
          <button type="button">After</button>
        </React.Fragment>,
      );
      const tree = screen.getByRole('tree');

      expect(tree.previousElementSibling).toBe(getButton('Before'));
      expect(tree.nextElementSibling).toBe(getButton('After'));
    });

    it('enters at the row with the tab stop, past the controls of the rows before it', async () => {
      const { user } = await render(<TabTree selectedValue={['music']} />);
      act(() => getButton('Before').focus());

      await user.tab();

      expect(screen.getByTestId('tab-row-music')).toHaveFocus();
    });

    it('enters at the row with the tab stop with Shift+Tab, past the controls of the rows after it', async () => {
      const { user } = await render(<TabTree />);
      act(() => getButton('After').focus());

      await user.tab({ shift: true });

      expect(screen.getByTestId('tab-row-documents')).toHaveFocus();
    });

    it.each([
      { name: 'Tab', from: 'Before', shift: false },
      { name: 'Shift+Tab', from: 'After', shift: true },
    ])('returns $name to the row focus left the tree from', async ({ from, shift }) => {
      const { user } = await render(<TabTree />);
      act(() => screen.getByTestId('tab-row-music').focus());
      act(() => getButton(from).focus());

      await user.tab({ shift });

      expect(screen.getByTestId('tab-row-music')).toHaveFocus();
    });

    it.each([
      { name: 'Tab', from: 'Before', shift: false },
      { name: 'Shift+Tab', from: 'After', shift: true },
    ])('returns $name to the control focus left the tree from', async ({ from, shift }) => {
      const { user } = await render(<TabTree />);
      act(() => screen.getByTestId('tab-action-music').focus());
      act(() => getButton(from).focus());

      await user.tab({ shift });

      expect(screen.getByTestId('tab-action-music')).toHaveFocus();
    });

    it('returns Tab to the row focus left the tree from once its control is gone', async () => {
      function ToggleTree(props: { without?: string }) {
        return (
          <React.Fragment>
            <button type="button">Before</button>
            <Tree.ActionProvider>
              <Tree.Root items={ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item value={item.value} data-testid={`toggle-row-${item.value}`}>
                      <Tree.Summary>
                        <Tree.LinkAction href={`#${item.value}`}>{item.label}</Tree.LinkAction>
                      </Tree.Summary>
                      {item.value === props.without ? null : (
                        <Tree.Action>
                          <button type="button" data-testid={`toggle-info-${item.value}`}>
                            Info
                          </button>
                        </Tree.Action>
                      )}
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
          </React.Fragment>
        );
      }
      const { user, setProps } = await render(<ToggleTree />);
      act(() => screen.getByTestId('toggle-info-music').focus());
      act(() => getButton('Before').focus());

      // The summary of the row then spans the column, but focus didn't leave from it.
      await setProps({ without: 'music' });
      await user.tab();

      expect(screen.getByTestId('toggle-row-music')).toHaveFocus();
    });

    it('walks the controls of the focused row, then leaves the tree', async () => {
      const { user } = await render(<TabTree />);
      act(() => getButton('Before').focus());

      await user.tab();
      expect(screen.getByTestId('tab-row-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-edit-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-action-documents')).toHaveFocus();
      await user.tab();
      expect(getButton('After')).toHaveFocus();
    });

    it('walks back through the controls of the focused row to the row, then leaves the tree', async () => {
      const { user } = await render(<TabTree />);
      act(() => screen.getByTestId('tab-action-music').focus());

      await user.tab({ shift: true });
      expect(screen.getByTestId('tab-edit-music')).toHaveFocus();
      await user.tab({ shift: true });
      expect(screen.getByTestId('tab-row-music')).toHaveFocus();
      await user.tab({ shift: true });
      expect(getButton('Before')).toHaveFocus();
    });

    it('walks the controls of the row focus moves to', async () => {
      const { user } = await render(<TabTree />);
      act(() => screen.getByTestId('tab-row-documents').focus());
      press(screen.getByTestId('tab-row-documents'), 'ArrowDown');
      expect(screen.getByTestId('tab-row-music')).toHaveFocus();

      await user.tab();
      expect(screen.getByTestId('tab-edit-music')).toHaveFocus();
      await user.tab({ shift: true });
      expect(screen.getByTestId('tab-row-music')).toHaveFocus();
      await user.tab({ shift: true });
      expect(getButton('Before')).toHaveFocus();
    });

    it('skips a control with tabIndex={-1}, and goes on from it once the arrows focus it', async () => {
      const { user } = await render(
        <TabTree>
          <Tree.Action>
            <button type="button" tabIndex={-1} data-testid="opted-out">
              Opted out
            </button>
          </Tree.Action>
        </TabTree>,
      );
      const action = screen.getByTestId('tab-action-documents');
      const [optedOut] = screen.getAllByTestId('opted-out');

      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();

      act(() => action.focus());
      press(action, 'ArrowRight');
      expect(optedOut).toHaveFocus();
      await user.tab({ shift: true });
      expect(action).toHaveFocus();

      press(action, 'ArrowRight');
      expect(optedOut).toHaveFocus();
      await user.tab();
      expect(getButton('After')).toHaveFocus();
    });

    it('follows the tabIndex the author changes', async () => {
      function OptOutTree(props: { tabIndex: number }) {
        return (
          <TabTree>
            <Tree.Action>
              <button type="button" tabIndex={props.tabIndex} data-testid="opt-out">
                Opt out
              </button>
            </Tree.Action>
          </TabTree>
        );
      }

      const { setProps, user } = await render(<OptOutTree tabIndex={0} />);
      focusLastDocumentsControl();
      await user.tab();
      expect(screen.getAllByTestId('opt-out')[0]).toHaveFocus();

      await setProps({ tabIndex: -1 });
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();
    });

    it('walks the controls added, removed, or hidden after mount', async () => {
      function DynamicTree(props: { extra: 'none' | 'shown' | 'hidden' }) {
        return (
          <TabTree>
            {props.extra === 'none' ? null : (
              <Tree.Action hidden={props.extra === 'hidden'}>
                <button type="button" data-testid="extra">
                  Extra
                </button>
              </Tree.Action>
            )}
          </TabTree>
        );
      }

      const { setProps, user } = await render(<DynamicTree extra="none" />);
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();

      await setProps({ extra: 'shown' });
      focusLastDocumentsControl();
      await user.tab();
      expect(screen.getAllByTestId('extra')[0]).toHaveFocus();

      await setProps({ extra: 'hidden' });
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();

      await setProps({ extra: 'none' });
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();
    });

    it('skips a link once it loses its href', async () => {
      function LinkTree(props: { loaded: boolean }) {
        return (
          <TabTree>
            <Tree.Action>
              <a href={props.loaded ? '#open' : undefined} data-testid="open">
                Open
              </a>
            </Tree.Action>
          </TabTree>
        );
      }

      const { setProps, user } = await render(<LinkTree loaded />);
      focusLastDocumentsControl();
      await user.tab();
      expect(screen.getAllByTestId('open')[0]).toHaveFocus();

      // A link without `href` can't take focus, which the cell warns about.
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await setProps({ loaded: false });
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();
    });

    it('walks a control inside an open shadow root that enters the tab order after mount', async () => {
      function ShadowButton() {
        const setHost = React.useCallback((host: HTMLSpanElement | null) => {
          if (host == null || host.shadowRoot != null) {
            return;
          }
          const button = host.ownerDocument.createElement('button');
          button.tabIndex = -1;
          button.textContent = 'Shadow';
          host.attachShadow({ mode: 'open' }).append(button);
        }, []);
        return <span ref={setHost} data-testid="shadow-host" />;
      }

      const { user } = await render(
        <TabTree>
          <Tree.Action>
            <ShadowButton />
          </Tree.Action>
        </TabTree>,
      );
      const shadowButton = screen
        .getAllByTestId('shadow-host')[0]
        .shadowRoot!.querySelector('button')!;
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();

      act(() => shadowButton.removeAttribute('tabindex'));
      focusLastDocumentsControl();
      await user.tab();

      expect(activeElement(document)).toBe(shadowButton);
      await user.tab();
      expect(getButton('After')).toHaveFocus();
    });

    it('walks a control once it is assigned to a slot', async () => {
      function SlottedControl(props: { slot: string }) {
        const setHost = React.useCallback((host: HTMLSpanElement | null) => {
          if (host == null || host.shadowRoot != null) {
            return;
          }
          const slotElement = host.ownerDocument.createElement('slot');
          slotElement.name = 'control';
          host.attachShadow({ mode: 'open' }).append(slotElement);
        }, []);
        return (
          <TabTree>
            <Tree.Action>
              <span ref={setHost}>
                <button type="button" slot={props.slot} data-testid="slotted">
                  Open
                </button>
              </span>
            </Tree.Action>
          </TabTree>
        );
      }

      // Until it's assigned, the button isn't rendered, which the cell warns about.
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { setProps, user } = await render(<SlottedControl slot="other" />);
      focusLastDocumentsControl();
      await user.tab();
      expect(getButton('After')).toHaveFocus();

      await setProps({ slot: 'control' });
      focusLastDocumentsControl();
      await user.tab();
      expect(screen.getAllByTestId('slotted')[0]).toHaveFocus();
    });

    it.skipIf(isJSDOM)(
      'walks an editable element while it is editable and in the tab order',
      async () => {
        function NoteTree(props: { editable: boolean; tabIndex?: number }) {
          return (
            <TabTree>
              <Tree.Action>
                <div
                  contentEditable={props.editable}
                  tabIndex={props.tabIndex}
                  aria-label="Note"
                  data-testid="note"
                />
              </Tree.Action>
            </TabTree>
          );
        }

        const { setProps, user } = await render(<NoteTree editable />);
        focusLastDocumentsControl();
        await user.tab();
        expect(screen.getAllByTestId('note')[0]).toHaveFocus();
        await user.tab();
        expect(getButton('After')).toHaveFocus();

        await setProps({ tabIndex: -1 });
        focusLastDocumentsControl();
        await user.tab();
        expect(getButton('After')).toHaveFocus();

        // A cell whose element can't take focus warns.
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        await setProps({ editable: false, tabIndex: undefined });
        focusLastDocumentsControl();
        await user.tab();
        expect(getButton('After')).toHaveFocus();
      },
    );

    it('walks a Switch, a Select trigger and a Combobox input with Tab, and moves between them with the arrows', async () => {
      const { user } = await render(
        <React.Fragment>
          <Tree.ActionProvider>
            <Tree.Root items={FLAT_ITEMS}>
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Action>
                      <Switch.Root aria-label={`Sync ${item.label}`} />
                    </Tree.Action>
                    <Tree.Action>
                      <Select.Root defaultValue="a">
                        <Select.Trigger aria-label={`Status of ${item.label}`}>
                          <Select.Value />
                        </Select.Trigger>
                        <Select.Portal>
                          <Select.Positioner>
                            <Select.Popup>
                              <Select.List>
                                <Select.Item value="a">A</Select.Item>
                                <Select.Item value="b">B</Select.Item>
                              </Select.List>
                            </Select.Popup>
                          </Select.Positioner>
                        </Select.Portal>
                      </Select.Root>
                    </Tree.Action>
                    <Tree.Action>
                      <Combobox.Root items={['Alice', 'Bob']}>
                        <Combobox.Input aria-label={`Owner of ${item.label}`} />
                        <Combobox.Trigger aria-label="Open owners" />
                      </Combobox.Root>
                    </Tree.Action>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
          <button type="button">After</button>
        </React.Fragment>,
      );

      const sync = screen.getByRole('switch', { name: 'Sync Documents' });
      const status = screen.getByRole('combobox', { name: 'Status of Documents' });
      const owner = screen.getByRole('combobox', { name: 'Owner of Documents' });

      act(() => screen.getByTestId('row-documents').focus());
      await user.tab();
      expect(sync).toHaveFocus();
      await user.tab();
      expect(status).toHaveFocus();
      await user.tab();
      expect(owner).toHaveFocus();
      // The combobox keeps its trigger out of the tab order.
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      // The arrows move between them too.
      act(() => sync.focus());
      press(sync, 'ArrowRight');
      expect(status).toHaveFocus();
      press(status, 'ArrowRight');
      expect(owner).toHaveFocus();
      press(owner, 'ArrowLeft');
      expect(status).toHaveFocus();

      // Down from the switch moves to the switch of the next row, whose controls Tab walks.
      act(() => sync.focus());
      press(sync, 'ArrowDown');
      expect(screen.getByRole('switch', { name: 'Sync Music' })).toHaveFocus();
      await user.tab();
      expect(screen.getByRole('combobox', { name: 'Status of Music' })).toHaveFocus();
    });

    describe('from a popup opened on a row', () => {
      const POPUPS = [
        {
          name: 'Menu',
          role: 'menu',
          renderPopup: (itemValue: string) => (
            <Menu.Root>
              <Menu.Trigger data-testid={`trigger-${itemValue}`}>Actions</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup>
                    <Menu.Item>Rename</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          ),
        },
        ...[false, true].map((multiple) => ({
          name: multiple ? 'multiple Select' : 'Select',
          role: 'listbox',
          renderPopup: (itemValue: string) => (
            <Select.Root multiple={multiple} defaultValue={multiple ? ['a'] : 'a'}>
              <Select.Trigger data-testid={`trigger-${itemValue}`}>
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.List>
                      <Select.Item value="a">A</Select.Item>
                      <Select.Item value="b">B</Select.Item>
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          ),
        })),
      ];

      function PopupTree(props: {
        renderPopup: (itemValue: string) => React.ReactNode;
        nextControl: boolean;
      }) {
        return (
          <React.Fragment>
            <Tree.ActionProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Action>{props.renderPopup(item.value)}</Tree.Action>
                      {props.nextControl ? (
                        <Tree.Action>
                          <button type="button" data-testid={`next-${item.value}`}>
                            Add
                          </button>
                        </Tree.Action>
                      ) : null}
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
            <button type="button">After</button>
          </React.Fragment>
        );
      }

      /** Opens the popup of a row from its trigger, then presses Tab in it. */
      async function tabFromPopup(itemValue: string, role: string, user: User) {
        act(() => screen.getByTestId(`trigger-${itemValue}`).focus());
        await user.keyboard('{ArrowDown}');
        const popup = await screen.findByRole(role);
        await waitFor(() => {
          expect(popup).toContainElement(activeElement(document) as HTMLElement);
        });
        // The browser moves focus itself, through the focus guards of the popup.
        if (isJSDOM) {
          await user.keyboard('{Tab}');
        } else {
          const { userEvent: browserUser } = await import('vitest/browser');
          await act(async () => {
            await browserUser.keyboard('{Tab}');
          });
        }
      }

      it.each(POPUPS)(
        'leaves the tree with Tab from a $name opened from the last control of a row',
        async ({ role, renderPopup }) => {
          const { user } = await render(
            <PopupTree renderPopup={renderPopup} nextControl={false} />,
          );
          const after = screen.getByRole('button', { name: 'After' });

          await tabFromPopup('documents', role, user);
          await waitFor(() => {
            expect(after).toHaveFocus();
          });
          // The row keeps the tab stop.
          expect(screen.getByTestId('row-documents')).toHaveAttribute('tabindex', '0');

          // From the last row, the browser reaches the guard after the list.
          await tabFromPopup('music', role, user);
          await waitFor(() => {
            expect(after).toHaveFocus();
          });
        },
      );

      it.each(POPUPS)(
        'moves Tab from a $name to the next control of its row',
        async ({ role, renderPopup }) => {
          const { user } = await render(<PopupTree renderPopup={renderPopup} nextControl />);

          await tabFromPopup('documents', role, user);

          await waitFor(() => {
            expect(screen.getByTestId('next-documents')).toHaveFocus();
          });
        },
      );

      /** Presses Tab or Shift+Tab, and lets the browser move focus itself. */
      async function browserTab(shift = false) {
        const { userEvent: browserUser } = await import('vitest/browser');
        await act(async () => {
          await browserUser.keyboard(shift ? '{Shift>}{Tab}{/Shift}' : '{Tab}');
        });
      }

      it.skipIf(isJSDOM)(
        'moves Tab from a popup of a row without the tab stop to the next control of that row',
        async () => {
          const { user } = await render(
            <PopupTree
              nextControl
              renderPopup={(itemValue) => (
                <Popover.Root>
                  {/* Opens the popover without taking focus. */}
                  <Popover.Trigger
                    data-testid={`trigger-${itemValue}`}
                    onMouseDown={(event) => event.preventDefault()}
                  >
                    Note
                  </Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner>
                      <Popover.Popup>
                        <input aria-label={`Note of ${itemValue}`} />
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              )}
            />,
          );
          act(() => screen.getByTestId('row-documents').focus());

          await user.click(screen.getByTestId('trigger-music'));
          const input = await screen.findByRole('textbox', { name: 'Note of music' });
          act(() => input.focus());
          expect(screen.getByTestId('row-documents')).toHaveAttribute('tabindex', '0');
          await browserTab();

          await waitFor(() => {
            expect(screen.getByTestId('next-music')).toHaveFocus();
          });
        },
      );

      /** Rows whose control opens a popup portaled at the end of the page, after the tree. */
      function PortalTree() {
        const [openItemId, setOpenItemId] = React.useState<string | null>(null);
        return (
          <React.Fragment>
            <button type="button">Before</button>
            <Tree.ActionProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Action>
                        <button type="button" onClick={() => setOpenItemId(item.value)}>
                          Open {item.label}
                        </button>
                      </Tree.Action>
                      <Tree.Action>
                        {/* Opens the popup without taking focus. */}
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => setOpenItemId(item.value)}
                        >
                          Peek {item.label}
                        </button>
                        {openItemId === item.value
                          ? ReactDOM.createPortal(
                              <div>
                                <input aria-label="First field" />
                                <input aria-label="Second field" />
                              </div>,
                              document.body,
                            )
                          : null}
                      </Tree.Action>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
          </React.Fragment>
        );
      }

      it.skipIf(isJSDOM)(
        'moves Shift+Tab from a popup portaled after the tree back into the tree',
        async () => {
          const { user } = await render(<PortalTree />);
          await user.click(screen.getByRole('button', { name: 'Open Documents' }));
          const first = screen.getByRole('textbox', { name: 'First field' });
          act(() => first.focus());
          expect(first).toHaveFocus();

          await browserTab(true);

          await waitFor(() => {
            expect(screen.getByTestId('row-documents')).toHaveFocus();
          });
        },
      );

      it.skipIf(isJSDOM)(
        'moves Shift+Tab from a popup portaled after the tree to the row that opened it',
        async () => {
          const { user } = await render(<PortalTree />);
          act(() => screen.getByTestId('row-documents').focus());
          await user.click(screen.getByRole('button', { name: 'Peek Music' }));
          expect(screen.getByTestId('row-documents')).toHaveAttribute('tabindex', '0');
          const first = screen.getByRole('textbox', { name: 'First field' });
          act(() => first.focus());

          await browserTab(true);

          await waitFor(() => {
            expect(screen.getByTestId('row-music')).toHaveFocus();
          });
        },
      );
    });
  });

  describe('disabled state', () => {
    function DisabledTree(
      props: Pick<
        Tree.Root.Props,
        'disabled' | 'expandOnClick' | 'onSelectedValueChange' | 'onExpandedValueChange'
      > & {
        items: TreeDefaultItem[];
        onAction?: ((itemValue: Tree.ItemValue) => void) | undefined;
      },
    ) {
      const { items, onAction, ...rootProps } = props;
      return (
        <React.Fragment>
          <button type="button">Before</button>
          <Tree.ActionProvider>
            <Tree.Root items={items} itemFocusableWhenDisabled {...rootProps}>
              <Tree.List>
                {(item: TreeDefaultItem) => (
                  <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                    <Tree.Summary data-testid={`summary-${item.value}`}>{item.label}</Tree.Summary>
                    <Tree.Action data-testid={`cell-${item.value}`}>
                      <button
                        type="button"
                        data-testid={`action-${item.value}`}
                        onClick={() => onAction?.(item.value)}
                      >
                        Action
                      </button>
                    </Tree.Action>
                    <Tree.Action data-testid={`unavailable-cell-${item.value}`}>
                      <button type="button" disabled>
                        Unavailable
                      </button>
                    </Tree.Action>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
          <button type="button">After</button>
        </React.Fragment>
      );
    }

    const DISABLED_ITEMS: TreeDefaultItem[] = [
      {
        value: 'documents',
        label: 'Documents',
        disabled: true,
        children: [{ value: 'resume', label: 'Resume' }],
      },
      { value: 'music', label: 'Music' },
    ];

    it('moves through the cells of a disabled item with the arrow keys', async () => {
      await render(<DisabledTree items={DISABLED_ITEMS} />);
      const row = screen.getByTestId('row-documents');
      const summary = screen.getByTestId('summary-documents');
      const action = screen.getByTestId('action-documents');
      const unavailableCell = screen.getByTestId('unavailable-cell-documents');
      act(() => row.focus());

      press(row, 'ArrowRight');
      expect(summary).toHaveFocus();
      press(summary, 'ArrowRight');
      expect(action).toHaveFocus();
      // The disabled control leaves the focus to its cell.
      press(action, 'ArrowRight');
      expect(unavailableCell).toHaveFocus();
      expect(unavailableCell).toHaveAttribute('aria-disabled', 'true');

      press(unavailableCell, 'Home');
      expect(summary).toHaveFocus();
      press(summary, 'ArrowLeft');
      expect(row).toHaveFocus();
    });

    it('lets Tab reach the controls of a disabled item, and Enter press them', async () => {
      const onAction = vi.fn();
      const { user } = await render(<DisabledTree items={DISABLED_ITEMS} onAction={onAction} />);
      expect(screen.getByTestId('cell-documents')).toHaveAttribute('data-disabled');
      act(() => screen.getByTestId('row-documents').focus());

      await user.tab();
      const action = screen.getByTestId('action-documents');
      expect(action).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(onAction).toHaveBeenCalledWith('documents');

      // The disabled control is out of the tab sequence.
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('does not select or expand a disabled item from its row or cells', async () => {
      const onSelectedValueChange = vi.fn();
      const onExpandedValueChange = vi.fn();
      const { user } = await render(
        <DisabledTree
          items={DISABLED_ITEMS}
          expandOnClick
          onSelectedValueChange={onSelectedValueChange}
          onExpandedValueChange={onExpandedValueChange}
        />,
      );
      const row = screen.getByTestId('row-documents');
      const summary = screen.getByTestId('summary-documents');
      act(() => row.focus());

      press(row, ' ');
      press(row, 'Enter');
      // A disabled item can't expand, so the key moves to its cells.
      press(row, 'ArrowRight');
      expect(summary).toHaveFocus();
      press(summary, ' ');
      press(summary, 'Enter');
      await user.click(summary);

      expect(onSelectedValueChange).not.toHaveBeenCalled();
      expect(onExpandedValueChange).not.toHaveBeenCalled();
    });

    it('leaves a disabled tree out of the tab sequence', async () => {
      const { user, rerender } = await render(<DisabledTree disabled items={FLAT_ITEMS} />);
      expect(screen.getByTestId('cell-documents')).toHaveAttribute('data-disabled');
      act(() => screen.getByRole('button', { name: 'Before' }).focus());

      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      await user.tab({ shift: true });
      expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();

      await rerender(<DisabledTree items={FLAT_ITEMS} />);
      await user.tab();
      expect(screen.getByTestId('row-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('action-documents')).toHaveFocus();
    });

    it.skipIf(isJSDOM).each([
      { name: 'enabled', disabled: false },
      { name: 'disabled', disabled: true },
    ])(
      'lets Tab leave the document past a disabled tree when the control is $name',
      async ({ disabled }) => {
        const { userEvent: browserUser } = await import('vitest/browser');
        await render(
          <React.Fragment>
            <button type="button">Start</button>
            <button type="button">End</button>
            <SingleRowTree root={{ disabled: true }}>
              <Tree.Action>
                <button type="button" disabled={disabled}>
                  Action
                </button>
              </Tree.Action>
            </SingleRowTree>
          </React.Fragment>,
        );
        const end = screen.getByText('End');
        act(() => end.focus());
        expect(end).toHaveFocus();
        await act(async () => browserUser.keyboard('{Tab}'));
        expect(document.activeElement).toBe(document.body);
      },
    );

    it('stops passing focus between hidden trees when nothing else takes it', async () => {
      await render(
        <React.Fragment>
          {[0, 1].map((index) => (
            <Tree.ActionProvider key={index}>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List hidden aria-label={`Files ${index}`}>
                  {(item: TreeDefaultItem) => (
                    <Tree.Item value={item.value}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
          ))}
        </React.Fragment>,
      );
      const guard = screen.getAllByRole('treegrid', { hidden: true })[0]
        .previousElementSibling as HTMLElement;
      const handleFocus = vi.fn();
      document.addEventListener('focusin', handleFocus);

      act(() => guard.focus());
      document.removeEventListener('focusin', handleFocus);

      expect(handleFocus.mock.calls.length).toBeLessThan(5);
    });
  });

  describe('presses', () => {
    it('ignores presses and focus in content a row portals elsewhere', async () => {
      const onItemHighlighted = vi.fn();
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={FLAT_ITEMS} multiple="opt-in" onItemHighlighted={onItemHighlighted}>
            <Tree.List>
              {(item: Item) => (
                <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                  <Tree.Summary>
                    {item.label}
                    {item.value === 'documents'
                      ? ReactDOM.createPortal(
                          <div data-testid="popup">
                            Details
                            <button type="button">Close</button>
                          </div>,
                          document.body,
                        )
                      : null}
                  </Tree.Summary>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      fireEvent.click(screen.getByTestId('popup'));
      act(() => screen.getByRole('button', { name: 'Close' }).focus());

      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-selected', 'false');
      expect(onItemHighlighted).not.toHaveBeenCalled();
    });

    it('does not select a row when a nested label or disabled control is pressed', async () => {
      const onSelectedValueChange = vi.fn();
      await render(
        <Tree.ActionProvider>
          <Tree.Root
            items={[{ value: 'music', label: 'Music' }]}
            multiple="opt-in"
            onSelectedValueChange={onSelectedValueChange}
          >
            <Tree.List>
              {(item: Item) => (
                <Tree.Item value={item.value}>
                  <Tree.Summary data-testid="summary">{item.label}</Tree.Summary>
                  <Tree.Action>
                    <label>
                      <input type="checkbox" /> Native option
                    </label>
                  </Tree.Action>
                  <Tree.Action>
                    <button type="button" disabled>
                      Disabled action
                    </button>
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );

      fireEvent.click(screen.getByText('Native option'));
      fireEvent.mouseDown(screen.getByRole('button', { name: 'Disabled action' }));
      fireEvent.click(screen.getByRole('button', { name: 'Disabled action' }));
      expect(onSelectedValueChange).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTestId('summary'));
      expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
    });

    it('focuses the row on a click on the text of its summary', async () => {
      const { user } = await render(<TestTree />);

      const row = screen.getByTestId('row-music');
      expect(row).not.toHaveFocus();

      await user.click(screen.getByText('Music'));

      expect(row).toHaveFocus();
      expect(row).toHaveAttribute('aria-selected', 'true');
    });

    describe('on controls in the cells of an item', () => {
      const NESTED_ITEMS: Item[] = [
        { value: '1', label: 'One' },
        { value: '2', label: 'Two' },
      ];

      function TreeWithButtons(props: { onAction?: (() => void) | undefined }) {
        return (
          <Tree.ActionProvider>
            <Tree.Root items={NESTED_ITEMS} multiple="opt-in">
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`item-${item.value}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Action>
                      <button
                        type="button"
                        data-testid={`action-${item.value}`}
                        onClick={props.onAction}
                      >
                        Actions
                      </button>
                    </Tree.Action>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>
        );
      }

      it('leaves click activation to the button', async () => {
        const onAction = vi.fn();
        await render(<TreeWithButtons onAction={onAction} />);

        fireEvent.click(screen.getByTestId('action-1'));

        expect(onAction).toHaveBeenCalledOnce();
        expect(screen.getByTestId('item-1')).toHaveAttribute('aria-selected', 'false');
      });

      it('does not expand a row when clicking the button', async () => {
        await render(
          <Tree.ActionProvider>
            <Tree.Root
              items={[
                {
                  value: 'parent',
                  label: 'Parent',
                  children: [{ value: 'child', label: 'Child' }],
                },
              ]}
              expandOnClick
            >
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item value={item.value} data-testid={`item-${item.value}`}>
                    <Tree.Summary data-testid={`summary-${item.value}`}>{item.label}</Tree.Summary>
                    <Tree.Action>
                      <button type="button" data-testid={`action-${item.value}`}>
                        Actions
                      </button>
                    </Tree.Action>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>,
        );

        fireEvent.click(screen.getByTestId('action-parent'));
        expect(screen.getByTestId('item-parent')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByTestId('item-child')).toBeNull();

        fireEvent.click(screen.getByTestId('summary-parent'));
        expect(screen.getByTestId('item-parent')).toHaveAttribute('aria-expanded', 'true');
      });

      it('still handles keys pressed on the row itself', async () => {
        await render(<TreeWithButtons />);

        act(() => screen.getByTestId('item-1').focus());
        fireEvent.keyDown(screen.getByTestId('item-1'), { key: ' ' });

        expect(screen.getByTestId('item-1')).toHaveAttribute('aria-selected', 'true');
      });
    });
  });

  describe('focus recovery', () => {
    it('returns focus to the row when a focused control unmounts with its cell', async () => {
      function RetryTree() {
        const [failed, setFailed] = React.useState(true);
        return (
          <SingleRowTree>
            {failed ? (
              <Tree.Action>
                <button type="button" data-testid="retry" onClick={() => setFailed(false)}>
                  Retry
                </button>
              </Tree.Action>
            ) : null}
          </SingleRowTree>
        );
      }

      await render(<RetryTree />);
      const retry = screen.getByTestId('retry');
      act(() => retry.focus());
      fireEvent.click(retry);
      await waitSingleFrame();

      expect(screen.queryByTestId('retry')).toBeNull();
      expect(screen.getByTestId('row-documents')).toHaveFocus();
    });

    it.each([
      {
        name: 'a disabled item that cannot be focused',
        props: { itemDisabled: true, root: { itemFocusableWhenDisabled: false } },
      },
      { name: 'a disabled tree', props: { root: { disabled: true } } },
    ])(
      'does not move focus into the cells of $name when a focused control unmounts',
      async ({ props }) => {
        function RetryTree() {
          const [failed, setFailed] = React.useState(true);
          return (
            <SingleRowTree {...props}>
              <Tree.Action data-testid="cell">
                {failed ? (
                  <button type="button" data-testid="retry" onClick={() => setFailed(false)}>
                    Retry
                  </button>
                ) : null}
              </Tree.Action>
            </SingleRowTree>
          );
        }

        await render(<RetryTree />);
        // The keyboard can't reach the control, but the page can focus it.
        const retry = screen.getByTestId('retry');
        act(() => retry.focus());
        expect(retry).toHaveFocus();
        fireEvent.click(retry);
        await flushMicrotasks();
        await waitSingleFrame();

        expect(screen.queryByTestId('retry')).toBeNull();
        expect(screen.getByTestId('cell')).not.toHaveFocus();
      },
    );

    it.each([
      {
        name: 'the control that replaces it',
        replacement: (
          <a href="#retry" data-testid="replacement">
            Retry now
          </a>
        ),
        expected: 'replacement',
      },
      { name: 'its cell when nothing replaces it', replacement: null, expected: 'cell' },
    ])(
      'moves focus to $name when a focused control swaps its element',
      async ({ replacement, expected }) => {
        function SwapTree() {
          const [swapped, setSwapped] = React.useState(false);
          return (
            <SingleRowTree>
              <Tree.Action data-testid="cell">
                {swapped ? (
                  replacement
                ) : (
                  <button type="button" data-testid="swap" onClick={() => setSwapped(true)}>
                    Swap
                  </button>
                )}
              </Tree.Action>
            </SingleRowTree>
          );
        }

        await render(<SwapTree />);
        const button = screen.getByTestId('swap');
        act(() => button.focus());
        fireEvent.click(button);
        await flushMicrotasks();
        await waitSingleFrame();

        expect(screen.queryByTestId('swap')).toBeNull();
        expect(screen.getByTestId(expected)).toHaveFocus();
      },
    );

    it('moves focus to the control that replaces a focused control inside an open shadow root', async () => {
      function ShadowButton() {
        const setHost = React.useCallback((host: HTMLSpanElement | null) => {
          if (host == null || host.shadowRoot != null) {
            return;
          }
          const button = host.ownerDocument.createElement('button');
          button.textContent = 'Swap';
          host.attachShadow({ mode: 'open' }).append(button);
        }, []);
        return <span ref={setHost} data-testid="shadow-host" />;
      }

      await render(
        <SingleRowTree>
          <Tree.Action>
            <ShadowButton />
          </Tree.Action>
        </SingleRowTree>,
      );
      const button = screen.getByTestId('shadow-host').shadowRoot!.querySelector('button')!;
      act(() => button.focus());
      expect(activeElement(document)).toBe(button);

      const replacement = document.createElement('a');
      replacement.href = '#retry';
      replacement.textContent = 'Retry now';
      act(() => button.replaceWith(replacement));
      await flushMicrotasks();
      // The focus the recovery frame moves updates the tree.
      await act(async () => {
        await waitSingleFrame();
      });

      expect(activeElement(document)).toBe(replacement);
    });

    it('keeps focus where a focus handler moves it to another row', async () => {
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={FLAT_ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Action>
                    {/* Moves focus on as it takes it, as the focus guard of a popup does. */}
                    <button
                      type="button"
                      data-testid={`relay-${item.value}`}
                      onFocus={() => {
                        if (item.value === 'documents') {
                          screen.getByTestId('relay-music').focus();
                        }
                      }}
                    >
                      Relay
                    </button>
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );
      expect(screen.getByTestId('row-documents')).toHaveAttribute('tabindex', '0');

      act(() => screen.getByTestId('relay-documents').focus());
      await act(async () => {
        await waitSingleFrame();
      });

      expect(screen.getByTestId('relay-music')).toHaveFocus();
      expect(screen.getByTestId('row-music')).toHaveAttribute('tabindex', '0');
    });

    // The browser drops focus to the body: the next Tab would start from where the control
    // was, and reach the next row.
    describe.skipIf(isJSDOM)('from a focused element that can no longer take it', () => {
      async function pressTab() {
        const { userEvent: browserUser } = await import('vitest/browser');
        await act(async () => {
          await browserUser.keyboard('{Tab}');
        });
      }

      it.each([
        { name: 'disabled', lostFocusProps: { disabled: true } },
        { name: 'hidden', lostFocusProps: { hidden: true } },
      ])('moves focus to the cell of a control that becomes $name', async ({ lostFocusProps }) => {
        function SaveControl() {
          const [saved, setSaved] = React.useState(false);
          return (
            <Tree.Action data-testid="save-cell">
              <button
                type="button"
                data-testid="save"
                onClick={() => setSaved(true)}
                {...(saved ? lostFocusProps : undefined)}
              >
                Save
              </button>
            </Tree.Action>
          );
        }

        const { user } = await render(
          <React.Fragment>
            <Tree.ActionProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item value={item.value}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Action>
                        <button type="button" data-testid={`edit-${item.value}`}>
                          Edit
                        </button>
                      </Tree.Action>
                      {item.value === 'documents' ? <SaveControl /> : null}
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
            <button type="button">After</button>
          </React.Fragment>,
        );
        await user.click(screen.getByTestId('save'));

        await waitFor(() => {
          expect(screen.getByTestId('save-cell')).toHaveFocus();
        });
        // Tab goes on from the cell, past the last control of its row.
        await pressTab();
        expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
      });

      it('moves focus to the row header of a link that loses its href', async () => {
        function LinkTree(props: { href?: string | undefined }) {
          return (
            <Tree.ActionProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item value={item.value}>
                      <Tree.Summary data-testid={`summary-${item.value}`}>
                        <Tree.LinkAction href={props.href} data-testid={`link-${item.value}`}>
                          {item.label}
                        </Tree.LinkAction>
                      </Tree.Summary>
                      <Tree.Action>
                        <button type="button" data-testid={`edit-${item.value}`}>
                          Edit
                        </button>
                      </Tree.Action>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
          );
        }

        const { setProps } = await render(<LinkTree href="#page" />);
        act(() => screen.getByTestId('link-documents').focus());

        await setProps({ href: undefined });

        await waitFor(() => {
          expect(screen.getByTestId('summary-documents')).toHaveFocus();
        });
        await pressTab();
        expect(screen.getByTestId('edit-documents')).toHaveFocus();
      });
    });

    it('leaves focus where it moved before the recovery frame', async () => {
      function RetryTree() {
        const [failed, setFailed] = React.useState(true);
        return (
          <React.Fragment>
            <SingleRowTree>
              <Tree.Action>
                {failed ? (
                  <button type="button" data-testid="retry" onClick={() => setFailed(false)}>
                    Retry
                  </button>
                ) : null}
              </Tree.Action>
            </SingleRowTree>
            <button type="button">Status</button>
          </React.Fragment>
        );
      }

      await render(<RetryTree />);
      const retry = screen.getByTestId('retry');
      act(() => retry.focus());
      fireEvent.click(retry);
      expect(screen.queryByTestId('retry')).toBeNull();

      const status = screen.getByRole('button', { name: 'Status' });
      act(() => status.focus());
      await flushMicrotasks();
      await waitSingleFrame();

      expect(status).toHaveFocus();
    });

    it('does not take focus back when a control that lost focus earlier swaps its element', async () => {
      function LateSwapTree() {
        const [swapped, setSwapped] = React.useState(false);
        return (
          <React.Fragment>
            <SingleRowTree>
              <Tree.Action>
                {swapped ? null : (
                  <button type="button" data-testid="swap">
                    Swap
                  </button>
                )}
              </Tree.Action>
            </SingleRowTree>
            <button type="button" onClick={() => setSwapped(true)}>
              Finish
            </button>
          </React.Fragment>
        );
      }

      await render(<LateSwapTree />);
      act(() => screen.getByTestId('swap').focus());
      act(() => screen.getByTestId('swap').blur());
      await flushMicrotasks();
      expect(document.body).toHaveFocus();

      fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
      await flushMicrotasks();
      await waitSingleFrame();

      expect(document.body).toHaveFocus();
    });

    describe('from a popup opened on a row', () => {
      interface MenuItem extends TreeDefaultItem {
        children?: MenuItem[];
      }

      const MENU_ITEMS: MenuItem[] = [
        { value: 'documents', label: 'Documents' },
        { value: 'music', label: 'Music' },
        { value: 'archive', label: 'Archive', children: [{ value: 'old', label: 'Old' }] },
      ];

      // Each row has an actions menu whose items remove the row or move it into the
      // collapsed Archive folder, and the page has a menu outside the tree that removes
      // the first row.
      function MenuTree({ items = MENU_ITEMS }: { items?: MenuItem[] }) {
        const actionsRef = React.useRef<Tree.Root.Actions<MenuItem>>(null);
        return (
          <React.Fragment>
            <button type="button" data-testid="before">
              Before
            </button>
            <Tree.ActionProvider>
              <Tree.Root defaultItems={items} actionsRef={actionsRef}>
                <Menu.Root>
                  <Menu.Trigger data-testid="page-menu">Page actions</Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner>
                      <Menu.Popup>
                        <Menu.Item
                          onClick={() =>
                            actionsRef.current?.applyTransaction((transaction) =>
                              transaction.remove('documents'),
                            )
                          }
                        >
                          Delete Documents
                        </Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
                <Tree.List aria-label="Files">
                  {(item: MenuItem) => (
                    <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Action>
                        <Menu.Root>
                          <Menu.Trigger data-testid={`menu-${item.value}`}>Actions</Menu.Trigger>
                          <Menu.Portal>
                            <Menu.Positioner>
                              <Menu.Popup>
                                <Menu.Item
                                  onClick={() =>
                                    actionsRef.current?.applyTransaction((transaction) =>
                                      transaction.remove(item.value),
                                    )
                                  }
                                >
                                  Delete
                                </Menu.Item>
                                <Menu.Item
                                  onClick={() =>
                                    actionsRef.current?.applyTransaction((transaction) =>
                                      transaction.move(item.value, { parentValue: 'archive' }),
                                    )
                                  }
                                >
                                  Archive
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.Root>
                      </Tree.Action>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ActionProvider>
          </React.Fragment>
        );
      }

      it.each([
        { name: 'Delete', target: 'row-music' },
        { name: 'Archive', target: 'row-archive' },
      ])(
        'focuses $target when $name in the menu of a row takes the row out of view',
        async ({ name, target }) => {
          const { user } = await render(<MenuTree />);
          act(() => screen.getByTestId('row-documents').focus());
          await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');
          const menuItem = await screen.findByRole('menuitem', { name });
          act(() => menuItem.focus());
          expect(menuItem).toHaveFocus();

          await user.keyboard('{Enter}');

          expect(screen.queryByTestId('row-documents')).toBe(null);
          await waitFor(() => {
            expect(screen.getByTestId(target)).toHaveFocus();
          });
        },
      );

      it('focuses the next row, not the first one, when Delete in the menu of a row removes it', async () => {
        const { user } = await render(<MenuTree />);
        act(() => screen.getByTestId('row-music').focus());
        await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');
        const menuItem = await screen.findByRole('menuitem', { name: 'Delete' });
        act(() => menuItem.focus());

        await user.keyboard('{Enter}');

        expect(screen.queryByTestId('row-music')).toBe(null);
        await waitFor(() => {
          expect(screen.getByTestId('row-archive')).toHaveFocus();
        });
      });

      it('focuses the tree container when Delete in the menu of the last row empties the tree', async () => {
        const { user } = await render(
          <MenuTree items={[{ value: 'documents', label: 'Documents' }]} />,
        );
        act(() => screen.getByTestId('row-documents').focus());
        await user.keyboard('{ArrowRight}{ArrowRight}{Enter}');
        const menuItem = await screen.findByRole('menuitem', { name: 'Delete' });
        act(() => menuItem.focus());
        expect(menuItem).toHaveFocus();

        await user.keyboard('{Enter}');

        expect(screen.queryByTestId('row-documents')).toBe(null);
        await waitFor(() => {
          expect(screen.getByRole('treegrid')).toHaveFocus();
        });
      });

      it('leaves focus with a menu outside the tree that removes the row focused last', async () => {
        const { user } = await render(<MenuTree />);
        act(() => screen.getByTestId('row-documents').focus());
        const pageMenu = screen.getByTestId('page-menu');
        act(() => pageMenu.focus());
        await user.keyboard('{Enter}');
        const menuItem = await screen.findByRole('menuitem', { name: 'Delete Documents' });
        act(() => menuItem.focus());

        await user.keyboard('{Enter}');

        expect(screen.queryByTestId('row-documents')).toBe(null);
        await waitFor(() => {
          expect(pageMenu).toHaveFocus();
        });
        await act(async () => {
          await waitSingleFrame();
          await waitSingleFrame();
        });
        expect(pageMenu).toHaveFocus();
      });

      it('leaves focus on the body when the row focused last is removed after focus was lost', async () => {
        const actionsRef = React.createRef<Tree.Root.Actions<MenuItem>>();
        await render(
          <Tree.ActionProvider>
            <Tree.Root defaultItems={MENU_ITEMS} actionsRef={actionsRef}>
              <Tree.List aria-label="Files">
                {(item: MenuItem) => (
                  <Tree.Item value={item.value} data-testid={`row-${item.value}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ActionProvider>,
        );
        const row = screen.getByTestId('row-documents');
        act(() => row.focus());
        act(() => row.blur());
        expect(document.body).toHaveFocus();

        // A background update, such as new data, removes the row.
        await act(async () => {
          await actionsRef.current?.applyTransaction((transaction) =>
            transaction.remove('documents'),
          );
          await waitSingleFrame();
          await waitSingleFrame();
        });

        expect(screen.queryByTestId('row-documents')).toBe(null);
        expect(document.body).toHaveFocus();
      });
    });
  });

  describe('errors', () => {
    it('throws when Tree.Action renders in a plain Tree.Root', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const view = render(
        <Tree.Root items={FLAT_ITEMS}>
          <Tree.List>
            {(item) => (
              <Tree.Item value={item.value}>
                <Tree.Summary>{item.label}</Tree.Summary>
                <Tree.Action />
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );
      await expect(view).rejects.toThrow(
        /<Tree\.Action> must be placed in a <Tree\.Root> wrapped in <Tree\.ActionProvider>/,
      );
    });
  });
});
