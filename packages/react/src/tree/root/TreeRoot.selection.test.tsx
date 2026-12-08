import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import type {
  DescribeTreeRendererReturnValue,
  DescribeTreeRendererUtils,
} from '#test-utils/describeTree';
import type { TreeDefaultItem, TreeItemTransaction, TreeRootActions } from '../store/types';

/**
 * All tests related to keyboard navigation (e.g.: selection using "Space")
 * are located in the `TreeRoot.keyboard.test.tsx` file.
 */
describeTree('TreeRoot - Selection', ({ render, controls }) => {
  describe('model props (selectedItems, defaultSelectedItems, onSelectedItemsChange)', () => {
    it('should start and reverse a controlled keyboard range from an empty selection', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }, { id: '3' }],
        multiple: 'opt-in',
        selectedItems: [],
        onSelectedItemsChange,
      });
      act(() => view.getItemRoot('1').focus());
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['1', '2']);
      await view.setProps({ selectedItems: ['1', '2'] });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['1', '2', '3']);
      await view.setProps({ selectedItems: ['1', '2', '3'] });
      fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['1', '2']);
      await view.setProps({ selectedItems: ['1', '2'] });
      fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowUp', shiftKey: true });
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['1']);
    });

    it('should not select items when no default state and no control state are defined', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
      });

      expect(view.isItemSelected('1')).toBe(false);
    });

    it('should use the default state when defined', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        defaultSelectedItems: ['1'],
      });

      expect(view.isItemSelected('1')).toBe(true);
    });

    it('should use the controlled state when defined', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        selectedItems: ['1'],
      });

      expect(view.isItemSelected('1')).toBe(true);
    });

    it('should use the controlled state instead of the default state when both are defined', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        selectedItems: ['1'],
        defaultSelectedItems: ['2'],
      });

      expect(view.isItemSelected('1')).toBe(true);
    });

    it.each([{ name: 'click' }, { name: 'keyboard' }])(
      'shrinks a controlled Shift-$name range after acceptance',
      async ({ name: interaction }) => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }],
          selectedItems: [],
          onSelectedItemsChange,
        });
        act(() => view.getItemRoot('1').focus());
        fireEvent.click(view.getItemRoot('1'));
        await view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });
        if (interaction === 'click') {
          fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        } else {
          fireEvent.keyDown(view.getItemRoot('1'), { key: 'ArrowDown', shiftKey: true });
          await view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });
          fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });
        }
        await view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);

        if (interaction === 'click') {
          fireEvent.click(view.getItemRoot('2'), { shiftKey: true });
        } else {
          fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
        }
        await view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
      },
    );

    it('should react to controlled state update', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        selectedItems: [],
      });

      await view.setProps({ selectedItems: ['1'] });
      expect(view.isItemSelected('1')).toBe(true);
    });

    it('should call the onSelectedItemsChange callback when the model is updated (single selection and add selected item)', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual('1');
      expect(onSelectedItemsChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should call the onSelectedItemsChange callback when the model is updated (multi selection and add selected item to empty list)', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        multiple: 'opt-in',
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1']);
      expect(onSelectedItemsChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should call the onSelectedItemsChange callback when the model is updated (multi selection and add selected item to non-empty list)', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        multiple: 'opt-in',
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
        defaultSelectedItems: ['1'],
      });

      fireEvent.click(view.getItemRoot('2'), { ctrlKey: true });

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '2']);
      expect(onSelectedItemsChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should call the onSelectedItemsChange callback when the model is updated (multi selection and remove selected item)', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        multiple: 'opt-in',
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
        defaultSelectedItems: ['1'],
      });

      fireEvent.click(view.getItemRoot('1'), { ctrlKey: true });

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([]);
      expect(onSelectedItemsChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should not select when onSelectedItemsChange cancels the event', async () => {
      const onSelectedItemsChange = vi.fn((_selectedItems: any, eventDetails: any) => {
        eventDetails.cancel();
      });

      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(view.isItemSelected('1')).toBe(false);
    });

    it('should apply a selection that onSelectedItemsChange makes after the change it reports', async () => {
      const actionsRef: { current: TreeRootActions | null } = { current: null };
      const onSelectedItemsChange = vi.fn((selectedItems: string[]) => {
        if (selectedItems.includes('1') && !selectedItems.includes('2')) {
          actionsRef.current!.setItemSelection('2', true);
        }
      });
      const view = await render({
        items: [{ id: '1' }, { id: '2' }, { id: '3' }],
        multiple: true,
        actionsRef,
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onSelectedItemsChange.mock.calls.map(([selectedItems]) => selectedItems)).toEqual([
        ['1'],
        ['1', '2'],
      ]);
      expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
    });

    it('should pass reason "imperative-action" when using setItemSelection', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
      });

      act(() => {
        view.actionsRef.current!.setItemSelection('1', true);
      });

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(onSelectedItemsChange.mock.calls.at(-1)![1]).toHaveProperty(
        'reason',
        'imperative-action',
      );
    });
  });

  // The app can leave a selected item out of `items`, such as when it filters them itself.
  describe('selected ids missing from the items', () => {
    it('keeps them when a press toggles another item', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        multiple: true,
        defaultSelectedItems: ['1'],
        onSelectedItemsChange,
      });
      await view.setItems([{ id: '2' }]);

      fireEvent.click(view.getItemRoot('2'));

      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '2']);
      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['1', '2']);
    });

    it.each([
      {
        name: 'a press replaces the selection',
        filterValue: '',
        replaceSelection: (view: DescribeTreeRendererUtils) => {
          fireEvent.click(view.getItemRoot('2'));
        },
      },
      {
        name: 'Ctrl+A selects all while filtered',
        filterValue: '2',
        replaceSelection: (view: DescribeTreeRendererUtils) => {
          act(() => view.getItemRoot('2').focus());
          fireEvent.keyDown(view.getItemRoot('2'), { key: 'a', ctrlKey: true });
        },
      },
    ])('drops them when $name', async ({ filterValue, replaceSelection }) => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }, { id: '3' }],
        multiple: 'opt-in',
        defaultSelectedItems: ['1'],
        filterValue,
        onSelectedItemsChange,
      });
      await view.setItems([{ id: '2' }, { id: '3' }]);

      replaceSelection(view);

      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['2']);
      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['2']);
    });

    it('does not report a removed item the controlled parent still passes', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        uncontrolled: true,
        multiple: true,
        selectedItems: ['1'],
        onSelectedItemsChange,
      });

      // The parent hasn't passed the pruned `selectedItems` yet.
      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
        view.actionsRef.current!.setItemSelection('2', true);
      });

      expect(onSelectedItemsChange.mock.calls.map(([selectedItems]) => selectedItems)).toEqual([
        [],
        ['2'],
      ]);
    });

    it('does not report an item removed earlier when the controlled parent still passes it', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }, { id: '3' }],
        uncontrolled: true,
        multiple: true,
        selectedItems: ['1', '2', '3'],
        onSelectedItemsChange,
      });

      // The parent hasn't passed the pruned `selectedItems` yet.
      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('2'));
      });

      expect(onSelectedItemsChange.mock.calls.map(([selectedItems]) => selectedItems)).toEqual([
        ['2', '3'],
        ['3'],
      ]);
    });
  });

  describe('items changes', () => {
    it.each([
      {
        name: 'a child of a pressed parent is removed',
        pressed: ['p'],
        change: (transaction: TreeItemTransaction<TreeDefaultItem>) => transaction.remove('c3'),
      },
      {
        name: 'a child is added to a pressed parent',
        pressed: ['p'],
        change: (transaction: TreeItemTransaction<TreeDefaultItem>) =>
          transaction.add({ id: 'c4', label: 'c4' }, { parentId: 'p', index: 3 }),
      },
      {
        name: 'the only child left unpressed is removed',
        pressed: ['c1', 'c2'],
        change: (transaction: TreeItemTransaction<TreeDefaultItem>) => transaction.remove('c3'),
      },
    ])('keeps the pressed items the selection when $name', async ({ pressed, change }) => {
      const view = await render({
        items: [{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] }],
        multiple: true,
        defaultExpandedItems: ['p'],
      });
      for (const itemId of pressed) {
        fireEvent.click(view.getItemRoot(itemId));
      }
      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(pressed);

      await act(async () => {
        await view.actionsRef.current!.applyTransaction(change);
      });

      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(pressed);
    });

    it.each([
      {
        name: 'checks a child added to the parent',
        change: (transaction: TreeItemTransaction<TreeDefaultItem>) =>
          transaction.add({ id: 'c3', label: 'c3' }, { parentId: 'p', index: 2 }),
        expected: ['p', 'c2', 'c3'],
      },
      {
        name: 'checks no other child when one is removed',
        change: (transaction: TreeItemTransaction<TreeDefaultItem>) => transaction.remove('c2'),
        expected: ['p'],
      },
    ])(
      'leaves an unchecked child of a checked parent unchecked, and $name',
      async ({ change, expected }) => {
        const view = await render({
          items: [{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }] }],
          multiple: true,
          checkboxSelection: true,
          checkboxSelectionPropagation: { descendants: true, parents: false },
          defaultExpandedItems: ['p'],
        });
        fireEvent.click(view.getItemRoot('p'));
        expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['p', 'c1', 'c2']);
        fireEvent.click(view.getItemRoot('c1'));
        expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['p', 'c2']);

        await act(async () => {
          await view.actionsRef.current!.applyTransaction(change);
        });

        expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(expected);
      },
    );

    it('checks a child added to a checked parent under a collapsed item', async () => {
      const view = await render({
        items: [{ id: 'a', children: [{ id: 'p', children: [{ id: 'c1' }] }] }],
        multiple: true,
        checkboxSelection: true,
        checkboxSelectionPropagation: { descendants: true, parents: false },
        defaultExpandedItems: ['a'],
      });
      fireEvent.click(view.getItemRoot('p'));
      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['p', 'c1']);
      await act(async () => {
        view.actionsRef.current!.setItemExpansion('a', false);
      });
      expect(() => view.getItemRoot('p')).toThrow();

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: 'c2', label: 'c2' }, { parentId: 'p', index: 1 }),
        );
      });

      expect([...view.actionsRef.current!.getSelectedItemIds()]).toContain('c2');
    });

    it('checks a child added to a checked parent while the filter matches nothing', async () => {
      const view = await render({
        items: [{ id: 'p', children: [{ id: 'c1' }] }],
        multiple: true,
        checkboxSelection: true,
        checkboxSelectionPropagation: { descendants: true, parents: false },
        defaultExpandedItems: ['p'],
        filterValue: '',
      });
      fireEvent.click(view.getItemRoot('p'));
      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['p', 'c1']);
      await view.setProps({ filterValue: 'nothing' });
      expect(view.getAllTreeItemIds()).toEqual([]);

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: 'c2', label: 'c2' }, { parentId: 'p', index: 1 }),
        );
      });
      await view.setProps({ filterValue: '' });

      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['p', 'c1', 'c2']);
      expect(view.getItemCheckbox('p')).toHaveAttribute('data-checked');
    });

    it.each([
      {
        name: 'checks a child added to a parent checked through its children',
        defaultSelectedItems: ['c1', 'c2'],
        expected: ['c1', 'c2', 'c3', 'p'],
      },
      {
        name: 'leaves a child added to a partially checked parent unchecked',
        defaultSelectedItems: ['c1'],
        expected: ['c1'],
      },
    ])('$name', async ({ defaultSelectedItems, expected }) => {
      const view = await render({
        items: [{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }] }],
        multiple: true,
        checkboxSelection: true,
        defaultExpandedItems: ['p'],
        defaultSelectedItems,
      });

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: 'c3', label: 'c3' }, { parentId: 'p', index: 2 }),
        );
      });

      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(expected);
    });

    it('leaves a child added to a parent whose selected children are all disabled unchecked', async () => {
      const view = await render({
        items: [
          {
            id: 'p',
            children: [
              { id: 'c1', disabled: true },
              { id: 'c2', disabled: true },
            ],
          },
        ],
        multiple: true,
        checkboxSelection: true,
        defaultExpandedItems: ['p'],
        defaultSelectedItems: ['c1'],
      });
      expect(view.getItemCheckbox('p')).not.toHaveAttribute('data-checked');

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: 'c3', label: 'c3' }, { parentId: 'p', index: 2 }),
        );
      });

      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['c1']);
    });

    it('checks a child added to a checked parent while the tree is disabled', async () => {
      const view = await render({
        items: [{ id: 'p', children: [{ id: 'c1' }] }],
        multiple: true,
        checkboxSelection: true,
        defaultExpandedItems: ['p'],
        defaultSelectedItems: ['p', 'c1'],
        disabled: true,
      });

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: 'c2', label: 'c2' }, { parentId: 'p', index: 1 }),
        );
      });

      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(['p', 'c1', 'c2']);
    });

    it('checks a parent without the removed children before a controlled parent applies their removal', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }] }],
        multiple: true,
        checkboxSelection: true,
        defaultExpandedItems: ['p'],
        selectedItems: ['c1', 'c2'],
        onSelectedItemsChange,
      });

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => {
          transaction.remove('c1');
          transaction.remove('c3');
        });
      });

      expect(
        onSelectedItemsChange.mock.calls.map(([selectedItems, eventDetails]) => [
          selectedItems,
          eventDetails.reason,
        ]),
      ).toEqual([
        [['c2'], 'missing'],
        [['c2', 'p'], 'none'],
      ]);
    });

    it('leaves the selection as it is when the app hides and shows a child itself', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }] }],
        multiple: true,
        checkboxSelection: true,
        defaultExpandedItems: ['p'],
        defaultSelectedItems: ['c1'],
        onSelectedItemsChange,
      });

      await view.setItems([{ id: 'p', children: [{ id: 'c1' }] }]);
      await view.setItems([{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }] }]);

      expect(onSelectedItemsChange).not.toHaveBeenCalled();
      expect(view.getItemCheckbox('c2')).toHaveAttribute('data-unchecked');
    });

    it('selects an item added in the same handler', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }],
        multiple: true,
        onSelectedItemsChange,
      });

      await act(async () => {
        void view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: '2', label: '2' }),
        );
        view.actionsRef.current!.setItemSelection('2', true);
      });

      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['2']);
      expect(view.getSelectedTreeItems()).toEqual(['2']);
    });
  });

  // A controlled component must not mutate its own state; only the parent's
  // prop should drive it. These tests interact under a STATIC controlled
  // `selectedItems` prop (with a `vi.fn()` handler that never feeds the change
  // back): the intent is reported via `onSelectedItemsChange`, but the selection
  // stays put because `TreeSelectionPlugin.setSelectedItems` only writes
  // `selectedItems` when the prop is uncontrolled (`state.selectedItemsProp ===
  // undefined`), matching the Calendar/DateField `valueProp` pattern.
  describe('controlled mode', () => {
    describe('single selection', () => {
      it('should report the intended selection but keep the controlled value when clicking another item', async () => {
        const onSelectedItemsChange = vi.fn();

        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          selectedItems: ['1'],
          onSelectedItemsChange,
        });

        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('2'));

        expect(onSelectedItemsChange.mock.calls.length).toBe(1);
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual('2');
        expect(onSelectedItemsChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
        // The parent never updated the prop, so nothing should change.
        expect(view.getSelectedTreeItems()).toEqual(['1']);
      });
    });

    describe('multi selection', () => {
      it.each([
        { name: 'clicking', modifiers: {}, expected: ['2'] },
        { name: 'ctrl-clicking', modifiers: { ctrlKey: true }, expected: ['1', '2'] },
      ])(
        'should report the intended selection but keep the controlled value when $name another item',
        async ({ modifiers, expected }) => {
          const onSelectedItemsChange = vi.fn();

          const view = await render({
            multiple: 'opt-in',
            items: [{ id: '1' }, { id: '2' }],
            selectedItems: ['1'],
            onSelectedItemsChange,
          });

          expect(view.getSelectedTreeItems()).toEqual(['1']);

          fireEvent.click(view.getItemRoot('2'), modifiers);

          expect(onSelectedItemsChange.mock.calls.length).toBe(1);
          expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(expected);
          expect(view.getSelectedTreeItems()).toEqual(['1']);
        },
      );

      it('should treat a null selectedItems as an empty selection', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: true,
          items: [{ id: '1' }, { id: '2' }],
          selectedItems: ['1'],
          onSelectedItemsChange,
        });
        await view.setProps({ selectedItems: null });
        expect(view.getSelectedTreeItems()).toEqual([]);

        // Deselecting an item that isn't selected leaves an empty selection as it is.
        act(() => {
          view.actionsRef.current!.setItemSelection('1', false);
        });

        expect(onSelectedItemsChange).not.toHaveBeenCalled();
      });

      it('should not change the selection when shift-clicking another item while controlled', async () => {
        const onSelectedItemsChange = vi.fn();

        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }],
          selectedItems: ['1'],
          onSelectedItemsChange,
        });

        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });

        expect(view.getSelectedTreeItems()).toEqual(['1']);
        expect(view.isItemSelected('2')).toBe(false);
        expect(view.isItemSelected('3')).toBe(false);
      });

      it('should not use a rejected controlled proposal as the next range anchor', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
          selectedItems: ['1'],
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('3'), { ctrlKey: true });
        fireEvent.click(view.getItemRoot('5'), { shiftKey: true });

        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '2', '3', '4', '5']);
      });

      it('should reset the range anchor when the controlled selection is replaced externally', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
          selectedItems: ['1'],
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('3'), { ctrlKey: true });
        await view.setProps({ selectedItems: ['3', '1'] });
        await view.setProps({ selectedItems: ['5'] });
        fireEvent.click(view.getItemRoot('1'), { shiftKey: true });

        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '2', '3', '4', '5']);
      });

      it('keeps the range anchor when the parent passes a new array with the same items', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
          selectedItems: [],
          onSelectedItemsChange,
        });
        const acceptLastChange = () =>
          view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });

        fireEvent.click(view.getItemRoot('1'));
        await acceptLastChange();
        fireEvent.click(view.getItemRoot('5'), { ctrlKey: true });
        await acceptLastChange();
        // A parent re-render that copies the selection.
        await view.setProps({ selectedItems: ['1', '5'] });
        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });

        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['3', '4', '5']);
      });

      it.each([{ name: 'click' }, { name: 'keyboard' }])(
        'keeps the anchor of an accepted controlled Shift-$name range extended upwards',
        async ({ name: interaction }) => {
          const onSelectedItemsChange = vi.fn();
          const view = await render({
            multiple: 'opt-in',
            items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }],
            selectedItems: [],
            onSelectedItemsChange,
          });
          const acceptLastChange = () =>
            view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });

          act(() => view.getItemRoot('4').focus());
          fireEvent.click(view.getItemRoot('4'));
          await acceptLastChange();
          if (interaction === 'click') {
            fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
            await acceptLastChange();
            fireEvent.click(view.getItemRoot('2'), { shiftKey: true });
          } else {
            fireEvent.keyDown(view.getItemRoot('4'), { key: 'ArrowUp', shiftKey: true });
            await acceptLastChange();
            fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowUp', shiftKey: true });
          }
          await acceptLastChange();

          expect(view.getSelectedTreeItems()).toEqual(['2', '3', '4']);
        },
      );

      it('keeps the range anchor when the parent accepts a range in another order', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }],
          selectedItems: [],
          onSelectedItemsChange,
        });
        const acceptSorted = () =>
          view.setProps({
            selectedItems: [...onSelectedItemsChange.mock.calls.at(-1)![0]].sort(),
          });

        fireEvent.click(view.getItemRoot('4'));
        await acceptSorted();
        fireEvent.click(view.getItemRoot('2'), { shiftKey: true });
        await acceptSorted();
        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        await acceptSorted();

        expect(view.getSelectedTreeItems()).toEqual(['3', '4']);
      });

      it.each([
        {
          name: 'Ctrl+A',
          change: (view: DescribeTreeRendererReturnValue) => {
            act(() => view.getItemRoot('3').focus());
            fireEvent.keyDown(view.getItemRoot('3'), { key: 'a', ctrlKey: true });
          },
        },
        {
          name: 'the removal of a selected item',
          change: (view: DescribeTreeRendererReturnValue) =>
            act(async () => {
              await view.actionsRef.current!.applyTransaction((transaction) =>
                transaction.remove('5'),
              );
            }),
        },
      ])('keeps the range anchor when the parent accepts $name', async ({ change }) => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
          selectedItems: [],
          onSelectedItemsChange,
        });
        const acceptLastChange = () =>
          view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });

        fireEvent.click(view.getItemRoot('1'));
        await acceptLastChange();
        fireEvent.click(view.getItemRoot('5'), { ctrlKey: true });
        await acceptLastChange();
        // The anchor isn't the first selected row, where a range starts without one.
        fireEvent.click(view.getItemRoot('3'), { ctrlKey: true });
        await acceptLastChange();
        onSelectedItemsChange.mockClear();

        await change(view);
        expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
        await acceptLastChange();
        fireEvent.click(view.getItemRoot('4'), { shiftKey: true });

        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['3', '4']);
      });

      it('shrinks an accepted controlled Shift+Arrow range back to the items selected before it with multiple', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: true,
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
          selectedItems: ['1'],
          onSelectedItemsChange,
        });
        const acceptLastChange = () =>
          view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });

        act(() => view.getItemRoot('3').focus());
        fireEvent.keyDown(view.getItemRoot('3'), { key: 'ArrowDown', shiftKey: true });
        await acceptLastChange();
        fireEvent.keyDown(view.getItemRoot('4'), { key: 'ArrowDown', shiftKey: true });
        await acceptLastChange();
        expect(view.getSelectedTreeItems()).toEqual(['1', '3', '4', '5']);

        fireEvent.keyDown(view.getItemRoot('5'), { key: 'ArrowUp', shiftKey: true });
        expect(onSelectedItemsChange.mock.lastCall![0]).toEqual(['1', '3', '4']);
      });

      it('starts a controlled Shift+Arrow range at the focused item when the anchor is hidden', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }, { id: '3' }],
          selectedItems: [],
          defaultExpandedItems: ['1'],
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1.1'));
        await view.setProps({ selectedItems: onSelectedItemsChange.mock.calls.at(-1)![0] });
        act(() => view.actionsRef.current!.setItemExpansion('1', false));

        act(() => view.getItemRoot('2').focus());
        fireEvent.keyDown(view.getItemRoot('2'), { key: 'ArrowDown', shiftKey: true });

        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['2', '3']);
      });
    });
  });

  describe('item click interaction', () => {
    describe('single selection', () => {
      it('should select un-selected item when clicking on an item', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
        });

        expect(view.isItemSelected('1')).toBe(false);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(true);
      });

      it('should not un-select selected item when clicking on an item', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: '1',
        });

        expect(view.isItemSelected('1')).toBe(true);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(true);
      });

      it('should not select an item when clicking on a disabled item', async () => {
        const view = await render({
          items: [{ id: '1', disabled: true }, { id: '2' }],
        });

        expect(view.isItemSelected('1')).toBe(false);
        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(false);
      });

      it('should not select an item when clicking the expansion trigger', async () => {
        const view = await render({
          items: [{ id: '1', children: [{ id: '1.1' }] }],
        });

        fireEvent.click(view.getItemExpansionTrigger('1')!);
        expect(view.isItemSelected('1')).toBe(false);
      });
    });

    describe('multi selection', () => {
      it('should toggle an item and keep the other selected items when clicking on it with multiple', async () => {
        const view = await render({
          multiple: true,
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['2'],
        });

        expect(view.getSelectedTreeItems()).toEqual(['2']);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['2']);
      });

      it.each([
        { name: 'multiple', multiple: true as const, modifiers: {}, expected: ['1', '2'] },
        {
          name: 'multiple="opt-in" with Ctrl',
          multiple: 'opt-in' as const,
          modifiers: { ctrlKey: true },
          expected: ['1', '2'],
        },
        { name: 'multiple="opt-in"', multiple: 'opt-in' as const, modifiers: {}, expected: ['1'] },
        {
          name: 'multiple on a checkbox item',
          multiple: true as const,
          checkboxSelection: true,
          modifiers: {},
          expected: ['1', '1.1', '1.2', '2'],
        },
      ])(
        'should select $expected when clicking on a parent with $name',
        async ({ multiple, checkboxSelection, modifiers, expected }) => {
          const view = await render({
            multiple,
            checkboxSelection,
            items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
            defaultExpandedItems: ['1'],
            defaultSelectedItems: ['2'],
          });

          expect(view.getSelectedTreeItems()).toEqual(['2']);

          fireEvent.click(view.getItemRoot('1'), modifiers);
          expect(view.getSelectedTreeItems()).toEqual(expected);
        },
      );

      it('should select un-selected item and remove other selected items when clicking on an item', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['2'],
        });

        expect(view.getSelectedTreeItems()).toEqual(['2']);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1']);
      });

      it.each([
        { pointerType: 'mouse', expected: ['1'] },
        { pointerType: 'touch', expected: ['1', '2'] },
      ])(
        'should select $expected on a $pointerType tap with multiple="opt-in"',
        async ({ pointerType, expected }) => {
          const view = await render({
            multiple: 'opt-in',
            items: [{ id: '1' }, { id: '2' }],
            defaultSelectedItems: ['2'],
          });

          fireEvent.pointerDown(view.getItemRoot('1'), { pointerType });
          fireEvent.click(view.getItemRoot('1'), { detail: 1 });
          expect(view.getSelectedTreeItems()).toEqual(expected);
        },
      );

      it('should not un-select selected item when clicking on an item', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        expect(view.isItemSelected('1')).toBe(true);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(true);
      });

      it('should un-select selected item when clicking on its content while holding Ctrl', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1', '2'],
        });

        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
        fireEvent.click(view.getItemRoot('1'), { ctrlKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2']);
      });

      it('should un-select selected item when clicking on its content while holding Meta', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1', '2'],
        });

        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

        fireEvent.click(view.getItemRoot('1'), { metaKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2']);
      });

      it('should not select an item when clicking on a disabled item', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1', disabled: true }, { id: '2' }],
        });

        expect(view.isItemSelected('1')).toBe(false);
        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(false);
      });

      it('should select un-selected item when clicking on its content while holding Ctrl', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }],
          defaultSelectedItems: ['1'],
        });

        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('3'), { ctrlKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
      });

      it.each([
        {
          name: 'replace the selection with the range with multiple="opt-in"',
          multiple: 'opt-in' as const,
          expected: ['3', '4', '5'],
        },
        {
          name: 'add the range to the selection with multiple',
          multiple: true as const,
          expected: ['1', '3', '4', '5'],
        },
      ])(
        'should $name when clicking on an item while holding Shift',
        async ({ multiple, expected }) => {
          const view = await render({
            multiple,
            items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
          });

          fireEvent.click(view.getItemRoot('1'));
          fireEvent.click(view.getItemRoot('5'), { ctrlKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '5']);

          fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(expected);
        },
      );

      it('should keep the items a click selected again after a range when clicking on an item while holding Shift with multiple', async () => {
        const view = await render({
          multiple: true,
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }],
        });

        fireEvent.click(view.getItemRoot('3'));
        fireEvent.click(view.getItemRoot('4'), { shiftKey: true });
        // Deselects and selects the anchor again, which leaves the selection of the range.
        fireEvent.click(view.getItemRoot('3'));
        fireEvent.click(view.getItemRoot('3'));
        expect(view.getSelectedTreeItems()).toEqual(['3', '4']);

        fireEvent.click(view.getItemRoot('2'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2', '3', '4']);
      });

      it('should add the range to the selection when clicking on an item while holding Ctrl and Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }],
        });

        fireEvent.click(view.getItemRoot('1'));
        fireEvent.click(view.getItemRoot('5'), { ctrlKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '5']);

        fireEvent.click(view.getItemRoot('3'), { ctrlKey: true, shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '3', '4', '5']);

        // The clicked item becomes the anchor of the next range.
        fireEvent.click(view.getItemRoot('2'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2', '3']);
      });

      it('should select the range from the first item when clicking on an item on a fresh tree while holding Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
        });

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2', '2.1', '3']);
      });

      it('should expand the selection range from a selection seeded by props', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '3' }],
          defaultSelectedItems: ['1'],
        });

        // Nothing set a range anchor, so without the fallback to the current
        // selection this Shift+Click did nothing at all.
        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2', '3']);
      });

      it('should not select the hidden descendants of a collapsed folder in the range', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2', children: [{ id: '2.1' }, { id: '2.2' }] }, { id: '3' }],
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1'));
        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });

        // `checkboxSelectionPropagation` is on by default but a range doesn't
        // propagate: it covers the rows the user dragged over, not the subtree
        // hidden under a collapsed folder.
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '2', '3']);
      });

      it('should expand the selection range when clicking on an item below the last selected item while holding Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
        });

        fireEvent.click(view.getItemRoot('2'));
        expect(view.getSelectedTreeItems()).toEqual(['2']);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2', '2.1', '3']);
      });

      it('should expand the selection range when clicking on an item above the last selected item while holding Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
        });

        fireEvent.click(view.getItemRoot('3'));
        expect(view.getSelectedTreeItems()).toEqual(['3']);

        fireEvent.click(view.getItemRoot('2'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2', '2.1', '3']);
      });

      it('should replace the selection with the range from the last pressed item when clicking on an item while holding Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('2'), { ctrlKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

        fireEvent.click(view.getItemRoot('2'), { ctrlKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2', '2.1', '3']);
      });

      it('should start the range at the first item when clicking on a disabled item then clicking on an item while holding Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [
            { id: '1' },
            { id: '2', disabled: true },
            { id: '2.1' },
            { id: '3' },
            { id: '4' },
          ],
        });

        fireEvent.click(view.getItemRoot('2'));
        expect(view.getSelectedTreeItems()).toEqual([]);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['1', '2.1', '3']);
      });

      it('should not expand the selection range when clicking on an item then clicking a disabled item while holding Shift', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [
            { id: '1' },
            { id: '2' },
            { id: '2.1' },
            { id: '3', disabled: true },
            { id: '4' },
          ],
        });

        fireEvent.click(view.getItemRoot('2'));
        expect(view.getSelectedTreeItems()).toEqual(['2']);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2']);
      });

      it.each([
        { name: 'multiple="opt-in"', multiple: 'opt-in' as const },
        { name: 'multiple', multiple: true as const },
      ])(
        'should not select disabled items that are part of the selected range with $name',
        async ({ multiple }) => {
          const view = await render({
            multiple,
            items: [{ id: '1' }, { id: '2', disabled: true }, { id: '3' }],
          });

          fireEvent.click(view.getItemRoot('1'));
          expect(view.getSelectedTreeItems()).toEqual(['1']);

          fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
          expect(view.getSelectedTreeItems()).toEqual(['1', '3']);
        },
      );

      it('should not crash when selecting multiple items in a deeply nested tree', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1', children: [{ id: '1.1', children: [{ id: '1.1.1' }] }] }, { id: '2' }],
          defaultExpandedItems: ['1', '1.1'],
        });

        fireEvent.click(view.getItemRoot('1.1.1'));
        fireEvent.click(view.getItemRoot('2'), { shiftKey: true });

        expect(view.getSelectedTreeItems()).toEqual(['1.1.1', '2']);
      });
    });
  });

  describe('checkbox item interaction', () => {
    describe('single selection', () => {
      it('should select un-selected item when clicking on a checkbox item', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          checkboxSelection: true,
        });

        expect(view.isItemSelected('1')).toBe(false);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(true);
      });

      it('should un-select selected item when clicking on a checkbox item', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: '1',
          checkboxSelection: true,
        });

        expect(view.isItemSelected('1')).toBe(true);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(false);
      });

      it('should not select an item when clicking on a disabled checkbox item', async () => {
        const view = await render({
          items: [{ id: '1', disabled: true }, { id: '2' }],
          checkboxSelection: true,
        });

        expect(view.isItemSelected('1')).toBe(false);
        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(false);
      });
    });

    describe('multi selection', () => {
      it('should select un-selected item and keep other items selected when clicking on a checkbox item', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['2'],
        });

        expect(view.getSelectedTreeItems()).toEqual(['2']);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
      });

      it('should un-select selected item when clicking on a checkbox item', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        expect(view.isItemSelected('1')).toBe(true);

        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(false);
      });

      it('should not select an item when clicking on a disabled item', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', disabled: true }, { id: '2' }],
        });

        expect(view.isItemSelected('1')).toBe(false);
        fireEvent.click(view.getItemRoot('1'));
        expect(view.isItemSelected('1')).toBe(false);
      });

      it('should replace the selection with the range from the last un-checked item when shift-clicking an item', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1' }, { id: '2' }, { id: '2.1' }, { id: '3' }, { id: '4' }],
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('2'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

        fireEvent.click(view.getItemRoot('2'));
        expect(view.getSelectedTreeItems()).toEqual(['1']);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(view.getSelectedTreeItems()).toEqual(['2', '2.1', '3']);
      });

      it('should keep the default propagation for the keys a partial checkboxSelectionPropagation omits', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { descendants: false },
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1.2', '1.1', '1']);
      });

      it('should not select the parent when selecting all the children if checkboxSelectionPropagation.parents is false', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
          defaultSelectedItems: ['1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { parents: false, descendants: false },
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(view.getSelectedTreeItems()).toEqual(['1.1', '1.2']);
      });

      it('should set the checkbox item as indeterminate when all its children are selected but the parent is not (no propagation)', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1.1', '1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { parents: false, descendants: false },
        });

        expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');
      });

      it('should set the checkbox item as indeterminate when some of its descendants are selected but the parent is not', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2', children: [{ id: '1.2.1' }] }],
            },
          ],
          defaultSelectedItems: ['1.2.1'],
          defaultExpandedItems: ['1', '1.2'],
        });

        expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');
      });

      it('should keep the checkbox item indeterminate after collapsing it and expanding another node', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            { id: '1', children: [{ id: '1.1' }, { id: '1.2' }] },
            { id: '2', children: [{ id: '2.1' }] },
          ],
          defaultSelectedItems: ['1.1'],
          defaultExpandedItems: ['1'],
        });

        expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');

        // Use expansion trigger to collapse/expand without toggling selection
        fireEvent.click(view.getItemExpansionTrigger('1')!);
        fireEvent.click(view.getItemExpansionTrigger('2')!);

        expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');
      });

      it('should keep parent indeterminate (3 levels) after collapsing the parent and expanding a sibling node', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [
                { id: '1.1', children: [{ id: '1.1.1' }, { id: '1.1.2' }] },
                { id: '1.2' },
              ],
            },
            { id: '2', children: [{ id: '2.1' }] },
          ],
          defaultSelectedItems: ['1.1.1'],
          defaultExpandedItems: ['1', '1.1'],
        });

        expect(view.getItemCheckbox('1.1')).toHaveAttribute('data-indeterminate');
        expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');

        // Use expansion trigger to collapse/expand without toggling selection
        fireEvent.click(view.getItemExpansionTrigger('1')!);
        fireEvent.click(view.getItemExpansionTrigger('2')!);

        expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');
      });

      it('should update the indeterminate state of the parent when selecting a child', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1' }, { id: '2', children: [{ id: '2.1' }, { id: '2.2' }] }],
          defaultExpandedItems: ['2'],
        });

        const parentCheckbox = view.getItemCheckbox('2');
        expect(parentCheckbox).not.toHaveAttribute('data-indeterminate');

        fireEvent.click(view.getItemRoot('2.1'));
        expect(parentCheckbox).toHaveAttribute('data-indeterminate');

        fireEvent.click(view.getItemRoot('2.1'));
        expect(parentCheckbox).not.toHaveAttribute('data-indeterminate');
      });
    });

    describe('multi selection with checkboxSelectionPropagation.descendants = true', () => {
      it('should select all the children when selecting a parent', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultExpandedItems: ['1'],

          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '1.1', '1.2']);
      });

      it('should deselect all the children when deselecting a parent', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1', '1.1', '1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual([]);
      });

      it('should not select the parent when selecting all the children', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(view.getSelectedTreeItems()).toEqual(['1.1', '1.2']);
      });

      it('should not unselect the parent when unselecting a children', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultSelectedItems: ['1', '1.1', '1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '1.2']);
      });
    });

    describe('multi selection with checkboxSelectionPropagation.parents = true', () => {
      it('should select all the parents when selecting a child', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1', children: [{ id: '1.1.1' }] }] }],
          defaultExpandedItems: ['1', '1.1'],
          checkboxSelectionPropagation: { parents: true, descendants: false },
        });

        fireEvent.click(view.getItemRoot('1.1.1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '1.1', '1.1.1']);
      });

      it('should deselect all the parents when deselecting a child', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [{ id: '1', children: [{ id: '1.1', children: [{ id: '1.1.1' }] }] }],
          defaultSelectedItems: ['1', '1.1', '1.1.1'],
          defaultExpandedItems: ['1', '1.1'],
          checkboxSelectionPropagation: { parents: true, descendants: false },
        });

        fireEvent.click(view.getItemRoot('1.1.1'));
        expect(view.getSelectedTreeItems()).toEqual([]);
      });
    });

    describe('selection propagation with disabled items', () => {
      it('should not select disabled descendants when selecting a parent', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2', disabled: true }, { id: '1.3' }],
            },
          ],
          defaultExpandedItems: ['1'],

          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '1.1', '1.3']);
      });

      it('should keep selected disabled descendants when deselecting a parent', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2', disabled: true }, { id: '1.3' }],
            },
          ],
          defaultSelectedItems: ['1', '1.1', '1.2', '1.3'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        expect(view.getSelectedTreeItems()).toEqual(['1', '1.1', '1.2', '1.3']);
        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1.2']);
      });

      it('should keep a selected disabled ancestor and deselect the ancestors above it when deselecting an item', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: true,
          items: [
            { id: '1', children: [{ id: '1.1', disabled: true, children: [{ id: '1.1.1' }] }] },
          ],
          defaultSelectedItems: ['1', '1.1', '1.1.1'],
          checkboxSelectionPropagation: { parents: true, descendants: false },
          onSelectedItemsChange,
        });

        // `1.1.1` is disabled through its parent, so only the action can deselect it.
        act(() => {
          view.actionsRef.current!.setItemSelection('1.1.1', false);
        });

        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1.1']);
      });

      it('should not select non-selectable descendants when selecting a parent', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2' }, { id: '1.3' }],
            },
          ],
          defaultExpandedItems: ['1'],

          checkboxSelectionPropagation: { descendants: true, parents: false },
          isItemSelectionDisabled: (item: any) => item.id === '1.2',
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '1.1', '1.3']);
      });

      it('should auto-select parent when all selectable children are selected (ignoring disabled children)', async () => {
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2', disabled: true }],
            },
          ],
          defaultSelectedItems: [],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { parents: true, descendants: false },
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(view.getSelectedTreeItems()).toEqual(['1', '1.1']);
      });

      it('should auto-select parent when all selectable children are selected (ignoring non-selectable children)', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2' }],
            },
          ],
          defaultSelectedItems: [],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { parents: true, descendants: false },
          isItemSelectionDisabled: (item: any) => item.id === '1.2',
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1.1', '1']);
      });

      it('should not auto-select a non-selectable parent even when all children are selected', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple: 'opt-in',
          checkboxSelection: true,
          items: [
            {
              id: '1',
              children: [{ id: '1.1' }, { id: '1.2' }],
            },
          ],
          defaultSelectedItems: ['1.2'],
          defaultExpandedItems: ['1'],
          checkboxSelectionPropagation: { parents: true, descendants: false },
          isItemSelectionDisabled: (item: any) => item.id === '1',
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1.1'));
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1.2', '1.1']);
      });
    });
  });

  describe('checkboxSelectionPropagation warning', () => {
    it('should warn when checkboxSelectionPropagation is used with single selection mode', async () => {
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        await render({
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        expect(consoleWarn.mock.calls.length).toBeGreaterThanOrEqual(1);
        expect(consoleWarn.mock.calls[0][0]).toContain('checkboxSelectionPropagation');
      } finally {
        consoleWarn.mockRestore();
      }
    });

    it('should not warn when checkboxSelectionPropagation is used with multiple selection mode', async () => {
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        await render({
          items: [{ id: '1', children: [{ id: '1.1' }] }],
          multiple: 'opt-in',
          checkboxSelectionPropagation: { descendants: true, parents: false },
        });

        expect(consoleWarn.mock.calls.length).toBe(0);
      } finally {
        consoleWarn.mockRestore();
      }
    });
  });

  describe('aria-multiselectable tree attribute', () => {
    it('should not have the attribute `aria-multiselectable` if using single select', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
      });

      expect(view.getRoot()).not.toHaveAttribute('aria-multiselectable');
    });

    it('should have the attribute `aria-multiselectable=true if using multi select`', async () => {
      const view = await render({ items: [{ id: '1' }, { id: '2' }], multiple: 'opt-in' });

      expect(view.getRoot()).toHaveAttribute('aria-multiselectable', 'true');
    });

    it.skipIf(controls)(
      'should not have the attribute `aria-multiselectable` while no item with a checkbox is rendered',
      async () => {
        const view = await render({
          items: [
            { id: '1', label: 'One' },
            { id: '2', label: 'Two' },
          ],
          multiple: 'opt-in',
          checkboxSelection: true,
          filterValue: '',
        });
        expect(view.getRoot()).not.toHaveAttribute('aria-multiselectable');

        await view.setProps({ filterValue: 'nothing matches' });

        expect(view.getAllTreeItemIds()).toEqual([]);
        expect(view.getRoot()).not.toHaveAttribute('aria-multiselectable');
      },
    );

    it.skipIf(!controls)(
      'should have the attribute `aria-multiselectable=true` if the rows render checkboxes',
      async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          multiple: 'opt-in',
          checkboxSelection: true,
        });

        expect(view.getRoot()).toHaveAttribute('aria-multiselectable', 'true');
      },
    );
  });

  describe('aria-selected item attribute (Tree.Item)', () => {
    describe('single selection', () => {
      it('should have the attribute `aria-selected=false` if not selected', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
        });

        expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'false');
      });

      it('should have the attribute `aria-selected=true` if selected', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: '1',
        });

        expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'true');
      });
    });

    describe('multi selection', () => {
      it('should have the attribute `aria-selected=false` if not selected', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }],
        });

        expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'false');
      });

      it('should have the attribute `aria-selected=true` if selected', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'true');
      });

      it('should keep `aria-selected` on a disabled item', async () => {
        const view = await render({
          multiple: 'opt-in',
          items: [{ id: '1', disabled: true }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        // A disabled row still supports selection: dropping the attribute would
        // stop screen readers announcing that it is selected.
        expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'true');
        expect(view.getItemRoot('2')).toHaveAttribute('aria-selected', 'false');
      });
    });
  });

  describe('checkbox state', () => {
    it('is unchecked while its item is not selected', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        checkboxSelection: true,
      });

      expect(view.getItemCheckbox('1')).toHaveAttribute('data-unchecked');
      expect(view.isItemSelected('1')).toBe(false);
    });

    it('is checked while its item is selected', async () => {
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        defaultSelectedItems: '1',
        checkboxSelection: true,
      });

      expect(view.getItemCheckbox('1')).toHaveAttribute('data-checked');
      expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'true');
    });

    it('is indeterminate while its item is partially selected', async () => {
      const view = await render({
        items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
        defaultSelectedItems: '1.1',
        defaultExpandedItems: ['1'],
        checkboxSelection: true,
      });
      expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');
      expect(view.isItemSelected('1')).toBe(false);
    });

    it('keeps the mixed state of a partially selected parent while the tree is disabled', async () => {
      const view = await render({
        items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
        defaultSelectedItems: '1.1',
        defaultExpandedItems: ['1'],
        checkboxSelection: true,
      });

      await view.setProps({ disabled: true });

      expect(view.getItemCheckbox('1')).toHaveAttribute('data-indeterminate');
    });

    it('should not show indeterminate when all selectable descendants are selected and some are disabled', async () => {
      const view = await render({
        multiple: 'opt-in',
        checkboxSelection: true,
        items: [
          {
            id: '1',
            children: [{ id: '1.1' }, { id: '1.2', disabled: true }, { id: '1.3' }],
          },
        ],
        defaultSelectedItems: ['1.1', '1.3'],
        defaultExpandedItems: ['1'],
        checkboxSelectionPropagation: { parents: true, descendants: false },
      });

      // All selectable descendants are selected, so parent should show checked (not mixed)
      expect(view.getItemCheckbox('1')).toHaveAttribute('data-checked');
    });

    it('should not show indeterminate when all selectable descendants are selected via isItemSelectionDisabled', async () => {
      const view = await render({
        multiple: 'opt-in',
        checkboxSelection: true,
        items: [
          {
            id: '1',
            children: [{ id: '1.1' }, { id: '1.2' }, { id: '1.3' }],
          },
        ],
        defaultSelectedItems: ['1.1', '1.3'],
        defaultExpandedItems: ['1'],
        checkboxSelectionPropagation: { parents: true, descendants: false },
        isItemSelectionDisabled: (item: any) => item.id === '1.2',
      });

      // '1.2' is not selectable, '1.1' and '1.3' are selected — parent should show checked
      expect(view.getItemCheckbox('1')).toHaveAttribute('data-checked');
    });

    it('should correctly handle checkbox status with deeply nested disabled items', async () => {
      const view = await render({
        multiple: 'opt-in',
        checkboxSelection: true,
        items: [
          {
            id: '1',
            children: [
              {
                id: '1.1',
                disabled: true,
                children: [{ id: '1.1.1' }],
              },
              { id: '1.2' },
            ],
          },
        ],
        defaultSelectedItems: ['1.2'],
        defaultExpandedItems: ['1', '1.1'],
        checkboxSelectionPropagation: { parents: true, descendants: false },
      });

      // '1.1' and its child '1.1.1' are disabled, so only '1.2' is selectable
      // Since '1.2' is selected, the parent should show checked
      expect(view.getItemCheckbox('1')).toHaveAttribute('data-checked');
    });

    it('keeps the checked state of a disabled item', async () => {
      const view = await render({
        multiple: 'opt-in',
        items: [{ id: '1', disabled: true }, { id: '2' }],
        defaultSelectedItems: ['1'],
        checkboxSelection: true,
      });

      expect(view.getItemCheckbox('1')).toHaveAttribute('data-checked');
      expect(view.getItemRoot('1')).toHaveAttribute('aria-selected', 'true');
      expect(view.getItemCheckbox('2')).toHaveAttribute('data-unchecked');
    });
  });

  describe('setItemSelection() api method', () => {
    describe('single selection', () => {
      it('should select un-selected item', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
        });

        act(() => {
          view.actionsRef.current!.setItemSelection('1', true);
        });

        expect(view.isItemSelected('1')).toBe(true);
      });

      it('should un-select selected item', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1'],
        });

        act(() => {
          view.actionsRef.current!.setItemSelection('1', false);
        });

        expect(view.isItemSelected('1')).toBe(false);
      });

      it('should keep the selection when deselecting an item that is not selected', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: '2',
          onSelectedItemsChange,
        });

        act(() => {
          view.actionsRef.current!.setItemSelection('1', false);
        });

        expect(view.isItemSelected('2')).toBe(true);
        expect(onSelectedItemsChange).not.toHaveBeenCalled();
      });

      it('should normalize uncontrolled multiple selection when switching to single mode', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['1', '2'],
          multiple: 'opt-in',
        });

        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);

        await view.setProps({ multiple: false });

        expect(view.getSelectedTreeItems()).toEqual(['1']);
      });
    });

    describe('multi selection', () => {
      it('should select an item without clearing the rest of the selection', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          defaultSelectedItems: ['2'],
          multiple: 'opt-in',
        });

        act(() => {
          view.actionsRef.current!.setItemSelection('1', true);
        });

        expect(view.getSelectedTreeItems()).toEqual(['1', '2']);
      });

      it('should deselect a single item and leave the others selected', async () => {
        const view = await render({
          items: [{ id: '1' }, { id: '2' }, { id: '3' }],
          defaultSelectedItems: ['1', '2', '3'],
          multiple: 'opt-in',
        });

        act(() => {
          view.actionsRef.current!.setItemSelection('1', false);
        });

        expect(view.getSelectedTreeItems()).toEqual(['2', '3']);
      });

      it('should propagate to the descendants of an already selected item', async () => {
        const view = await render({
          items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }],
          defaultExpandedItems: ['1'],
          multiple: 'opt-in',
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(view.getSelectedTreeItems()).toEqual(['1']);

        act(() => {
          view.actionsRef.current!.setItemSelection('1', true);
        });

        expect(view.getSelectedTreeItems()).toEqual(['1', '1.1', '1.2']);
      });

      it.each([
        {
          name: 'checking a parent checks its children',
          defaultSelectedItems: [],
          itemId: 'p',
          selected: true,
          expected: ['p', 'c1', 'c2'],
        },
        {
          name: 'unchecking a child unchecks its parent',
          defaultSelectedItems: ['p', 'c1', 'c2'],
          itemId: 'c1',
          selected: false,
          expected: ['c2'],
        },
      ])(
        'propagates while the tree is disabled: $name',
        async ({ defaultSelectedItems, itemId, selected, expected }) => {
          const view = await render({
            items: [{ id: 'p', children: [{ id: 'c1' }, { id: 'c2' }] }],
            multiple: true,
            disabled: true,
            defaultSelectedItems,
          });

          act(() => {
            view.actionsRef.current!.setItemSelection(itemId, selected);
          });

          expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual(expected);
        },
      );
    });

    it("does nothing for an item that doesn't support selection", async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        multiple: true,
        isItemSelectionDisabled: (item: any) => item.id === '2',
        onSelectedItemsChange,
      });

      act(() => {
        view.actionsRef.current!.setItemSelection('2', true);
      });

      expect(onSelectedItemsChange).not.toHaveBeenCalled();
      expect([...view.actionsRef.current!.getSelectedItemIds()]).toEqual([]);
    });
  });

  describe('canceling a deselection', () => {
    it.each([
      {
        name: 'single selection, press',
        multiple: false,
        selected: '1',
        imperative: false,
        empty: null,
      },
      {
        name: 'multiple selection, press',
        multiple: true,
        selected: ['1'],
        imperative: false,
        empty: [],
      },
      {
        name: 'single selection, setItemSelection',
        multiple: false,
        selected: '1',
        imperative: true,
        empty: null,
      },
      {
        name: 'multiple selection, setItemSelection',
        multiple: true,
        selected: ['1'],
        imperative: true,
        empty: [],
      },
    ])(
      'keeps the last item selected ($name)',
      async ({ multiple, selected, imperative, empty }) => {
        const onSelectedItemsChange = vi.fn((_selectedItems: any, eventDetails: any) => {
          eventDetails.cancel();
        });
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          multiple,
          checkboxSelection: true,
          defaultSelectedItems: selected,
          onSelectedItemsChange,
        });

        expect(view.isItemSelected('1')).toBe(true);
        if (imperative) {
          act(() => {
            view.actionsRef.current!.setItemSelection('1', false);
          });
        } else {
          fireEvent.click(view.getItemRoot('1'));
        }

        expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
        expect(onSelectedItemsChange.mock.calls[0][0]).toEqual(empty);
        expect(view.isItemSelected('1')).toBe(true);
      },
    );
  });

  describe('isItemSelectionDisabled prop', () => {
    describe('isItemSelectionDisabled as a function', () => {
      it('should not select an item when clicking if isItemSelectionDisabled returns true', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }],
          defaultExpandedItems: ['1'],
          isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(onSelectedItemsChange).not.toHaveBeenCalled();

        fireEvent.click(view.getItemRoot('1.1'));
        expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
        expect(onSelectedItemsChange.mock.calls[0][0]).toBe('1.1');
        expect(view.isItemSelected('1.1')).toBe(true);
      });

      it('should not have aria-selected attribute when item is not selectable (Tree.Item)', async () => {
        const view = await render({
          items: [{ id: '1', children: [{ id: '1.1' }] }, { id: '2' }],
          defaultExpandedItems: ['1'],
          isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
        });

        expect(view.getItemRoot('1')).not.toHaveAttribute('aria-selected');
        expect(view.getItemRoot('1.1')).toHaveAttribute('aria-selected', 'false');
      });
    });

    describe('checkbox item interaction', () => {
      it('should not select a non-selectable checkbox item when clicking on it', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          items: [{ id: '1' }, { id: '2' }],
          checkboxSelection: true,
          isItemSelectionDisabled: (item: any) => item.id === '1',
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1'));
        fireEvent.click(view.getItemRoot('1'));
        expect(onSelectedItemsChange).not.toHaveBeenCalled();

        fireEvent.click(view.getItemRoot('2'));
        expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
        expect(onSelectedItemsChange.mock.calls[0][0]).toBe('2');
      });
    });

    describe('with multi selection', () => {
      it('should not include non-selectable items when selecting a range', async () => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          items: [{ id: '1' }, { id: '2', children: [{ id: '2.1' }] }, { id: '3' }],
          multiple: 'opt-in',
          isItemSelectionDisabled: (item: any) => !!item.children && item.children.length > 0,
          onSelectedItemsChange,
        });

        fireEvent.click(view.getItemRoot('1'));
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1']);

        fireEvent.click(view.getItemRoot('3'), { shiftKey: true });
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '3']);
      });
    });
  });

  describe('select all', () => {
    it('selects the items under collapsed parents, in tree order, on Ctrl+A', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1', children: [{ id: '1.1' }, { id: '1.2' }] }, { id: '2' }],
        multiple: 'opt-in',
        onSelectedItemsChange,
      });

      act(() => {
        view.getItemRoot('1').focus();
      });
      fireEvent.keyDown(view.getItemRoot('1'), { key: 'a', ctrlKey: true });
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['1', '1.1', '1.2', '2']);
    });
  });

  describe('numeric ids', () => {
    it('should support defaultSelectedItems with a numeric id (single selection)', async () => {
      const view = await render({
        items: [{ id: 1 }, { id: 2 }],
        defaultSelectedItems: 1,
      });

      expect(view.isItemSelected(1)).toBe(true);
      expect(view.isItemSelected(2)).toBe(false);
    });

    it('should select an item with a numeric id on click (single selection)', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        items: [{ id: 1 }, { id: 2 }],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot(1));

      expect(onSelectedItemsChange.mock.calls.length).toBe(1);
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toBe(1);
    });

    it('should support defaultSelectedItems with numeric ids (multiple selection)', async () => {
      const view = await render({
        items: [{ id: 1 }, { id: 2 }, { id: 3 }],
        multiple: 'opt-in',
        defaultSelectedItems: [1, 3],
      });

      expect(view.isItemSelected(1)).toBe(true);
      expect(view.isItemSelected(2)).toBe(false);
      expect(view.isItemSelected(3)).toBe(true);
    });

    it('should support Ctrl+Click multi-selection with numeric ids', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        items: [{ id: 1 }, { id: 2 }, { id: 3 }],
        multiple: 'opt-in',
        defaultSelectedItems: [1],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot(2), { ctrlKey: true });

      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([1, 2]);
    });

    it('should support checkbox selection with numeric ids', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        items: [{ id: 1 }, { id: 2 }],
        multiple: 'opt-in',
        checkboxSelection: true,
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot(1));

      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([1]);
      expect(view.isItemSelected(1)).toBe(true);
    });

    it('should support setItemSelection with numeric ids', async () => {
      const view = await render({
        items: [{ id: 1 }, { id: 2 }],
      });

      expect(view.isItemSelected(1)).toBe(false);
      act(() => {
        view.actionsRef.current!.setItemSelection(1, true);
      });
      expect(view.isItemSelected(1)).toBe(true);
    });

    it('should expand a Shift selection range across a parent with the numeric id 0', async () => {
      const view = await render({
        multiple: 'opt-in',
        items: [{ id: 0, children: [{ id: 1 }] }, { id: 2 }],
        defaultExpandedItems: [0],
      });

      fireEvent.click(view.getItemRoot(1));
      expect(view.isItemSelected(1)).toBe(true);

      // Climbing out of item 0's subtree must not abort on the falsy `0` parent id.
      fireEvent.click(view.getItemRoot(2), { shiftKey: true });

      expect(view.isItemSelected(1)).toBe(true);
      expect(view.isItemSelected(2)).toBe(true);
    });

    it('prunes removed items from the selection so they do not leak into later callbacks', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        multiple: 'opt-in',
        items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
        defaultSelectedItems: ['a', 'b'],
        onSelectedItemsChange,
      });

      act(() => {
        view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('b'));
      });

      // Selecting another item must not re-introduce the removed 'b'.
      fireEvent.click(view.getItemRoot('c'), { ctrlKey: true });
      const lastPayload = onSelectedItemsChange.mock.calls.at(-1)![0] as string[];
      expect(lastPayload).not.toContain('b');
      expect(new Set(lastPayload)).toEqual(new Set(['a', 'c']));
    });

    it('should propagate selection to descendants with numeric ids', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        multiple: 'opt-in',
        checkboxSelection: true,
        items: [{ id: 1, children: [{ id: 11 }, { id: 12 }] }],
        defaultExpandedItems: [1],
        checkboxSelectionPropagation: { descendants: true },
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot(1));
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([1, 11, 12]);
    });

    it('should propagate selection to parents with numeric ids', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        multiple: 'opt-in',
        checkboxSelection: true,
        items: [{ id: 1, children: [{ id: 11 }] }],
        defaultExpandedItems: [1],
        checkboxSelectionPropagation: { parents: true },
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot(11));
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([11, 1]);
    });

    it('should update Shift+Click range correctly with numeric ids', async () => {
      const onSelectedItemsChange = vi.fn();

      const view = await render({
        multiple: 'opt-in',
        items: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot(2));
      fireEvent.click(view.getItemRoot(4), { shiftKey: true });
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([2, 3, 4]);

      // Shift+Click on a different target should replace the old range
      fireEvent.click(view.getItemRoot(1), { shiftKey: true });
      expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual([1, 2]);
    });
  });

  describe('range selection with a hidden anchor (regression)', () => {
    it.each([
      { name: 'multiple="opt-in"', multiple: 'opt-in' as const, expected: ['A'] },
      // The hidden item stays selected, as the range adds to the selection.
      { name: 'multiple', multiple: true as const, expected: ['B1', 'A'] },
    ])(
      'starts the range at the first row when the Shift anchor was hidden by collapsing its ancestor with $name',
      async ({ multiple, expected }) => {
        const onSelectedItemsChange = vi.fn();
        const view = await render({
          multiple,
          items: [{ id: 'A' }, { id: 'B', children: [{ id: 'B1' }] }, { id: 'C' }],
          onSelectedItemsChange,
        });

        // Expand B and select its child B1 — this sets the Shift anchor to B1.
        fireEvent.click(view.getItemExpansionTrigger('B')!);
        fireEvent.click(view.getItemRoot('B1'));
        expect(view.isItemSelected('B1')).toBe(true);

        // Collapse B so the anchor (B1) is no longer in the visible flat list.
        fireEvent.click(view.getItemExpansionTrigger('B')!);
        expect(view.isItemExpanded('B')).toBe(false);

        // Shift+Click a visible sibling. This previously threw an "Invalid range"
        // error from the visible-only range walk reaching a hidden endpoint.
        fireEvent.click(view.getItemRoot('A'), { shiftKey: true });

        // Without a shown anchor or selected row, the range starts at the first row.
        expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(expected);
      },
    );
  });

  describe('redundant change events (regression)', () => {
    it('does not fire onSelectedItemsChange when re-clicking an already-selected item', async () => {
      const onSelectedItemsChange = vi.fn();
      const view = await render({
        items: [{ id: '1' }, { id: '2' }],
        onSelectedItemsChange,
      });

      fireEvent.click(view.getItemRoot('1'));
      expect(view.isItemSelected('1')).toBe(true);
      expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);

      // Clicking the already-selected item leaves the model unchanged, so no
      // redundant onSelectedItemsChange should fire.
      fireEvent.click(view.getItemRoot('1'));
      expect(onSelectedItemsChange).toHaveBeenCalledTimes(1);
    });
  });
});
