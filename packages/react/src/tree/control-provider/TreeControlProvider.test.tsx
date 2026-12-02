import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@mui/internal-test-utils';
import { createRenderer, isJSDOM, waitSingleFrame } from '#test-utils';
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

function press(element: HTMLElement, key: string) {
  fireEvent.keyDown(element, { key });
}

interface NestedItem {
  id: string;
  label: string;
  children?: NestedItem[];
}

const NESTED_ITEMS: NestedItem[] = [
  { id: '1', label: 'One' },
  { id: '2', label: 'Two' },
];

function nestedRow(itemId: string): HTMLElement {
  return screen.getByTestId(`item-${itemId}`);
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
            <Tree.Cell>{item.label}</Tree.Cell>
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
    const items: Tree.DefaultItem[] = [
      { id: 'documents', label: 'Documents', children: [{ id: 'resume', label: 'Resume' }] },
      { id: 'music', label: 'Music' },
    ];

    it('renders a treegrid whose rows have a cell named from its content', async () => {
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={items} multiple="opt-in">
            <Tree.List aria-label="Files">
              {(item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Cell>
                    <Tree.RowCheckbox />
                    {item.label}
                    <Tree.CellButton>Info</Tree.CellButton>
                  </Tree.Cell>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );

      expect(screen.getByRole('treegrid', { name: 'Files' })).toBeInTheDocument();
      expect(screen.getAllByRole('row')).toHaveLength(2);
      expect(screen.getByRole('row', { name: 'Documents' })).toBeInTheDocument();
      expect(screen.getAllByRole('gridcell')).toHaveLength(2);
      // Keeps the visible text of its controls in its name (label in name).
      expect(screen.getByRole('gridcell', { name: /Documents.*Info/ })).toBeInTheDocument();
      // A single column that is always rendered needs no column metadata.
      expect(screen.getAllByRole('gridcell')[0]).not.toHaveAttribute('aria-colindex');
      expect(screen.queryByRole('treeitem')).toBeNull();
    });

    it('names the expansion trigger by its action and keeps it out of the controls', async () => {
      await render(<TestTree />);

      // Without the item's name, which the cell's own name already includes.
      const trigger = screen.getByRole('button', { name: 'Expand' });
      expect(trigger).toHaveAttribute('tabindex', '-1');

      fireEvent.click(trigger);

      expect(trigger).toHaveAccessibleName('Collapse');
      // The row carries the state; the trigger's label already names the action.
      expect(trigger).not.toHaveAttribute('aria-expanded');
      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-expanded', 'true');
    });

    it('lets aria-label replace the built-in control names', async () => {
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={ITEMS} multiple="opt-in">
            <Tree.List aria-label="Files">
              {(item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Cell>
                    <Tree.RowCheckbox aria-label={`Sélectionner ${item.label}`} />
                    <Tree.ItemExpansionTrigger
                      render={(props, state) => (
                        <button
                          {...props}
                          aria-label={`${state.expanded ? 'Réduire' : 'Développer'} ${item.label}`}
                        />
                      )}
                    />
                    {item.label}
                  </Tree.Cell>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );

      const trigger = screen.getByRole('button', { name: 'Développer Documents' });
      expect(screen.getByRole('checkbox', { name: 'Sélectionner Documents' })).toBeInTheDocument();

      fireEvent.click(trigger);
      expect(trigger).toHaveAccessibleName('Réduire Documents');
    });

    it('updates row and control names when an item label changes', async () => {
      function Example({ label }: { label: string }) {
        return (
          <Tree.ControlProvider>
            <Tree.Root
              items={[
                {
                  id: 'documents',
                  label,
                  children: [{ id: 'child', label: 'Child' }],
                },
              ]}
              multiple="opt-in"
            >
              <Tree.List>
                {(item: Item) =>
                  item.id === 'documents' ? (
                    <Tree.Item itemId="documents">
                      <Tree.Cell>
                        <Tree.ItemExpansionTrigger />
                        <Tree.RowCheckbox />
                        {item.label}
                      </Tree.Cell>
                    </Tree.Item>
                  ) : null
                }
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
        );
      }

      const { rerender } = await render(<Example label="Documents" />);
      expect(screen.getByRole('row')).toHaveAccessibleName('Documents');
      expect(screen.getByRole('checkbox')).toHaveAccessibleName('Select Documents');

      await rerender(<Example label="Docs" />);
      expect(screen.getByRole('row')).toHaveAccessibleName('Docs');
      expect(screen.getByRole('checkbox')).toHaveAccessibleName('Select Docs');
    });
  });

  describe('highlight reason', () => {
    it('reports pointer focus on an item control with the pointer reason', async () => {
      const onItemHighlighted = vi.fn();
      await render(<TestTree onItemHighlighted={onItemHighlighted} />);

      const documents = screen.getByTestId('row-documents');
      const musicCheckbox = screen.getByTestId('checkbox-music');
      act(() => documents.focus());
      onItemHighlighted.mockClear();

      fireEvent.mouseDown(musicCheckbox);
      act(() => musicCheckbox.focus());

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

      const checkbox = screen.getByTestId('checkbox-documents');
      const trigger = screen.getByRole('button', { name: 'Collapse' });
      act(() => checkbox.focus());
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
                    <Tree.Cell>
                      {item.label}
                      <button type="button" disabled data-testid={`disabled-${item.id}`}>
                        Disabled action
                      </button>
                    </Tree.Cell>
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

    it('expands, then moves through the controls without wrapping', async () => {
      await render(<TestTree />);

      const row = screen.getByTestId('row-documents');
      const checkbox = screen.getByTestId('checkbox-documents');
      const action = screen.getByTestId('action-documents');

      act(() => row.focus());
      press(row, 'ArrowRight');
      expect(row).toHaveAttribute('aria-expanded', 'true');
      expect(row).toHaveFocus();

      press(row, 'ArrowRight');
      expect(checkbox).toHaveFocus();

      press(checkbox, 'ArrowRight');
      expect(action).toHaveFocus();

      expect(fireEvent.keyDown(action, { key: 'ArrowRight' })).toBe(false);
      expect(action).toHaveFocus();

      press(action, 'ArrowLeft');
      expect(checkbox).toHaveFocus();

      press(checkbox, 'ArrowLeft');
      expect(row).toHaveFocus();

      press(row, 'ArrowLeft');
      expect(row).toHaveAttribute('aria-expanded', 'false');
      expect(row).toHaveFocus();
    });

    it('does not enter the controls with the backward arrow on a root row', async () => {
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

      const checkbox = screen.getByTestId('checkbox-documents');
      act(() => checkbox.focus());
      expect(fireEvent.keyDown(checkbox, { key: 'ArrowRight', metaKey: true })).toBe(true);
      expect(fireEvent.keyDown(checkbox, { key: 'ArrowDown', shiftKey: true })).toBe(true);
      expect(checkbox).toHaveFocus();
    });

    it('moves to another row with vertical arrows from a control', async () => {
      await render(<TestTree />);

      const action = screen.getByTestId('action-documents');
      act(() => action.focus());
      press(action, 'ArrowDown');

      expect(screen.getByTestId('row-music')).toHaveFocus();
    });

    it('moves to the first and last control with Home and End', async () => {
      await render(<TestTree />);

      const checkbox = screen.getByTestId('checkbox-music');
      const action = screen.getByTestId('action-music');
      act(() => action.focus());
      press(action, 'Home');
      expect(checkbox).toHaveFocus();

      press(checkbox, 'End');
      expect(action).toHaveFocus();
    });

    it('keeps typeahead and selection on the row', async () => {
      await render(<TestTree />);

      const action = screen.getByTestId('action-documents');
      act(() => action.focus());
      expect(fireEvent.keyDown(action, { key: 'm' })).toBe(true);
      expect(fireEvent.keyDown(action, { key: ' ' })).toBe(true);

      expect(action).toHaveFocus();
      expect(screen.getByTestId('row-documents')).toHaveAttribute('aria-selected', 'false');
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
                <Tree.CellButton data-testid="action">Action</Tree.CellButton>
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
          <Tree.CellButton
            data-testid="action"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
              }
            }}
          >
            Close
          </Tree.CellButton>
        </SingleRowTree>,
      );

      const action = screen.getByTestId('action');
      act(() => action.focus());
      press(action, 'Escape');

      expect(action).toHaveFocus();
    });

    it('skips disabled and hidden controls', async () => {
      await render(
        <SingleRowTree>
          <fieldset disabled>
            <Tree.CellButton data-testid="fieldset-disabled">Disabled</Tree.CellButton>
          </fieldset>
          <span hidden>
            <Tree.CellButton>Hidden</Tree.CellButton>
          </span>
          <span aria-hidden="true">
            <Tree.CellButton>ARIA hidden</Tree.CellButton>
          </span>
          <span ref={(element) => element?.setAttribute('inert', '')}>
            <Tree.CellButton>Inert</Tree.CellButton>
          </span>
          <Tree.CellButton data-testid="action">Action</Tree.CellButton>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');

      expect(screen.getByTestId('action')).toHaveFocus();
    });

    it('reaches a visible control inside a hidden ancestor', async () => {
      await render(
        <SingleRowTree>
          <span style={{ visibility: 'hidden' }}>
            <Tree.CellButton data-testid="hidden">Hidden</Tree.CellButton>
            <Tree.CellButton style={{ visibility: 'visible' }} data-testid="visible">
              Visible
            </Tree.CellButton>
          </span>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');

      expect(screen.getByTestId('visible')).toHaveFocus();
    });

    it('follows slot assignment to order controls in a shadow root', async () => {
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
            <Tree.CellButton slot="first" data-testid="first">
              First
            </Tree.CellButton>
            <Tree.CellButton slot="second" data-testid="second">
              Second
            </Tree.CellButton>
          </ReversedSlots>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      expect(screen.getByTestId('second')).toHaveFocus();

      press(screen.getByTestId('second'), 'ArrowRight');
      expect(screen.getByTestId('first')).toHaveFocus();
    });

    it('leaves unregistered focusable elements out of the navigation', async () => {
      await render(
        <SingleRowTree>
          <button type="button" data-testid="plain">
            Plain
          </button>
          <Tree.CellButton data-testid="action">Action</Tree.CellButton>
        </SingleRowTree>,
      );

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      expect(screen.getByTestId('action')).toHaveFocus();

      const plain = screen.getByTestId('plain');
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

      expect(screen.getByTestId('checkbox-music')).toHaveFocus();
    });

    it.skipIf(isJSDOM).each(['ltr', 'rtl'] as const)(
      'scrolls a control reached with the arrows into view horizontally (%s)',
      async (direction) => {
        function renderRow(item: Item) {
          return (
            <Tree.Item itemId={item.id} data-testid={`row-${item.id}`} style={{ width: 600 }}>
              <Tree.Cell style={{ display: 'flex', height: 28 }}>
                {item.label}
                <Tree.CellButton
                  data-testid={`action-${item.id}`}
                  style={{ marginInlineStart: 'auto' }}
                >
                  Info
                </Tree.CellButton>
              </Tree.Cell>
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
        act(() => row.focus());
        const scrollTop = scroller.scrollTop;
        press(row, direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight');

        expect(action).toHaveFocus();
        const scrollerRect = scroller.getBoundingClientRect();
        const actionRect = action.getBoundingClientRect();
        expect(actionRect.left).toBeGreaterThanOrEqual(scrollerRect.left);
        expect(actionRect.right).toBeLessThanOrEqual(scrollerRect.left + scroller.clientWidth + 1);
        expect(scroller.scrollTop).toBe(scrollTop);
      },
    );

    it.skipIf(isJSDOM)(
      'scrolls a control into view in a container that only scrolls horizontally',
      async () => {
        await render(
          <Tree.ControlProvider>
            <Tree.Root items={FLAT_ITEMS}>
              <div
                data-testid="scroller"
                style={{ width: 200, overflowX: 'auto', overflowY: 'hidden' }}
              >
                <Tree.List aria-label="Files">
                  {(item: Item) => (
                    <Tree.Item
                      itemId={item.id}
                      data-testid={`row-${item.id}`}
                      style={{ width: 600 }}
                    >
                      <Tree.Cell style={{ display: 'flex', height: 28 }}>
                        {item.label}
                        <Tree.CellButton
                          data-testid={`action-${item.id}`}
                          style={{ marginInlineStart: 'auto' }}
                        >
                          Info
                        </Tree.CellButton>
                      </Tree.Cell>
                    </Tree.Item>
                  )}
                </Tree.List>
              </div>
            </Tree.Root>
          </Tree.ControlProvider>,
        );

        const scroller = screen.getByTestId('scroller');
        const row = screen.getByTestId('row-documents');
        act(() => row.focus());
        expect(scroller.scrollLeft).toBe(0);
        press(row, 'ArrowRight');

        const action = screen.getByTestId('action-documents');
        expect(action).toHaveFocus();
        const scrollerRect = scroller.getBoundingClientRect();
        expect(action.getBoundingClientRect().right).toBeLessThanOrEqual(
          scrollerRect.left + scroller.clientWidth + 1,
        );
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
                    <Tree.Item itemId={item.id} data-testid={`row-${item.id}`}>
                      <Tree.Cell style={{ display: 'flex', height: 28 }}>
                        {item.label}
                        <Tree.CellButton data-testid={`action-${item.id}`}>Info</Tree.CellButton>
                      </Tree.Cell>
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

      it('scrolls the control reached with Arrow Right into view', async () => {
        const { scroller, row } = await renderScrolledAwayGrid();
        act(() => row.focus());
        scrollAway(row, scroller);

        press(row, 'ArrowRight');

        const action = screen.getByTestId('action-file-0');
        expect(action).toHaveFocus();
        expect(isInScrollport(action, scroller)).toBe(true);
      });

      it.each([{ key: 'ArrowLeft' }, { key: 'Escape' }])(
        'scrolls the row into view when $key moves focus back to it from a control',
        async ({ key }) => {
          const { scroller, row } = await renderScrolledAwayGrid();
          act(() => row.focus());
          press(row, 'ArrowRight');
          const action = screen.getByTestId('action-file-0');
          expect(action).toHaveFocus();
          scrollAway(action, scroller);

          press(action, key);

          expect(row).toHaveFocus();
          expect(isInScrollport(row, scroller)).toBe(true);
        },
      );
    });

    it.each(['row', 'button'] as const)(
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
            <Tree.Root
              items={[
                { id: 'a', label: 'A' },
                { id: 'b', label: 'B' },
              ]}
            >
              <Tree.List>
                {(item: TreeDefaultItem) => (
                  <Tree.Item
                    itemId={item.id}
                    onKeyDown={part === 'row' ? preventArrowDown : undefined}
                  >
                    <Tree.Cell>
                      {item.label}
                      <Tree.CellButton onKeyDown={part === 'button' ? preventArrowDown : undefined}>
                        Open {item.label}
                      </Tree.CellButton>
                    </Tree.Cell>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
        );

        const focused =
          part === 'row'
            ? screen.getByRole('row', { name: 'A' })
            : screen.getByRole('button', { name: 'Open A' });
        act(() => focused.focus());
        fireEvent.keyDown(focused, { key: 'ArrowDown' });

        expect(focused).toHaveFocus();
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
                    <Tree.Cell>
                      <Tree.RowCheckbox data-testid={`tab-checkbox-${item.id}`} />
                      <Tree.CellButton data-testid={`tab-action-${item.id}`}>Info</Tree.CellButton>
                      {props.children}
                    </Tree.Cell>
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

      expect(screen.getByTestId('tab-checkbox-music')).toHaveAttribute('tabindex', '-1');
      expect(screen.getByTestId('tab-action-music')).toHaveAttribute('tabindex', '-1');

      await user.tab();
      expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-row-documents')).toHaveFocus();
      await user.tab();
      expect(screen.getByTestId('tab-checkbox-documents')).toHaveFocus();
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
      expect(screen.getByTestId('tab-checkbox-music')).toHaveFocus();
    });

    it('keeps the tab stop on the last focused row after focus leaves the tree', async () => {
      const { user } = await render(<TabTree />);

      act(() => screen.getByTestId('tab-action-music').focus());
      act(() => screen.getByRole('button', { name: 'After' }).focus());

      expect(screen.getByTestId('tab-row-music')).toHaveAttribute('tabindex', '0');
      expect(screen.getByTestId('tab-row-documents')).toHaveAttribute('tabindex', '-1');

      act(() => screen.getByRole('button', { name: 'Before' }).focus());
      await user.tab();
      expect(screen.getByTestId('tab-row-music')).toHaveFocus();
    });

    it('lets a control leave the tab sequence with tabIndex={-1}', async () => {
      await render(
        <SingleRowTree>
          <Tree.CellButton tabIndex={-1} data-testid="action">
            Action
          </Tree.CellButton>
        </SingleRowTree>,
      );

      const action = screen.getByTestId('action');
      expect(action).toHaveAttribute('tabindex', '-1');

      const row = screen.getByTestId('row-documents');
      act(() => row.focus());
      press(row, 'ArrowRight');
      expect(action).toHaveFocus();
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
                      <Tree.Cell>
                        {item.label}
                        {showAction && item.id === 'music' ? (
                          <Tree.CellButton data-testid="dynamic-action">Info</Tree.CellButton>
                        ) : null}
                      </Tree.Cell>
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
      expect(action).toHaveFocus();
    });

    it.skipIf(isJSDOM)('moves Tab from a popup to the next control of its row', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      await render(
        <React.Fragment>
          <SingleRowTree>
            <Select.Root multiple defaultValue={['a']}>
              <Tree.CellButton render={<Select.Trigger />} data-testid="trigger">
                <Select.Value />
              </Tree.CellButton>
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
            <Tree.CellButton data-testid="next">Add</Tree.CellButton>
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
      'disables the built-in controls while the $source is disabled',
      async ({ disabled, items }) => {
        const onClick = vi.fn();
        await render(
          <Tree.ControlProvider>
            <Tree.Root items={items} disabled={disabled}>
              <Tree.List>
                {(item: TreeDefaultItem) => (
                  <Tree.Item itemId={item.id}>
                    <Tree.Cell>
                      {item.label}
                      {item.id === 'documents' ? (
                        <React.Fragment>
                          <Tree.CellButton onClick={onClick} data-testid="action">
                            Action
                          </Tree.CellButton>
                          <Tree.CellInput aria-label="Name" data-testid="input" />
                          <Tree.CellControl
                            render={<Switch.Root aria-label="Notify" data-testid="switch" />}
                          />
                        </React.Fragment>
                      ) : null}
                    </Tree.Cell>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
        );

        const action = screen.getByTestId('action');
        fireEvent.click(action);
        expect(onClick).not.toHaveBeenCalled();
        expect(action).toHaveAttribute('aria-disabled', 'true');
        expect(action).toHaveAttribute('data-disabled');
        expect(screen.getByTestId('input')).toHaveAttribute('aria-disabled', 'true');
        expect(screen.getByTestId('input')).toHaveAttribute('data-disabled');

        const control = screen.getByTestId('switch');
        expect(control).toHaveAttribute('data-disabled');
        fireEvent.click(control);
        expect(control).toHaveAttribute('aria-checked', 'false');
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
                  <Tree.Cell>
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
                  </Tree.Cell>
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
                  <Tree.Cell>
                    <label>
                      <input type="checkbox" /> Native option
                    </label>
                    <button type="button" disabled>
                      Disabled action
                    </button>
                  </Tree.Cell>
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
    });

    describe('on controls nested in item content', () => {
      function TreeWithButtons(props: { onAction?: (() => void) | undefined }) {
        return (
          <Tree.ControlProvider>
            <Tree.Root items={NESTED_ITEMS} multiple="opt-in">
              <Tree.List>
                {(item: NestedItem) => (
                  <Tree.Item itemId={item.id} data-testid={`item-${item.id}`}>
                    <Tree.Cell>
                      {item.label}
                      <button
                        type="button"
                        data-testid={`action-${item.id}`}
                        onClick={props.onAction}
                      >
                        Actions
                      </button>
                    </Tree.Cell>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>
        );
      }

      it('leaves Space to a nested button instead of toggling the row', async () => {
        await render(<TreeWithButtons />);

        const button = screen.getByTestId('action-1');
        act(() => {
          nestedRow('1').focus();
          button.focus();
        });

        const event = fireEvent.keyDown(button, { key: ' ' });

        // Not `preventDefault`ed, so the browser still activates the button…
        expect(event).toBe(true);
        // …and the row's selection is untouched.
        expect(nestedRow('1')).toHaveAttribute('aria-selected', 'false');
      });

      it('leaves click activation to a nested button', async () => {
        const onAction = vi.fn();
        await render(<TreeWithButtons onAction={onAction} />);

        fireEvent.click(screen.getByTestId('action-1'));

        expect(onAction).toHaveBeenCalledOnce();
        expect(nestedRow('1')).toHaveAttribute('aria-selected', 'false');
      });

      it('does not expand a row when clicking a nested button', async () => {
        await render(
          <Tree.ControlProvider>
            <Tree.Root
              items={[
                { id: 'parent', label: 'Parent', children: [{ id: 'child', label: 'Child' }] },
              ]}
              expandOnClick
            >
              <Tree.List>
                {(item: NestedItem) => (
                  <Tree.Item itemId={item.id} data-testid={`item-${item.id}`}>
                    <Tree.Cell>
                      {item.label}
                      <button type="button" data-testid={`action-${item.id}`}>
                        Actions
                      </button>
                    </Tree.Cell>
                  </Tree.Item>
                )}
              </Tree.List>
            </Tree.Root>
          </Tree.ControlProvider>,
        );

        fireEvent.click(screen.getByTestId('action-parent'));

        expect(nestedRow('parent')).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByTestId('item-child')).toBeNull();
      });

      it('still handles keys pressed on the row itself', async () => {
        await render(<TreeWithButtons />);

        act(() => {
          nestedRow('1').focus();
        });
        fireEvent.keyDown(nestedRow('1'), { key: ' ' });

        expect(nestedRow('1')).toHaveAttribute('aria-selected', 'true');
      });
    });
  });

  describe('focus recovery', () => {
    it('returns focus to the row when a focused control unmounts', async () => {
      function RetryTree() {
        const [failed, setFailed] = React.useState(true);
        return (
          <SingleRowTree>
            {failed ? (
              <Tree.CellButton data-testid="retry" onClick={() => setFailed(false)}>
                Retry
              </Tree.CellButton>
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

    it('returns focus to the row when a focused control swaps its element', async () => {
      function SwapTree() {
        const [swapped, setSwapped] = React.useState(false);
        return (
          <SingleRowTree>
            <Tree.CellControl
              data-testid="swap"
              render={
                swapped ? (
                  <span />
                ) : (
                  <button type="button" onClick={() => setSwapped(true)}>
                    Swap
                  </button>
                )
              }
            />
          </SingleRowTree>
        );
      }

      await render(<SwapTree />);
      const button = screen.getByTestId('swap');
      act(() => button.focus());
      fireEvent.click(button);
      await waitSingleFrame();

      expect(screen.getByTestId('swap').localName).toBe('span');
      expect(screen.getByTestId('row-documents')).toHaveFocus();
    });

    it('leaves focus where it moved before the recovery frame', async () => {
      function RetryTree() {
        const [failed, setFailed] = React.useState(true);
        return (
          <React.Fragment>
            <SingleRowTree>
              {failed ? (
                <Tree.CellButton data-testid="retry" onClick={() => setFailed(false)}>
                  Retry
                </Tree.CellButton>
              ) : null}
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
      await waitSingleFrame();

      expect(status).toHaveFocus();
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
                      <Tree.Cell>
                        {item.label}
                        <Menu.Root>
                          <Tree.CellButton
                            render={<Menu.Trigger />}
                            data-testid={`menu-${item.id}`}
                          >
                            Actions
                          </Tree.CellButton>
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
                      </Tree.Cell>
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
          await user.keyboard('{ArrowRight}{Enter}');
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
        await user.keyboard('{ArrowRight}{Enter}');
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
                    <Tree.Cell>{item.label}</Tree.Cell>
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
    describe('without Tree.ControlProvider', () => {
      const items: Tree.DefaultItem[] = [
        { id: 'documents', label: 'Documents', children: [{ id: 'resume', label: 'Resume' }] },
        { id: 'music', label: 'Music' },
      ];

      it.each([
        { name: 'Cell', part: <Tree.Cell />, fix: /Wrap <Tree\.Root> in/ },
        { name: 'CellButton', part: <Tree.CellButton />, fix: /Wrap <Tree\.Root> in/ },
        { name: 'CellInput', part: <Tree.CellInput />, fix: /Wrap <Tree\.Root> in/ },
        { name: 'CellControl', part: <Tree.CellControl />, fix: /Wrap <Tree\.Root> in/ },
        {
          name: 'RowCheckbox',
          part: <Tree.RowCheckbox />,
          fix: /Render <Tree\.CheckboxItem> instead/,
        },
        { name: 'CellLink', part: <Tree.CellLink />, fix: /Render <Tree\.LinkItem> instead/ },
      ])('throws when Tree.$name renders in a plain Tree.Root', async ({ name, part, fix }) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const view = render(
          <Tree.Root items={items}>
            <Tree.List>
              {(item) => (
                <Tree.Item itemId={item.id}>
                  {part}
                  {item.label}
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>,
        );
        await expect(view).rejects.toThrow(
          new RegExp(
            `<Tree\\.${name}> must be placed in a <Tree\\.Root> wrapped in <Tree\\.ControlProvider>`,
          ),
        );
        await expect(view).rejects.toThrow(fix);
      });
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
