import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, flushMicrotasks, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, waitSingleFrame } from '#test-utils';
import { Combobox } from '../../combobox';
import { Dialog } from '../../dialog';
import { DirectionProvider } from '../../direction-provider';
import { Menu } from '../../menu';
import { Select } from '../../select';
import { Switch } from '../../switch';
import { Tree } from '..';
import type { TreeDefaultItem } from '../store/types';
import { FLAT_ITEMS, ITEMS, SingleRowTree, TestTree } from '../grid/utils/test-utils';
import type { Item } from '../grid/utils/test-utils';

const { render } = createRenderer();

function press(element: Element, key: string, options?: object) {
  fireEvent.keyDown(element, { key, ...options });
}

describe('<Tree.ControlProvider />', () => {
  describe('with Tree.FilterProvider', () => {
    const items: Tree.DefaultItem[] = [
      { id: 'documents', label: 'Documents' },
      { id: 'music', label: 'Music' },
    ];
    const list = (
      <Tree.List aria-label="Files">
        {(item: Tree.DefaultItem) => (
          <Tree.Item itemId={item.id}>
            <Tree.Summary>{item.label}</Tree.Summary>
          </Tree.Item>
        )}
      </Tree.List>
    );

    it.each([
      {
        name: 'inside',
        tree: (
          <Tree.ControlProvider>
            <Tree.FilterProvider defaultValue="mus">
              <Tree.Root items={items}>{list}</Tree.Root>
            </Tree.FilterProvider>
          </Tree.ControlProvider>
        ),
      },
      {
        name: 'around',
        tree: (
          <Tree.FilterProvider defaultValue="mus">
            <Tree.ControlProvider>
              <Tree.Root items={items}>{list}</Tree.Root>
            </Tree.ControlProvider>
          </Tree.FilterProvider>
        ),
      },
    ])('filters the rows of a treegrid with Tree.FilterProvider $name it', async ({ tree }) => {
      await render(tree);

      expect(screen.getByRole('treegrid', { name: 'Files' })).toBeInTheDocument();
      expect(screen.getAllByRole('row').map((row) => row.dataset.itemId)).toEqual(['music']);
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
      // The cells take their name from their content (label in name).
      expect(screen.getAllByRole('rowheader')[0]).toHaveAccessibleName('Documents');
      expect(screen.getAllByRole('gridcell', { name: 'Edit' })).toHaveLength(2);
      // The columns are always rendered, so they need no column metadata.
      expect(screen.getAllByRole('gridcell')[0]).not.toHaveAttribute('aria-colindex');
    });

    it('names the expansion trigger by its action and keeps it out of the tab order', async () => {
      await render(<TestTree />);

      // Without the item's name, which the row header already includes.
      const trigger = screen.getByRole('button', { name: 'Expand' });
      expect(trigger).toHaveAttribute('tabindex', '-1');

      fireEvent.click(trigger);

      expect(trigger).toHaveAccessibleName('Collapse');
      // The row carries the state; the trigger's label already names the action.
      expect(trigger).not.toHaveAttribute('aria-expanded');
      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-expanded', 'true');
    });

    it('lets aria-label replace the name of the expansion trigger', async () => {
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={ITEMS}>
            <Tree.List aria-label="Files">
              {(item) => (
                <Tree.Item itemId={item.id}>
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
        </Tree.ControlProvider>,
      );

      const trigger = screen.getByRole('button', { name: 'Développer Documents' });

      fireEvent.click(trigger);
      expect(trigger).toHaveAccessibleName('Réduire Documents');
    });

    it('updates the row name when an item label changes', async () => {
      function Example({ label }: { label: string }) {
        return (
          <Tree.ControlProvider>
            <Tree.Root items={[{ id: 'documents', label }]}>
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item itemId={item.id}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
        );
      }

      const { rerender } = await render(<Example label="Documents" />);
      expect(screen.getByRole('row')).toHaveAccessibleName('Documents');

      await rerender(<Example label="Docs" />);
      expect(screen.getByRole('row')).toHaveAccessibleName('Docs');
    });
  });

  describe('columns', () => {
    function GroupedTree(props: { controls: number }) {
      const groups = [
        { label: 'Folders', items: [ITEMS[0]] },
        { label: 'Files', items: [ITEMS[1]] },
      ];
      return (
        <Tree.ControlProvider>
          <Tree.Root
            items={Tree.createItems(groups, {
              getId: (item) => item.id,
              getLabel: (item) => item.label,
              getChildren: (item) => item.children,
            })}
          >
            <Tree.List aria-label="Files">
              {groups.map((group) => (
                <Tree.Group key={group.label} items={group.items}>
                  <Tree.GroupLabel>{group.label}</Tree.GroupLabel>
                  {group.items.map((item) => (
                    <Tree.Item key={item.id} itemId={item.id}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      {Array.from({ length: item.id === 'music' ? props.controls : 1 }, (_, i) => (
                        <Tree.Control key={i}>
                          <button type="button">Action {i}</button>
                        </Tree.Control>
                      ))}
                    </Tree.Item>
                  ))}
                </Tree.Group>
              ))}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>
      );
    }

    it('spans the group labels across the most cells a row has', async () => {
      const { setProps } = await render(<GroupedTree controls={2} />);
      const label = screen.getByRole('rowheader', { name: 'Files' });
      expect(label).toHaveAttribute('aria-colspan', '3');

      await setProps({ controls: 1 });
      expect(label).toHaveAttribute('aria-colspan', '2');

      await setProps({ controls: 3 });
      expect(label).toHaveAttribute('aria-colspan', '4');
    });

    it('leaves the span out while the rows have a single cell', async () => {
      await render(
        <Tree.ControlProvider>
          <Tree.Root
            items={Tree.createItems([{ label: 'Files', items: FLAT_ITEMS }], {
              getId: (item) => item.id,
              getLabel: (item) => item.label,
            })}
          >
            <Tree.List aria-label="Files">
              <Tree.Group items={FLAT_ITEMS}>
                <Tree.GroupLabel>Files</Tree.GroupLabel>
                {FLAT_ITEMS.map((item) => (
                  <Tree.Item key={item.id} itemId={item.id}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                ))}
              </Tree.Group>
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );

      expect(screen.getByRole('rowheader', { name: 'Files' })).not.toHaveAttribute('aria-colspan');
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
        <TestTree onItemHighlighted={onItemHighlighted} defaultExpandedItems={['documents']} />,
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
          <Tree.ControlProvider>
            <Tree.Root items={ITEMS} onItemHighlighted={onItemHighlighted}>
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item itemId={item.id} data-testid={`reason-row-${item.id}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Control>
                      <button type="button" disabled data-testid={`disabled-${item.id}`}>
                        Disabled action
                      </button>
                    </Tree.Control>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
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
        <Tree.ControlProvider>
          <Tree.Root items={FLAT_ITEMS} multiple="opt-in">
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Control>
                    <button type="button" data-testid={`edit-${item.id}`}>
                      Edit
                    </button>
                  </Tree.Control>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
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
        <Tree.ControlProvider>
          <Tree.Root items={FLAT_ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                  <Tree.Summary data-testid={`summary-${item.id}`}>{item.label}</Tree.Summary>
                  <Tree.Control>
                    <button type="button">Edit</button>
                  </Tree.Control>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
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
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C', disabled: true },
        { id: 'd', label: 'D' },
      ];
      // A has 2 controls, B 1, C 2 but is disabled, D 2, of which the first can't take focus.
      function ColumnTree(props: { itemFocusableWhenDisabled?: boolean }) {
        return (
          <Tree.ControlProvider>
            <Tree.Root items={items} itemFocusableWhenDisabled={props.itemFocusableWhenDisabled}>
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                    <Tree.Summary data-testid={`summary-${item.id}`}>{item.label}</Tree.Summary>
                    <Tree.Control data-testid={`first-cell-${item.id}`}>
                      <button
                        type="button"
                        disabled={item.id === 'd'}
                        data-testid={`first-${item.id}`}
                      >
                        First
                      </button>
                    </Tree.Control>
                    {item.id === 'b' ? null : (
                      <Tree.Control>
                        <button type="button" data-testid={`second-${item.id}`}>
                          Second
                        </button>
                      </Tree.Control>
                    )}
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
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

      it('moves to the row of a disabled item that can be focused', async () => {
        await render(<ColumnTree />);

        const first = screen.getByTestId('first-b');
        act(() => first.focus());
        press(first, 'ArrowDown');

        const row = screen.getByTestId('row-c');
        expect(row).toHaveFocus();
        // A disabled row has no stops.
        press(row, 'ArrowRight');
        expect(row).toHaveFocus();
      });

      it('moves to the same column of the first and last rows with Ctrl+Home and Ctrl+End', async () => {
        await render(<ColumnTree />);

        const summary = screen.getByTestId('summary-b');
        const row = screen.getByTestId('row-b');
        act(() => row.focus());
        press(row, 'ArrowRight');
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

    it('returns to the row with Escape', async () => {
      await render(<TestTree />);

      const action = screen.getByTestId('action-music');
      act(() => action.focus());
      expect(fireEvent.keyDown(action, { key: 'Escape' })).toBe(false);

      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    it('keeps an enclosing dialog open when Escape returns to the row', async () => {
      const onOpenChange = vi.fn();
      await render(
        <Dialog.Root defaultOpen onOpenChange={onOpenChange}>
          <Dialog.Portal>
            <Dialog.Popup>
              <SingleRowTree>
                <Tree.Control>
                  <button type="button" data-testid="action">
                    Action
                  </button>
                </Tree.Control>
              </SingleRowTree>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>,
      );

      const row = screen.getByTestId('row-documents');
      const action = screen.getByTestId('action');
      act(() => action.focus());
      expect(action).toHaveFocus();
      press(action, 'Escape');
      expect(row).toHaveFocus();
      expect(onOpenChange).not.toHaveBeenCalled();

      // Escape on the row is left to the dialog.
      press(row, 'Escape');
      expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
    });

    it('leaves Escape to a control that handles it', async () => {
      await render(
        <SingleRowTree>
          <Tree.Control>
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
          </Tree.Control>
        </SingleRowTree>,
      );

      const action = screen.getByTestId('action');
      act(() => action.focus());
      press(action, 'Escape');

      expect(action).toHaveFocus();
    });

    it('focuses the cell of a control that cannot take focus, and skips hidden cells', async () => {
      // The control hidden from assistive technology isn't one.
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(
        <SingleRowTree>
          <Tree.Control data-testid="disabled-cell">
            <fieldset disabled>
              <button type="button">Disabled</button>
            </fieldset>
          </Tree.Control>
          <Tree.Control hidden>
            <button type="button">Hidden</button>
          </Tree.Control>
          <Tree.Control data-testid="aria-hidden-cell">
            <span aria-hidden="true">
              <button type="button">ARIA hidden</button>
            </span>
          </Tree.Control>
          <Tree.Control>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Control>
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
        expect.stringContaining('A <Tree.Control> holds no element that can take focus.'),
      );
    });

    it('reaches a visible control inside a hidden cell', async () => {
      await render(
        <SingleRowTree>
          <Tree.Control style={{ visibility: 'hidden' }}>
            <button type="button" style={{ visibility: 'visible' }} data-testid="visible">
              Visible
            </button>
          </Tree.Control>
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
            <Tree.Control>
              <button type="button">Hidden</button>
            </Tree.Control>
          </div>
          <Tree.Control>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Control>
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
            <Tree.Control slot="first">
              <button type="button" data-testid="first">
                First
              </button>
            </Tree.Control>
            <Tree.Control slot="second">
              <button type="button" data-testid="second">
                Second
              </button>
            </Tree.Control>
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
          <Tree.Control>
            <button type="button" data-testid="action">
              Action
            </button>
          </Tree.Control>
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
    });

    it.skipIf(isJSDOM).each(['ltr', 'rtl'] as const)(
      'scrolls a control reached with the arrows into view horizontally (%s)',
      async (direction) => {
        function renderRow(item: Item) {
          return (
            <Tree.Item
              itemId={item.id}
              data-testid={`row-${item.id}`}
              style={{ width: 600, display: 'flex', height: 28 }}
            >
              <Tree.Summary>{item.label}</Tree.Summary>
              <Tree.Control style={{ marginInlineStart: 'auto' }}>
                <button type="button" data-testid={`action-${item.id}`}>
                  Info
                </button>
              </Tree.Control>
            </Tree.Item>
          );
        }
        await render(
          <DirectionProvider direction={direction}>
            <div dir={direction}>
              <Tree.ControlProvider>
                <Tree.Root items={FLAT_ITEMS}>
                  <div data-testid="scroller" style={{ width: 200, height: 40, overflow: 'auto' }}>
                    <Tree.List aria-label="Files">{renderRow}</Tree.List>
                  </div>
                </Tree.Root>
              </Tree.ControlProvider>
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
        id: `file-${index}`,
        label: `File ${index}`,
      }));

      function isInScrollport(element: HTMLElement, scroller: HTMLElement) {
        const rect = element.getBoundingClientRect();
        const top = scroller.getBoundingClientRect().top + scroller.clientTop;
        return rect.bottom > top && rect.top < top + scroller.clientHeight;
      }

      async function renderScrolledAwayGrid() {
        await render(
          <Tree.ControlProvider>
            <Tree.Root items={MANY_ITEMS}>
              <div data-testid="scroller" style={{ height: 100, overflow: 'auto' }}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item
                      itemId={item.id}
                      data-testid={`row-${item.id}`}
                      style={{ display: 'flex', height: 28 }}
                    >
                      <Tree.Summary data-testid={`summary-${item.id}`}>{item.label}</Tree.Summary>
                      <Tree.Control>
                        <button type="button" data-testid={`action-${item.id}`}>
                          Info
                        </button>
                      </Tree.Control>
                    </Tree.Item>
                  )}
                </Tree.List>
              </div>
            </Tree.Root>
          </Tree.ControlProvider>,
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

    it.each(['row', 'control cell'] as const)(
      'does not navigate when a %s keydown handler prevents the Base UI handler',
      async (part) => {
        const preventArrowDown = (
          event: React.KeyboardEvent & { preventBaseUIHandler: () => void },
        ) => {
          if (event.key === 'ArrowDown') {
            event.preventBaseUIHandler();
          }
        };
        await render(
          <Tree.ControlProvider>
            <Tree.Root items={FLAT_ITEMS}>
              <Tree.List>
                {(item: TreeDefaultItem) => (
                  <Tree.Item
                    itemId={item.id}
                    onKeyDown={part === 'row' ? preventArrowDown : undefined}
                  >
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Control onKeyDown={part === 'row' ? undefined : preventArrowDown}>
                      <button type="button">Open {item.label}</button>
                    </Tree.Control>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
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
    function TabTree(props: { children?: React.ReactNode }) {
      return (
        <React.Fragment>
          <button type="button">Before</button>
          <Tree.ControlProvider>
            <Tree.Root items={ITEMS} multiple="opt-in">
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item itemId={item.id} data-testid={`tab-row-${item.id}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Control>
                      <button type="button" data-testid={`tab-edit-${item.id}`}>
                        Edit
                      </button>
                    </Tree.Control>
                    <Tree.Control>
                      <button type="button" data-testid={`tab-action-${item.id}`}>
                        Info
                      </button>
                    </Tree.Control>
                    {props.children}
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
          <button type="button">After</button>
        </React.Fragment>
      );
    }

    it('walks the controls of the tab stop row, then leaves the tree', async () => {
      const { user } = await render(<TabTree />);

      expect(screen.getByTestId('tab-edit-music')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('tab-action-music')).toHaveAttribute('tabindex', '-1');

      await user.tab();
      expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-row-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-edit-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-action-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      await user.tab({ shift: true });
      expect(screen.getByTestId('tab-action-documents')).toHaveFocus();
    });

    it('moves the tab stop controls with the focused row', async () => {
      const { user } = await render(<TabTree />);

      act(() => screen.getByTestId('tab-row-documents').focus());
      press(screen.getByTestId('tab-row-documents'), 'ArrowDown');

      expect(screen.getByTestId('tab-action-music')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('tab-action-documents')).toHaveAttribute('tabindex', '-1');

      await user.tab();
      expect(screen.getByTestId('tab-edit-music')).toHaveFocus();
    });

    it('keeps the tab stop on the last focused row after focus leaves the tree', async () => {
      const { user } = await render(<TabTree />);

      act(() => screen.getByTestId('tab-action-music').focus());
      act(() => screen.getByRole('button', { name: 'After' }).focus());

      expect(screen.getByTestId('tab-row-music')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('tab-row-documents')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('tab-action-documents')).toHaveAttribute('tabindex', '-1');

      act(() => screen.getByRole('button', { name: 'Before' }).focus());
      await user.tab();
      expect(screen.getByTestId('tab-row-music')).toHaveFocus();
    });

    it('lets a control leave the tab sequence with tabIndex={-1}', async () => {
      const { user } = await render(
        <TabTree>
          <Tree.Control>
            <button type="button" tabIndex={-1} data-testid="opted-out">
              Opted out
            </button>
          </Tree.Control>
        </TabTree>,
      );

      // The first one is in the row with the tab stop.
      const [documentsOptedOut] = screen.getAllByTestId('opted-out');
      expect(screen.getByTestId('tab-action-documents')).toHaveAttribute('tabindex', '0');
      expect(documentsOptedOut).toHaveAttribute('tabindex', '-1');

      act(() => screen.getByTestId('tab-action-documents').focus());
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      // The arrows still reach it.
      const action = screen.getByTestId('tab-action-documents');
      act(() => action.focus());
      press(action, 'ArrowRight');
      expect(documentsOptedOut).toHaveFocus();
    });

    it('follows the tabIndex the author changes while the row is out of the tab sequence', async () => {
      function OptOutTree(props: { tabIndex: number }) {
        return (
          <TabTree>
            <Tree.Control>
              <button type="button" tabIndex={props.tabIndex} data-testid="opt-out">
                Opt out
              </button>
            </Tree.Control>
          </TabTree>
        );
      }

      const { setProps, user } = await render(<OptOutTree tabIndex={0} />);
      const musicOptOut = screen.getAllByTestId('opt-out')[1];
      expect(musicOptOut).toHaveAttribute('tabindex', '-1');

      await setProps({ tabIndex: -1 });
      await flushMicrotasks();
      act(() => screen.getByTestId('tab-action-music').focus());
      expect(musicOptOut).toHaveAttribute('tabindex', '-1');
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();

      await setProps({ tabIndex: 0 });
      await flushMicrotasks();
      act(() => screen.getByTestId('tab-action-music').focus());
      await user.tab();
      expect(musicOptOut).toHaveFocus();
    });

    it.skipIf(isJSDOM)('walks an editable element as the control of its cell', async () => {
      const { user } = await render(
        <TabTree>
          <Tree.Control>
            <div contentEditable aria-label="Note" data-testid="note" />
          </Tree.Control>
        </TabTree>,
      );

      // The first one is in the row with the tab stop.
      const [documentsNote, musicNote] = screen.getAllByTestId('note');
      expect(documentsNote).toHaveAttribute('tabindex', '0');
      expect(musicNote).toHaveAttribute('tabindex', '-1');

      act(() => screen.getByTestId('tab-action-documents').focus());
      await user.tab();
      expect(documentsNote).toHaveFocus();
      await user.tab();
      expect(screen.getByRole('button', { name: 'After' })).toHaveFocus();
    });

    it('updates controls added after mount', async () => {
      function DynamicControls() {
        const [showAction, setShowAction] = React.useState(false);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setShowAction(true)}>
              Add action
            </button>
            <Tree.ControlProvider>
              <Tree.Root items={ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item itemId={item.id} data-testid={`dynamic-row-${item.id}`}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      {showAction && item.id === 'music' ? (
                        <Tree.Control>
                          <button type="button" data-testid="dynamic-action">
                            Info
                          </button>
                        </Tree.Control>
                      ) : null}
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ControlProvider>
          </React.Fragment>
        );
      }

      await render(<DynamicControls />);
      fireEvent.click(screen.getByRole('button', { name: 'Add action' }));
      const action = screen.getByTestId('dynamic-action');
      expect(action).toHaveAttribute('tabindex', '-1');

      const row = screen.getByTestId('dynamic-row-music');
      act(() => row.focus());
      expect(action).toHaveAttribute('tabindex', '0');
      press(row, 'ArrowRight');
      press(row.querySelector('[role="rowheader"]')!, 'ArrowRight');
      expect(action).toHaveFocus();
    });

    it('updates a control that swaps its element', async () => {
      function SwapTree() {
        const [link, setLink] = React.useState(false);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setLink(true)}>
              Swap
            </button>
            <Tree.ControlProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item itemId={item.id}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Control>
                        {link ? (
                          <a href={`#${item.id}`} data-testid={`control-${item.id}`}>
                            Open
                          </a>
                        ) : (
                          <button type="button" data-testid={`control-${item.id}`}>
                            Open
                          </button>
                        )}
                      </Tree.Control>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ControlProvider>
          </React.Fragment>
        );
      }

      await render(<SwapTree />);
      expect(screen.getByTestId('control-music')).toHaveAttribute('tabindex', '-1');

      fireEvent.click(screen.getByRole('button', { name: 'Swap' }));
      await flushMicrotasks();

      expect(screen.getByTestId('control-music').localName).toBe('a');
      expect(screen.getByTestId('control-music')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('control-documents')).toHaveAttribute('tabindex', '0');
    });

    it('updates a control that swaps its element inside an open shadow root', async () => {
      function ShadowButton(props: { testId: string }) {
        const setHost = React.useCallback(
          (host: HTMLSpanElement | null) => {
            if (host == null || host.shadowRoot != null) {
              return;
            }
            const button = host.ownerDocument.createElement('button');
            button.dataset.testid = props.testId;
            host.attachShadow({ mode: 'open' }).append(button);
          },
          [props.testId],
        );
        return <span ref={setHost} />;
      }

      await render(
        <Tree.ControlProvider>
          <Tree.Root items={FLAT_ITEMS}>
            <Tree.List aria-label="Files">
              {(item: Item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Control>
                    <ShadowButton testId={`shadow-${item.id}`} />
                  </Tree.Control>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );

      const host = Array.from(document.querySelectorAll('span')).find(
        (element) => element.shadowRoot?.querySelector('[data-testid="shadow-music"]') != null,
      )!;
      const initial = host.shadowRoot!.querySelector('button')!;
      expect(initial).toHaveAttribute('tabindex', '-1');

      const replacement = document.createElement('a');
      replacement.href = '#music';
      act(() => initial.replaceWith(replacement));
      await flushMicrotasks();

      expect(replacement).toHaveAttribute('tabindex', '-1');
    });

    it('updates a link that gets its href after mount', async () => {
      function LoadingLinks() {
        const [loaded, setLoaded] = React.useState(false);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setLoaded(true)}>
              Load
            </button>
            <Tree.ControlProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item itemId={item.id}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Control>
                        <a
                          href={loaded ? `#${item.id}` : undefined}
                          data-testid={`link-${item.id}`}
                        >
                          Open
                        </a>
                      </Tree.Control>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ControlProvider>
          </React.Fragment>
        );
      }

      // A link without `href` can't take focus, which the cell warns about until it loads.
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(<LoadingLinks />);
      expect(screen.getByTestId('link-music')).not.toHaveAttribute('tabindex');

      fireEvent.click(screen.getByRole('button', { name: 'Load' }));
      await flushMicrotasks();

      expect(screen.getByTestId('link-music')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('link-documents')).toHaveAttribute('tabindex', '0');
    });

    it('drops the tabindex it gave a link that loses its href', async () => {
      function UnloadingLinks() {
        const [loaded, setLoaded] = React.useState(true);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setLoaded(false)}>
              Unload
            </button>
            <Tree.ControlProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item itemId={item.id}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Control>
                        <a
                          href={loaded ? `#${item.id}` : undefined}
                          data-testid={`link-${item.id}`}
                        >
                          Open
                        </a>
                      </Tree.Control>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ControlProvider>
          </React.Fragment>
        );
      }

      await render(<UnloadingLinks />);
      expect(screen.getByTestId('link-documents')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('link-music')).toHaveAttribute('tabindex', '-1');

      fireEvent.click(screen.getByRole('button', { name: 'Unload' }));
      await flushMicrotasks();

      expect(screen.getByTestId('link-documents')).not.toHaveAttribute('tabindex');
      expect(screen.getByTestId('link-music')).not.toHaveAttribute('tabindex');
    });

    it('updates a control assigned to a slot after mount', async () => {
      function SlottedControl() {
        const [slot, setSlot] = React.useState('other');
        const setHost = React.useCallback((host: HTMLSpanElement | null) => {
          if (host == null || host.shadowRoot != null) {
            return;
          }
          const slotElement = host.ownerDocument.createElement('slot');
          slotElement.name = 'control';
          host.attachShadow({ mode: 'open' }).append(slotElement);
        }, []);
        return (
          <React.Fragment>
            <button type="button" onClick={() => setSlot('control')}>
              Assign
            </button>
            <Tree.ControlProvider>
              <Tree.Root items={FLAT_ITEMS}>
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item itemId={item.id}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Control>
                        <span ref={setHost}>
                          <button type="button" slot={slot} data-testid={`slotted-${item.id}`}>
                            Open
                          </button>
                        </span>
                      </Tree.Control>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ControlProvider>
          </React.Fragment>
        );
      }

      // Until it's assigned, the button isn't rendered, which the cell warns about.
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      await render(<SlottedControl />);
      expect(screen.getByTestId('slotted-music')).not.toHaveAttribute('tabindex');

      fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
      await flushMicrotasks();

      expect(screen.getByTestId('slotted-music')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('slotted-documents')).toHaveAttribute('tabindex', '0');
    });

    it('walks a Switch, a Select trigger and a Combobox input with Tab, and moves between them with the arrows', async () => {
      const { user } = await render(
        <React.Fragment>
          <Tree.ControlProvider>
            <Tree.Root items={FLAT_ITEMS}>
              <Tree.List aria-label="Files">
                {(item: Item) => (
                  <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Control>
                      <Switch.Root aria-label={`Sync ${item.label}`} />
                    </Tree.Control>
                    <Tree.Control>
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
                    </Tree.Control>
                    <Tree.Control>
                      <Combobox.Root items={['Alice', 'Bob']}>
                        <Combobox.Input aria-label={`Owner of ${item.label}`} />
                        <Combobox.Trigger aria-label="Open owners" />
                      </Combobox.Root>
                    </Tree.Control>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
          <button type="button">After</button>
        </React.Fragment>,
      );

      const sync = screen.getByRole('switch', { name: 'Sync Documents' });
      const status = screen.getByRole('combobox', { name: 'Status of Documents' });
      const owner = screen.getByRole('combobox', { name: 'Owner of Documents' });
      for (const name of ['Sync Music']) {
        expect(screen.getByRole('switch', { name })).toHaveAttribute('tabindex', '-1');
      }
      expect(screen.getByRole('combobox', { name: 'Status of Music' })).toHaveAttribute(
        'tabindex',
        '-1',
      );
      expect(screen.getByRole('combobox', { name: 'Owner of Music' })).toHaveAttribute(
        'tabindex',
        '-1',
      );

      act(() => screen.getByTestId('row-documents').focus());
      await user.tab();
      expect(sync).toHaveFocus();
      await user.tab();
      expect(status).toHaveFocus();
      await user.tab();
      expect(owner).toHaveFocus();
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

      // Down from the switch moves to the switch of the next row, which takes the tab stop.
      act(() => sync.focus());
      press(sync, 'ArrowDown');
      expect(screen.getByRole('switch', { name: 'Sync Music' })).toHaveFocus();
      expect(screen.getByRole('switch', { name: 'Sync Music' })).toHaveAttribute('tabindex', '0');
      expect(sync).toHaveAttribute('tabindex', '-1');
      // The combobox took its trigger out of the tab order after it mounted.
      for (const trigger of screen.getAllByRole('button', { name: 'Open owners' })) {
        expect(trigger).toHaveAttribute('tabindex', '-1');
      }
    });

    it.skipIf(isJSDOM)('moves Tab from a popup to the next control of its row', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      await render(
        <React.Fragment>
          <SingleRowTree>
            <Tree.Control>
              <Select.Root multiple defaultValue={['a']}>
                <Select.Trigger data-testid="trigger">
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
            </Tree.Control>
            <Tree.Control>
              <button type="button" data-testid="next">
                Add
              </button>
            </Tree.Control>
          </SingleRowTree>
          <button type="button">After</button>
        </React.Fragment>,
      );

      const trigger = screen.getByTestId('trigger');
      act(() => trigger.focus());
      await act(async () => {
        await browserUser.keyboard('{ArrowDown}');
      });
      await vi.waitFor(() => expect(screen.getByRole('listbox')).toBeInTheDocument());
      await act(async () => {
        await browserUser.keyboard('{Tab}');
      });

      await vi.waitFor(() => expect(screen.getByTestId('next')).toHaveFocus());
    });
  });

  describe('disabled state', () => {
    it.each([
      { source: 'tree', disabled: true, items: FLAT_ITEMS },
      {
        source: 'item',
        disabled: false,
        items: [{ ...FLAT_ITEMS[0], disabled: true }, FLAT_ITEMS[1]],
      },
    ])(
      'takes the controls out of the tab order while the $source is disabled',
      async ({ disabled, items }) => {
        await render(
          <Tree.ControlProvider>
            <Tree.Root items={items} disabled={disabled} itemFocusableWhenDisabled>
              <Tree.List>
                {(item: TreeDefaultItem) => (
                  <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Control data-testid={`cell-${item.id}`}>
                      <button type="button" data-testid={`action-${item.id}`}>
                        Action
                      </button>
                    </Tree.Control>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
        );

        expect(screen.getByTestId('cell-documents')).toHaveAttribute('data-disabled');
        expect(screen.getByTestId('action-documents')).toHaveAttribute('tabindex', '-1');
      },
    );
  });

  describe('presses', () => {
    it('ignores presses and focus in content a row portals elsewhere', async () => {
      const onItemHighlighted = vi.fn();
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={FLAT_ITEMS} multiple="opt-in" onItemHighlighted={onItemHighlighted}>
            <Tree.List>
              {(item: Item) => (
                <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                  <Tree.Summary>
                    {item.label}
                    {item.id === 'documents'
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
        </Tree.ControlProvider>,
      );

      fireEvent.click(screen.getByTestId('popup'));
      act(() => screen.getByRole('button', { name: 'Close' }).focus());

      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-selected', 'false');
      expect(onItemHighlighted).not.toHaveBeenCalled();
    });

    it('does not select a row when a nested label or disabled control is pressed', async () => {
      const onSelectedItemsChange = vi.fn();
      await render(
        <Tree.ControlProvider>
          <Tree.Root
            items={[{ id: 'music', label: 'Music' }]}
            multiple="opt-in"
            onSelectedItemsChange={onSelectedItemsChange}
          >
            <Tree.List>
              {(item: Item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Summary data-testid="summary">{item.label}</Tree.Summary>
                  <Tree.Control>
                    <label>
                      <input type="checkbox" /> Native option
                    </label>
                  </Tree.Control>
                  <Tree.Control>
                    <button type="button" disabled>
                      Disabled action
                    </button>
                  </Tree.Control>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );

      fireEvent.click(screen.getByText('Native option'));
      fireEvent.mouseDown(screen.getByRole('button', { name: 'Disabled action' }));
      fireEvent.click(screen.getByRole('button', { name: 'Disabled action' }));
      expect(onSelectedItemsChange).not.toHaveBeenCalled();

      fireEvent.click(screen.getByTestId('summary'));
      expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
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
        { id: '1', label: 'One' },
        { id: '2', label: 'Two' },
      ];

      function TreeWithButtons(props: { onAction?: (() => void) | undefined }) {
        return (
          <Tree.ControlProvider>
            <Tree.Root items={NESTED_ITEMS} multiple="opt-in">
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item itemId={item.id} data-testid={`item-${item.id}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                    <Tree.Control>
                      <button
                        type="button"
                        data-testid={`action-${item.id}`}
                        onClick={props.onAction}
                      >
                        Actions
                      </button>
                    </Tree.Control>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
        );
      }

      it('leaves Space to the button instead of toggling the row', async () => {
        await render(<TreeWithButtons />);

        const button = screen.getByTestId('action-1');
        act(() => button.focus());

        const event = fireEvent.keyDown(button, { key: ' ' });

        // Not `preventDefault`ed, so the browser still activates the button…
        expect(event).toBe(true);
        // …and the row's selection is untouched.
        expect(screen.getByTestId('item-1')).toHaveAttribute('aria-selected', 'false');
      });

      it('leaves click activation to the button', async () => {
        const onAction = vi.fn();
        await render(<TreeWithButtons onAction={onAction} />);

        fireEvent.click(screen.getByTestId('action-1'));

        expect(onAction).toHaveBeenCalledOnce();
        expect(screen.getByTestId('item-1')).toHaveAttribute('aria-selected', 'false');
      });

      it('does not expand a row when clicking the button', async () => {
        await render(
          <Tree.ControlProvider>
            <Tree.Root
              items={[
                { id: 'parent', label: 'Parent', children: [{ id: 'child', label: 'Child' }] },
              ]}
              expandOnClick
            >
              <Tree.List>
                {(item: Item) => (
                  <Tree.Item itemId={item.id} data-testid={`item-${item.id}`}>
                    <Tree.Summary data-testid={`summary-${item.id}`}>{item.label}</Tree.Summary>
                    <Tree.Control>
                      <button type="button" data-testid={`action-${item.id}`}>
                        Actions
                      </button>
                    </Tree.Control>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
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
              <Tree.Control>
                <button type="button" data-testid="retry" onClick={() => setFailed(false)}>
                  Retry
                </button>
              </Tree.Control>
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
              <Tree.Control data-testid="cell">
                {swapped ? (
                  replacement
                ) : (
                  <button type="button" data-testid="swap" onClick={() => setSwapped(true)}>
                    Swap
                  </button>
                )}
              </Tree.Control>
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

    it('leaves focus where it moved before the recovery frame', async () => {
      function RetryTree() {
        const [failed, setFailed] = React.useState(true);
        return (
          <React.Fragment>
            <SingleRowTree>
              <Tree.Control>
                {failed ? (
                  <button type="button" data-testid="retry" onClick={() => setFailed(false)}>
                    Retry
                  </button>
                ) : null}
              </Tree.Control>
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
              <Tree.Control>
                {swapped ? null : (
                  <button type="button" data-testid="swap">
                    Swap
                  </button>
                )}
              </Tree.Control>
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
        { id: 'documents', label: 'Documents' },
        { id: 'music', label: 'Music' },
        { id: 'archive', label: 'Archive', children: [{ id: 'old', label: 'Old' }] },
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
            <Tree.ControlProvider>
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
                    <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                      <Tree.Summary>{item.label}</Tree.Summary>
                      <Tree.Control>
                        <Menu.Root>
                          <Menu.Trigger data-testid={`menu-${item.id}`}>Actions</Menu.Trigger>
                          <Menu.Portal>
                            <Menu.Positioner>
                              <Menu.Popup>
                                <Menu.Item
                                  onClick={() =>
                                    actionsRef.current?.applyTransaction((transaction) =>
                                      transaction.remove(item.id),
                                    )
                                  }
                                >
                                  Delete
                                </Menu.Item>
                                <Menu.Item
                                  onClick={() =>
                                    actionsRef.current?.applyTransaction((transaction) =>
                                      transaction.move(item.id, { parentId: 'archive' }),
                                    )
                                  }
                                >
                                  Archive
                                </Menu.Item>
                              </Menu.Popup>
                            </Menu.Positioner>
                          </Menu.Portal>
                        </Menu.Root>
                      </Tree.Control>
                    </Tree.Item>
                  )}
                </Tree.List>
              </Tree.Root>
            </Tree.ControlProvider>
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

      it('focuses the tree container when Delete in the menu of the last row empties the tree', async () => {
        const { user } = await render(
          <MenuTree items={[{ id: 'documents', label: 'Documents' }]} />,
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
          <Tree.ControlProvider>
            <Tree.Root defaultItems={MENU_ITEMS} actionsRef={actionsRef}>
              <Tree.List aria-label="Files">
                {(item: MenuItem) => (
                  <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                    <Tree.Summary>{item.label}</Tree.Summary>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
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
    it('throws when Tree.Control renders in a plain Tree.Root', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const view = render(
        <Tree.Root items={FLAT_ITEMS}>
          <Tree.List>
            {(item) => (
              <Tree.Item itemId={item.id}>
                <Tree.Summary>{item.label}</Tree.Summary>
                <Tree.Control />
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );
      await expect(view).rejects.toThrow(
        /<Tree\.Control> must be placed in a <Tree\.Root> wrapped in <Tree\.ControlProvider>/,
      );
    });
  });

  describe('deep hierarchies', () => {
    it('walks hierarchies deeper than the call stack', async () => {
      const depth = 20000;
      let root: Item = { id: `n${depth - 1}`, label: 'Needle' };
      for (let index = depth - 2; index >= 0; index -= 1) {
        root = { id: `n${index}`, label: `Node ${index}`, children: [root] };
      }
      const actionsRef = React.createRef<Tree.Root.Actions | null>();
      const onSelectedItemsChange = vi.fn();
      const renderTree = (filterValue: string) => (
        <Tree.FilterProvider value={filterValue}>
          <Tree.ControlProvider>
            <Tree.Root
              items={[root]}
              multiple="opt-in"
              actionsRef={actionsRef}
              onSelectedItemsChange={onSelectedItemsChange}
            >
              {null}
            </Tree.Root>
          </Tree.ControlProvider>
        </Tree.FilterProvider>
      );
      const view = await render(renderTree(''));

      act(() => actionsRef.current!.setItemSelection('n0', true));
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toHaveLength(depth);

      await view.rerender(renderTree('needle'));
      expect(actionsRef.current!.isItemExpanded('n0')).toBe(true);
      expect(actionsRef.current!.isItemExpanded(`n${depth - 2}`)).toBe(true);
    });
  });
});
