import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';
import type { TreeDefaultItem } from '../store/types';

describeTree('TreeRoot - Items', ({ render, renderElement, parts }) => {
  describe('items prop', () => {
    it('should support removing an item', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
      });

      await view.setItems([{ value: '1' }]);
      expect(view.getAllTreeItemIds()).toEqual(['1']);
    });

    it('should support adding an item at the end', async () => {
      const view = await render({
        items: [{ value: '1' }],
      });

      await view.setItems([{ value: '1' }, { value: '2' }]);
      expect(view.getAllTreeItemIds()).toEqual(['1', '2']);
    });

    it('should support adding an item at the beginning', async () => {
      const view = await render({
        items: [{ value: '2' }],
      });

      await view.setItems([{ value: '1' }, { value: '2' }]);
      expect(view.getAllTreeItemIds()).toEqual(['1', '2']);
    });

    it('should update indexes when two items are swapped', async () => {
      const onSelectedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1' }, { value: '2' }, { value: '3' }],
        multiple: 'opt-in',
        onSelectedValueChange,
      });

      await view.setItems([{ value: '1' }, { value: '3' }, { value: '2' }]);
      expect(view.getAllTreeItemIds()).toEqual(['1', '3', '2']);

      // Check if the internal state is updated by running a range selection
      fireEvent.click(view.getItemRoot('1'));
      fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
      expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(['1', '3']);
    });

    it('should treat an item with an empty children array as a leaf', async () => {
      const view = await render({
        items: [{ value: '1', children: [] }],
        defaultExpandedValue: ['1'],
      });

      // An empty `children` array is a common shape for a childless node, so the
      // item is a leaf and is not expandable.
      expect(view.getItemRoot('1')).not.toHaveAttribute('aria-expanded');
    });

    it('should use itemToStringLabel to name the rows, and warn when the summary does not show it', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const view = await render({
        items: [{ value: '1' }, { value: '2' }],
        itemToStringLabel: (item: any) => `Label: ${item.value}`,
      });

      expect(view.getItemRoot('1')).toHaveAttribute('aria-label', 'Label: 1');
      expect(view.getItemRoot('2')).toHaveAttribute('aria-label', 'Label: 2');
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(
          'The <Tree.Summary> of the item "1" doesn\'t show its label "Label: 1".',
        ),
      );
    });

    it('should use itemToChildren to find children', async () => {
      const items = [
        {
          value: '1',
          label: 'Node 1',
          section: [
            { value: '1.1', label: 'Child 1' },
            { value: '1.2', label: 'Child 2' },
          ],
        },
        { value: '2', label: 'Node 2' },
      ];

      const view = await render({
        items,
        itemToChildren: (item: any) => item.section,
        defaultExpandedValue: ['1'],
      });

      expect(view.getAllTreeItemIds()).toEqual(['1', '1.1', '1.2', '2']);
    });

    describe('a controlled input in a row', () => {
      interface InputItem {
        value: string;
        label: string;
      }

      function InputRow(props: { item: InputItem; onChange: (item: InputItem) => void }) {
        const { item, onChange } = props;
        return (
          <parts.Item value={item.value}>
            <input
              aria-label="Label"
              value={item.label}
              onChange={(event) => onChange({ value: item.value, label: event.target.value })}
            />
          </parts.Item>
        );
      }

      function VisibleRows(props: { onChange: (item: InputItem) => void }) {
        const visibleItems = Tree.useVisibleItems<InputItem>();
        return visibleItems.map((item) => (
          <InputRow key={item.value} item={item} onChange={props.onChange} />
        ));
      }

      it.each([
        { name: 'a function child of the list', visibleItemsHook: false },
        { name: 'useVisibleItems', visibleItemsHook: true },
      ])('keeps its caret while typing, when rendered from $name', async ({ visibleItemsHook }) => {
        function App() {
          const [items, setItems] = React.useState([{ value: 'a', label: 'xy' }]);
          const onChange = (item: InputItem) => setItems([item]);
          return (
            <parts.Root items={items} onItemsChange={setItems}>
              <parts.List>
                {visibleItemsHook ? (
                  <VisibleRows onChange={onChange} />
                ) : (
                  (item: InputItem) => <InputRow item={item} onChange={onChange} />
                )}
              </parts.List>
            </parts.Root>
          );
        }
        const { user } = await renderElement(<App />);
        const input = screen.getByRole<HTMLInputElement>('textbox');

        await user.type(input, 'ZW', { initialSelectionStart: 1, initialSelectionEnd: 1 });

        expect(input.value).toBe('xZWy');
      });
    });
  });

  describe('transaction.move', () => {
    it('keeps the moved item under its new parent when an ancestor is renamed', async () => {
      // Parent models embed their children, so after a move every ancestor of the
      // old and new positions is a different object. A rename reads the model of
      // the item it renames — from a stale lookup that still listed the moved
      // child, which put it back where it came from while it also sat in its
      // new home.
      const view = await render({
        // Uncontrolled: the tree owns the model and patches its lookups in place.
        // A controlled parent feeds the new items back, which rebuilds every
        // lookup and would hide the stale entries entirely.
        uncontrolled: true,
        items: [
          { value: 'A', children: [{ value: 'a1' }] },
          { value: 'B', children: [] },
        ],
        defaultExpandedValue: ['A', 'B'],
      });

      await act(async () => {
        view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.move('a1', { parentValue: 'B', index: 0 }),
        );
      });
      await act(async () => {
        view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.update('A', { label: 'A renamed' }),
        );
      });

      // The item *models* are what goes wrong: the lookups already recorded the
      // move, but the rename rebuilt the tree from A's pre-move model, so `a1`
      // came back as A's child while also remaining under B.
      const a = view.actionsRef.current!.getItemModel('A') as { children?: { value: string }[] };
      const b = view.actionsRef.current!.getItemModel('B') as { children?: { value: string }[] };
      expect((a.children ?? []).map((child) => child.value)).toEqual([]);
      expect((b.children ?? []).map((child) => child.value)).toEqual(['a1']);
      expect(view.actionsRef.current!.getParentValue('a1')).toBe('B');
    });

    it('is a no-op when the destination parent no longer exists', async () => {
      // An async update can drop the destination between a drop resolving and the
      // move running. The insertion then finds nowhere to put the items and the
      // already-pruned tree became the result — the items simply vanished.
      const view = await render({
        uncontrolled: true,
        items: [{ value: 'A', children: [{ value: 'a1' }] }, { value: 'B' }],
        defaultExpandedValue: ['A'],
      });

      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.move('a1', { parentValue: 'gone', index: 0 }),
        );
      });

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('under the value "gone"'));
      expect(view.actionsRef.current!.getChildValues('A')).toEqual(['a1']);
      expect(view.actionsRef.current!.getItemModel('a1')).toBeDefined();
    });
  });

  describe('disabled prop', () => {
    it('should not have the attribute `aria-disabled` if disabled is not defined', async () => {
      const view = await render({
        items: [{ value: '1' }, { value: '2', disabled: false }, { value: '3', disabled: true }],
      });

      expect(view.getItemRoot('1')).not.toHaveAttribute('aria-disabled');
      expect(view.getItemRoot('2')).not.toHaveAttribute('aria-disabled');
      expect(view.getItemRoot('3')).toHaveAttribute('aria-disabled');
    });

    it('should disable all descendants of a disabled item', async () => {
      const view = await render({
        items: [
          {
            value: '1',
            disabled: true,
            children: [{ value: '1.1', children: [{ value: '1.1.1' }] }],
          },
        ],
        defaultExpandedValue: ['1', '1.1'],
      });

      expect(view.getItemRoot('1')).toHaveAttribute('aria-disabled', 'true');
      expect(view.getItemRoot('1.1')).toHaveAttribute('aria-disabled', 'true');
      expect(view.getItemRoot('1.1.1')).toHaveAttribute('aria-disabled', 'true');
    });

    it('should update the rendered rows when the tree becomes disabled and enabled again', async () => {
      const view = await render({ items: [{ value: '1' }, { value: '2' }] });
      expect(view.getItemRoot('2')).not.toHaveAttribute('aria-disabled');

      await view.setProps({ disabled: true });
      expect(view.getItemRoot('2')).toHaveAttribute('aria-disabled', 'true');

      await view.setProps({ disabled: false });
      expect(view.getItemRoot('2')).not.toHaveAttribute('aria-disabled');
    });
  });

  describe('API methods', () => {
    describe('getItemDOMElement', () => {
      it('should return the DOM element of the item', async () => {
        const view = await render({
          items: [{ value: '1' }],
        });

        expect(view.actionsRef.current!.getItemDOMElement('1')).toBe(view.getItemRoot('1'));
      });

      it('should return null when the item does not exist', async () => {
        const view = await render({
          items: [{ value: '1' }],
        });

        expect(view.actionsRef.current!.getItemDOMElement('2')).toBe(null);
      });

      it('should return the DOM element with getItemDOMElement using numeric values', async () => {
        const view = await render({
          items: [{ value: 1 }],
        });

        expect(view.actionsRef.current!.getItemDOMElement(1)).toBe(view.getItemRoot(1));
      });
    });

    describe('getChildValues', () => {
      it('should return the children of an item in their rendering order', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }, { value: '1.2' }] }],
        });

        expect(view.actionsRef.current!.getChildValues('1')).toEqual(['1.1', '1.2']);
      });

      it('should work for the root items', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        expect(view.actionsRef.current!.getChildValues(null)).toEqual(['1', '2']);
      });

      it('should have up to date children when items change', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        });

        await view.setItems([{ value: '1', children: [{ value: '1.1' }, { value: '1.2' }] }]);

        expect(view.actionsRef.current!.getChildValues('1')).toEqual(['1.1', '1.2']);
      });

      it('should return ordered child values using numeric values', async () => {
        const view = await render({
          items: [{ value: 1, children: [{ value: 11 }, { value: 12 }] }],
        });

        expect(view.actionsRef.current!.getChildValues(1)).toEqual([11, 12]);
      });

      it('should return a copy, so a caller cannot reorder the store behind its back', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }, { value: '1.2' }] }],
        });

        const children = view.actionsRef.current!.getChildValues('1') as string[];
        children.reverse();

        expect(view.actionsRef.current!.getChildValues('1')).toEqual(['1.1', '1.2']);
      });
    });

    describe('getParentValue', () => {
      it('should return the parent value of a child item', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
        });

        expect(view.actionsRef.current!.getParentValue('1.1')).toBe('1');
      });

      it('should return null for root items', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        expect(view.actionsRef.current!.getParentValue('1')).toBe(null);
      });

      it('should return the parent value using numeric values', async () => {
        const view = await render({
          items: [{ value: 1, children: [{ value: 11 }] }],
        });

        expect(view.actionsRef.current!.getParentValue(11)).toBe(1);
        expect(view.actionsRef.current!.getParentValue(1)).toBe(null);
      });
    });

    describe('isItemExpanded', () => {
      it('should return true for expanded items', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
          defaultExpandedValue: ['1'],
        });

        expect(view.actionsRef.current!.isItemExpanded('1')).toBe(true);
      });

      it('should return false for collapsed items', async () => {
        const view = await render({
          items: [{ value: '1', children: [{ value: '1.1' }] }],
        });

        expect(view.actionsRef.current!.isItemExpanded('1')).toBe(false);
      });
    });

    describe('isItemSelected', () => {
      it('should return true for selected items', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
          defaultSelectedValue: ['1'],
        });

        expect(view.actionsRef.current!.isItemSelected('1')).toBe(true);
      });

      it('should return false for non-selected items', async () => {
        const view = await render({
          items: [{ value: '1' }, { value: '2' }],
        });

        expect(view.actionsRef.current!.isItemSelected('1')).toBe(false);
      });
    });
  });

  describe('deep trees', () => {
    it('should render and navigate a tree with depth 100', async () => {
      // Build a deeply nested tree: 1 → 1.1 → 1.1.1 → ... (100 levels)
      function buildDeepTree(depth: number): any {
        if (depth === 0) {
          return { value: `d${depth}` };
        }
        return { value: `d${depth}`, children: [buildDeepTree(depth - 1)] };
      }

      const items = [buildDeepTree(100)];

      // Expand all so all items are visible
      const expandedValue: string[] = [];
      for (let i = 100; i > 0; i -= 1) {
        expandedValue.push(`d${i}`);
      }

      const view = await render({
        items,
        defaultExpandedValue: expandedValue,
      });

      expect(view.getItemRoot('d0')).toHaveAttribute('aria-level', '101');

      act(() => view.getItemRoot('d100').focus());
      fireEvent.keyDown(view.getItemRoot('d100'), { key: 'End' });
      expect(view.getFocusedValue()).toBe('d0');
    });
  });

  describe('accessibility attributes', () => {
    it('should have correct aria-level on items', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1', children: [{ value: '1.1.1' }] }] }],
        defaultExpandedValue: ['1', '1.1'],
      });

      expect(view.getItemRoot('1')).toHaveAttribute('aria-level', '1');
      expect(view.getItemRoot('1.1')).toHaveAttribute('aria-level', '2');
      expect(view.getItemRoot('1.1.1')).toHaveAttribute('aria-level', '3');
    });

    it('should have correct aria-setsize and aria-posinset', async () => {
      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }, { value: '1.2' }, { value: '1.3' }] },
          { value: '2' },
        ],
        defaultExpandedValue: ['1'],
      });

      // Root level: 2 items
      expect(view.getItemRoot('1')).toHaveAttribute('aria-setsize', '2');
      expect(view.getItemRoot('1')).toHaveAttribute('aria-posinset', '1');
      expect(view.getItemRoot('2')).toHaveAttribute('aria-setsize', '2');
      expect(view.getItemRoot('2')).toHaveAttribute('aria-posinset', '2');

      // Nested level: 3 items
      expect(view.getItemRoot('1.1')).toHaveAttribute('aria-setsize', '3');
      expect(view.getItemRoot('1.1')).toHaveAttribute('aria-posinset', '1');
      expect(view.getItemRoot('1.3')).toHaveAttribute('aria-posinset', '3');
    });
  });

  describe('flat DOM structure', () => {
    it('should render deeply nested items correctly', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1', children: [{ value: '1.1.1' }] }] }],
        defaultExpandedValue: ['1', '1.1'],
      });

      const item1 = view.getItemRoot('1');
      const item11 = view.getItemRoot('1.1');
      const item111 = view.getItemRoot('1.1.1');

      // All items should be siblings in flat structure
      expect(item1.parentElement).toBe(item11.parentElement);
      expect(item11.parentElement).toBe(item111.parentElement);
    });

    it('should keep numeric and string values with the same text distinct', async () => {
      const view = await render({
        items: [
          { value: 1, label: 'Numeric one' },
          { value: '1', label: 'String one' },
        ],
        multiple: 'opt-in',
      });

      const numericItem = view.actionsRef.current!.getItemDOMElement(1)!;
      const stringItem = view.actionsRef.current!.getItemDOMElement('1')!;
      expect(numericItem).not.toBe(stringItem);
      expect(numericItem).toHaveTextContent('Numeric one');
      expect(stringItem).toHaveTextContent('String one');

      fireEvent.click(stringItem);
      expect(view.actionsRef.current!.isItemSelected('1')).toBe(true);
      expect(view.actionsRef.current!.isItemSelected(1)).toBe(false);
    });

    it('should update disabled state when controlled items change', async () => {
      const view = await render({ items: [{ value: '1', disabled: false }] });

      expect(view.getItemRoot('1')).not.toHaveAttribute('aria-disabled');
      await view.setItems([{ value: '1', disabled: true }]);
      expect(view.getItemRoot('1')).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('falsy item values (value: 0)', () => {
    it('should highlight and select an item with value 0 when it is pressed', async () => {
      const view = await render({
        items: [{ value: 0 }, { value: 1 }],
      });

      fireEvent.mouseDown(view.getItemRoot(0));
      act(() => view.getItemRoot(0).focus());
      fireEvent.click(view.getItemRoot(0));

      expect(view.getItemRoot(0)).toHaveAttribute('data-highlighted');
      expect(view.actionsRef.current!.isItemSelected(0)).toBe(true);
    });

    it('should navigate to an item with value 0 via ArrowUp', async () => {
      const view = await render({
        items: [{ value: 0 }, { value: 1 }],
      });

      // Sanity check: both items rendered with the expected ids.
      expect(view.getItemRoot(0)).toBeTruthy();
      expect(view.getItemRoot(1)).toBeTruthy();

      act(() => {
        view.getItemRoot(1).focus();
      });
      fireEvent.keyDown(view.getItemRoot(1), { key: 'ArrowUp' });

      expect(view.getFocusedValue()).toBe('0');
    });

    it('should toggle selection on a checkbox item with value 0', async () => {
      const view = await render({
        items: [{ value: 0 }, { value: 1 }],
        checkboxSelection: true,
        multiple: 'opt-in',
      });
      fireEvent.click(view.getItemRoot(0));
      expect(view.actionsRef.current!.isItemSelected(0)).toBe(true);

      fireEvent.click(view.getItemRoot(0));
      expect(view.actionsRef.current!.isItemSelected(0)).toBe(false);
    });
  });

  describe('nested Tree item lookup', () => {
    it('returns the item owned by the current Tree when a nested Tree reuses its value', async () => {
      const actionsRef = React.createRef<Tree.Root.Actions>();
      await renderElement(
        <parts.Root
          items={[
            { value: 'a', label: 'A', children: [{ value: 'a-child', label: 'A child' }] },
            { value: 'shared', label: 'Shared' },
          ]}
          defaultExpandedValue={['a']}
          actionsRef={actionsRef}
        >
          <parts.List>
            {(item) => (
              <parts.Item value={item.value} data-testid={`outer-${item.value}`}>
                {item.value === 'a' ? (
                  <parts.Root items={[{ value: 'shared', label: 'Nested shared' }]}>
                    <parts.List>
                      {(nestedItem) => (
                        <parts.Item
                          value={nestedItem.value}
                          data-testid={`inner-${nestedItem.value}`}
                        ></parts.Item>
                      )}
                    </parts.List>
                  </parts.Root>
                ) : null}
              </parts.Item>
            )}
          </parts.List>
        </parts.Root>,
      );

      expect(actionsRef.current!.getItemDOMElement('shared')).toBe(
        screen.getByTestId('outer-shared'),
      );
    });
  });

  describe('uncontrolled items', () => {
    interface Node {
      key: string;
      name: string;
    }

    const getValue = vi.fn((item: Node) => item.key);
    const getLabel = (item: Node) => item.name;

    function App(props: { name: string; version: number }) {
      return (
        <parts.Root
          defaultItems={Tree.createItems([{ key: 'a', name: props.name }], { getValue, getLabel })}
          data-version={props.version}
        >
          <parts.List>
            {(item: Node) => <parts.Item value={item.key}>{item.name}</parts.Item>}
          </parts.List>
        </parts.Root>
      );
    }

    it('ignores a new defaultItems identity after mount', async () => {
      const view = await renderElement(<App name="A" version={0} />);
      const callsAfterMount = getValue.mock.calls.length;

      await view.rerender(<App name="B" version={1} />);

      expect(getValue.mock.calls.length).toBe(callsAfterMount);
      expect(view.getItemRoot('a')).toHaveTextContent('A');
    });
  });

  describe('checkboxSelectionPropagation warning', () => {
    it('warns once across re-renders', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        const view = await render({
          items: [{ value: '1', label: 'One' }],
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });
        await view.setItems([{ value: '1', label: 'Uno' }]);
        await view.setItems([{ value: '1', label: 'Eins' }]);

        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toContain('checkboxSelectionPropagation');
      } finally {
        warnSpy.mockRestore();
      }
    });
  });
});

describe('TreeRoot - deep hierarchies', () => {
  const { render } = createRenderer();

  it('selects and filters hierarchies deeper than the call stack', async () => {
    const depth = 20000;
    let root: TreeDefaultItem = { value: `n${depth - 1}`, label: 'Needle' };
    for (let index = depth - 2; index >= 0; index -= 1) {
      root = { value: `n${index}`, label: `Node ${index}`, children: [root] };
    }
    const actionsRef = React.createRef<Tree.Root.Actions | null>();
    const onSelectedValueChange = vi.fn();
    const renderTree = (filterValue: string) => (
      <Tree.FilterProvider value={filterValue}>
        <Tree.Root
          items={[root]}
          multiple="opt-in"
          actionsRef={actionsRef}
          onSelectedValueChange={onSelectedValueChange}
        >
          {null}
        </Tree.Root>
      </Tree.FilterProvider>
    );
    const view = await render(renderTree(''));

    act(() => actionsRef.current!.setItemSelection('n0', true));
    expect(onSelectedValueChange.mock.calls.at(-1)![0]).toHaveLength(depth);

    await view.rerender(renderTree('needle'));
    expect(actionsRef.current!.isItemExpanded('n0')).toBe(true);
    expect(actionsRef.current!.isItemExpanded(`n${depth - 2}`)).toBe(true);
  });
});
