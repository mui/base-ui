import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import type { TreeItemValue, TreeRootActions } from '../store/types';

/**
 * All tests related to keyboard navigation (e.g.: expanding using "Enter" and "ArrowRight")
 * are located in the `TreeRoot.keyboard.test.tsx` file.
 */
describeTree('TreeRoot - Expansion', ({ render }) => {
  describe('model props (expandedValue, defaultExpandedValue, onExpandedValueChange)', () => {
    it('should not expand items when no default state and no control state are defined', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
      });

      expect(view.isItemExpanded('1')).toBe(false);
      expect(view.getAllTreeItemIds()).toEqual(['1', '2']);
    });

    it('should use the default state when defined', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        defaultExpandedValue: ['1'],
      });

      expect(view.isItemExpanded('1')).toBe(true);
      expect(view.getAllTreeItemIds()).toEqual(['1', '1.1', '2']);
    });

    it('should use the controlled state when defined', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandedValue: ['1'],
      });

      expect(view.isItemExpanded('1')).toBe(true);
    });

    it('should use the controlled state instead of the default state when both are defined', async () => {
      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }] },
          { value: '2', children: [{ value: '2.1' }] },
        ],
        expandedValue: ['1'],
        defaultExpandedValue: ['2'],
      });

      expect(view.isItemExpanded('1')).toBe(true);
      expect(view.isItemExpanded('2')).toBe(false);
    });

    it('should react to controlled state update', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        expandedValue: [],
      });

      await view.setProps({ expandedValue: ['1'] });
      expect(view.isItemExpanded('1')).toBe(true);
    });

    it('should call onExpandedValueChange when expanding an item (add to empty list)', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        expandOnClick: true,
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['1']);
      expect(onExpandedValueChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should call onExpandedValueChange when expanding an item (add to non-empty list)', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }] },
          { value: '2', children: [{ value: '2.1' }] },
        ],
        expandOnClick: true,
        onExpandedValueChange,
        defaultExpandedValue: ['1'],
      });

      fireEvent.click(view.getItemRoot('2'));

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['1', '2']);
      expect(onExpandedValueChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should call onExpandedValueChange when collapsing an item', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }] },
          { value: '2', children: [{ value: '2.1' }] },
        ],
        expandOnClick: true,
        onExpandedValueChange,
        defaultExpandedValue: ['1'],
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual([]);
      expect(onExpandedValueChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'item-press');
    });

    it('should not expand when onExpandedValueChange cancels the event', async () => {
      const onExpandedValueChange = vi.fn((_expandedItems: string[], eventDetails: any) => {
        eventDetails.cancel();
      });

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        expandOnClick: true,
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemRoot('1'));

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(view.isItemExpanded('1')).toBe(false);
    });

    it('should pass reason "imperative-action" when using setItemExpansion', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        onExpandedValueChange,
      });

      act(() => {
        view.actionsRef.current!.setItemExpansion('1', true);
      });

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![1]).toHaveProperty(
        'reason',
        'imperative-action',
      );
    });

    it('should apply an expansion that onExpandedValueChange makes after the change it reports', async () => {
      const actionsRef: { current: TreeRootActions | null } = { current: null };
      const onExpandedValueChange = vi.fn((expandedValue: TreeItemValue[]) => {
        if (expandedValue.includes('1') && !expandedValue.includes('1.1')) {
          actionsRef.current!.setItemExpansion('1.1', true);
        }
      });
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1', children: [{ value: '1.1.1' }] }] }],
        actionsRef,
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemExpansionTrigger('1')!);

      expect(onExpandedValueChange.mock.calls.map(([expandedValue]) => expandedValue)).toEqual([
        ['1'],
        ['1', '1.1'],
      ]);
      expect(view.isItemExpanded('1')).toBe(true);
      expect(view.isItemExpanded('1.1')).toBe(true);
    });
  });

  // A controlled component must not mutate its own state; only the parent's
  // prop should drive it. These tests interact under a STATIC controlled
  // `expandedValue={[]}` prop (with handlers that never feed the change back):
  // the intent is reported via `onExpandedValueChange`, but the item stays collapsed
  // because `TreeExpansionPlugin` only writes `expandedValue` when the prop is
  // uncontrolled (`state.expandedValueProp === undefined`), matching the
  // Calendar/DateField `valueProp` pattern.
  describe('controlled mode', () => {
    it('should report the intended toggle when clicking the expansion trigger while controlled', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandedValue: [],
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(false);

      fireEvent.click(view.getItemExpansionTrigger('1')!);

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['1']);
      expect(onExpandedValueChange.mock.calls.at(-1)![1]).toHaveProperty('reason', 'trigger-press');
    });

    it('keeps the expanded items the parent leaves out of the items when reporting a toggle', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [
          { value: 'documents', children: [{ value: 'resume' }] },
          { value: 'notes', children: [{ value: 'todo' }] },
        ],
        expandedValue: ['documents', 'notes'],
        onExpandedValueChange,
      });
      // The parent filters the items itself.
      await view.setItems([{ value: 'notes', children: [{ value: 'todo' }] }]);

      fireEvent.click(view.getItemExpansionTrigger('notes')!);

      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['documents']);
    });

    it('should report the intended toggle when clicking the item (expandOnClick) while controlled', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandedValue: [],
        expandOnClick: true,
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(false);

      fireEvent.click(view.getItemRoot('1'));

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['1']);
    });

    it('should not expand when clicking the expansion trigger while controlled', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandedValue: [],
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(false);

      fireEvent.click(view.getItemExpansionTrigger('1')!);

      // The parent never updated the prop, so it should stay collapsed.
      expect(view.isItemExpanded('1')).toBe(false);
      expect(view.getAllTreeItemIds()).toEqual(['1', '2']);
    });

    it('should not expand when clicking the item (expandOnClick) while controlled', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandedValue: [],
        expandOnClick: true,
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(false);

      fireEvent.click(view.getItemRoot('1'));

      expect(view.isItemExpanded('1')).toBe(false);
      expect(view.getAllTreeItemIds()).toEqual(['1', '2']);
    });
  });

  describe('item click interaction', () => {
    it('should expand collapsed item when clicking on an item', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandOnClick: true,
      });

      expect(view.isItemExpanded('1')).toBe(false);
      fireEvent.click(view.getItemRoot('1'));
      expect(view.isItemExpanded('1')).toBe(true);
    });

    it('should collapse expanded item when clicking on an item', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandOnClick: true,
        defaultExpandedValue: ['1'],
      });

      expect(view.isItemExpanded('1')).toBe(true);
      fireEvent.click(view.getItemRoot('1'));
      expect(view.isItemExpanded('1')).toBe(false);
    });

    it('should not expand collapsed item when clicking on a disabled item', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', disabled: true, children: [{ value: '1.1' }] }, { value: '2' }],
        expandOnClick: true,
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(false);
      fireEvent.click(view.getItemRoot('1'));
      expect(view.isItemExpanded('1')).toBe(false);
      expect(onExpandedValueChange).not.toHaveBeenCalled();
    });

    it('should not collapse expanded item when clicking on a disabled item', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', disabled: true, children: [{ value: '1.1' }] }, { value: '2' }],
        defaultExpandedValue: ['1'],
        expandOnClick: true,
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(true);
      fireEvent.click(view.getItemRoot('1'));
      expect(view.isItemExpanded('1')).toBe(true);
      expect(onExpandedValueChange).not.toHaveBeenCalled();
    });

    it('should toggle expansion once when double-clicking a label', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandOnClick: true,
        onExpandedValueChange,
      });

      const label = view.getItemText('1')!;
      fireEvent.click(label, { detail: 1 });
      fireEvent.click(label, { detail: 2 });
      fireEvent.doubleClick(label, { detail: 2 });

      expect(view.isItemExpanded('1')).toBe(true);
      expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
    });

    it('should expand collapsed item when clicking on an item label', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
        expandOnClick: true,
      });

      expect(view.isItemExpanded('1')).toBe(false);
      fireEvent.click(view.getItemText('1')!);
      expect(view.isItemExpanded('1')).toBe(true);
    });
  });

  describe('aria-expanded item attribute', () => {
    it('should have the attribute `aria-expanded=false` if collapsed', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
      });

      expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'false');
    });

    it('should have the attribute `aria-expanded=true` if expanded', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        defaultExpandedValue: ['1'],
      });

      expect(view.getItemRoot('1')).toHaveAttribute('aria-expanded', 'true');
    });

    it('should not have the attribute `aria-expanded` if no children are present', async () => {
      const view = await render({
        items: [{ value: '1' }],
      });

      expect(view.getItemRoot('1')).not.toHaveAttribute('aria-expanded');
    });

    it('should not mark an expanded item that has no children as expanded', async () => {
      const view = await render({
        items: [{ value: '1' }],
        defaultExpandedValue: ['1'],
      });

      expect(view.getItemRoot('1')).not.toHaveAttribute('aria-expanded');
      expect(view.getItemRoot('1')).not.toHaveAttribute('data-expanded');
    });
  });

  describe('Tree.ItemExpansionTrigger', () => {
    it('should not render the expansion trigger for items without children', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
      });

      expect(view.getItemExpansionTrigger('1')).not.toBe(null);
      expect(view.getItemExpansionTrigger('2')).toBe(null);
    });

    it('should expand a collapsed item when clicking the expansion trigger', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
      });

      expect(view.isItemExpanded('1')).toBe(false);
      fireEvent.click(view.getItemExpansionTrigger('1')!);
      expect(view.isItemExpanded('1')).toBe(true);
    });

    it('should collapse an expanded item when clicking the expansion trigger', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        defaultExpandedValue: ['1'],
      });

      expect(view.isItemExpanded('1')).toBe(true);
      fireEvent.click(view.getItemExpansionTrigger('1')!);
      expect(view.isItemExpanded('1')).toBe(false);
    });

    it('should not toggle a disabled item when clicking its expansion trigger', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', disabled: true, children: [{ value: '1.1' }] }],
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemExpansionTrigger('1')!);
      expect(view.isItemExpanded('1')).toBe(false);
      expect(onExpandedValueChange).not.toHaveBeenCalled();
    });

    it('should not select the item when clicking the expansion trigger', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
      });

      fireEvent.click(view.getItemExpansionTrigger('1')!);
      expect(view.isItemSelected('1')).toBe(false);
    });

    it('should not double-toggle expansion when expandOnClick is true and clicking the expansion trigger', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        expandOnClick: true,
        onExpandedValueChange,
      });

      expect(view.isItemExpanded('1')).toBe(false);
      fireEvent.click(view.getItemExpansionTrigger('1')!);
      // The item should be expanded (not toggled twice back to collapsed)
      expect(view.isItemExpanded('1')).toBe(true);
      // onExpandedValueChange should only be called once
      expect(onExpandedValueChange.mock.calls.length).toBe(1);
    });
  });

  describe('items changes', () => {
    it.each([
      {
        // `3` isn't in the tree yet, as after `setItemExpansion()` on an item to add.
        name: 'only the items still in the tree while uncontrolled',
        props: { defaultExpandedValue: ['1', '2', '3'] },
        expected: ['2'],
      },
      {
        // The parent filters `3` out of the items itself.
        name: 'the items the parent passes while controlled',
        props: { expandedValue: ['1', '2', '3'] },
        expected: ['2', '3'],
      },
    ])('reports $name when a removal collapses an item', async ({ props, expected }) => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }] },
          { value: '2', children: [{ value: '2.1' }] },
        ],
        ...props,
        onExpandedValueChange,
      });

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
      });

      expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
      expect(onExpandedValueChange.mock.calls[0][0]).toEqual(expected);
      expect(onExpandedValueChange.mock.calls[0][1]).toHaveProperty('reason', 'missing');
    });

    it('does not report a removed item the controlled parent still passes', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }] },
          { value: '2', children: [{ value: '2.1' }] },
        ],
        uncontrolled: true,
        expandedValue: ['1'],
        onExpandedValueChange,
      });

      // The parent hasn't passed the pruned `expandedValue` yet.
      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
        view.actionsRef.current!.setItemExpansion('2', true);
      });

      expect(onExpandedValueChange.mock.calls.map(([expandedValue]) => expandedValue)).toEqual([
        [],
        ['2'],
      ]);
    });

    it('does not report an item removed earlier when the controlled parent still passes it', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [
          { value: '1', children: [{ value: '1.1' }] },
          { value: '2', children: [{ value: '2.1' }] },
          { value: '3', children: [{ value: '3.1' }] },
        ],
        uncontrolled: true,
        expandedValue: ['1', '2', '3'],
        onExpandedValueChange,
      });

      // The parent hasn't passed the pruned `expandedValue` yet.
      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('1'));
        await view.actionsRef.current!.applyTransaction((transaction) => transaction.remove('2'));
      });

      expect(onExpandedValueChange.mock.calls.map(([expandedValue]) => expandedValue)).toEqual([
        ['2', '3'],
        ['3'],
      ]);
    });
  });

  describe('while filtered', () => {
    it('expands only the siblings the filter shows on *', async () => {
      const view = await render({
        items: [
          { value: 'fruits', children: [{ value: 'apple' }] },
          { value: 'vegetables', children: [{ value: 'carrot' }] },
        ],
        filterValue: 'fruit',
      });
      fireEvent.click(view.getItemExpansionTrigger('fruits')!);
      expect(view.isItemExpanded('fruits')).toBe(false);

      act(() => view.getItemRoot('fruits').focus());
      fireEvent.keyDown(view.getItemRoot('fruits'), { key: '*' });
      expect(view.isItemExpanded('fruits')).toBe(true);
      await view.setProps({ filterValue: '' });

      expect(view.isItemExpanded('vegetables')).toBe(false);
    });
  });

  it('should keep its expansion when onExpandedValueChange mutates the array it receives', async () => {
    const view = await render({
      items: [{ value: '1', children: [{ value: '1.1' }] }],
      onExpandedValueChange: (expandedValue: TreeItemValue[]) => {
        expandedValue.pop();
      },
    });

    fireEvent.click(view.getItemExpansionTrigger('1')!);
    expect(view.isItemExpanded('1')).toBe(true);
  });

  describe('setItemExpansion API method', () => {
    it('should keep the expansion of an item added later without reporting it', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        onExpandedValueChange,
      });

      act(() => {
        view.actionsRef.current!.setItemExpansion('2', true);
      });
      expect(onExpandedValueChange).not.toHaveBeenCalled();

      await act(async () => {
        await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ value: '2', label: '2', children: [{ value: '2.1', label: '2.1' }] }),
        );
      });
      expect(view.isItemExpanded('2')).toBe(true);
    });

    it('should expand a collapsed item', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
      });

      act(() => {
        view.actionsRef.current!.setItemExpansion('1', true);
      });

      expect(view.isItemExpanded('1')).toBe(true);
    });

    it('should collapse an expanded item', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        defaultExpandedValue: ['1'],
      });

      act(() => {
        view.actionsRef.current!.setItemExpansion('1', false);
      });

      expect(view.isItemExpanded('1')).toBe(false);
    });

    it('should do nothing when expanding an already expanded item', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        defaultExpandedValue: ['1'],
        onExpandedValueChange,
      });

      act(() => {
        view.actionsRef.current!.setItemExpansion('1', true);
      });

      expect(view.isItemExpanded('1')).toBe(true);
      expect(onExpandedValueChange.mock.calls.length).toBe(0);
    });

    it('should do nothing when collapsing an already collapsed item', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }],
        onExpandedValueChange,
      });

      act(() => {
        view.actionsRef.current!.setItemExpansion('1', false);
      });

      expect(view.isItemExpanded('1')).toBe(false);
      expect(onExpandedValueChange.mock.calls.length).toBe(0);
    });

    it('should handle rapid expand and collapse of the same item', async () => {
      const view = await render({
        items: [{ value: '1', children: [{ value: '1.1' }] }, { value: '2' }],
      });

      // Rapidly toggle expansion
      act(() => {
        view.actionsRef.current!.setItemExpansion('1', true);
      });
      act(() => {
        view.actionsRef.current!.setItemExpansion('1', false);
      });
      act(() => {
        view.actionsRef.current!.setItemExpansion('1', true);
      });

      expect(view.isItemExpanded('1')).toBe(true);
      expect(view.getAllTreeItemIds()).toEqual(['1', '1.1', '2']);
    });
  });

  describe('numeric values', () => {
    it('should support defaultExpandedValue with numeric values', async () => {
      const view = await render({
        items: [{ value: 1, children: [{ value: 11 }] }, { value: 2 }],
        defaultExpandedValue: [1],
      });

      expect(view.isItemExpanded(1)).toBe(true);
      expect(view.getAllTreeItemIds()).toEqual(['1', '11', '2']);
    });

    it('should support controlled expandedValue with numeric values', async () => {
      const view = await render({
        items: [{ value: 1, children: [{ value: 11 }] }, { value: 2 }],
        expandedValue: [1],
      });

      expect(view.isItemExpanded(1)).toBe(true);
    });

    it('should call onExpandedValueChange with numeric values on click', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [{ value: 1, children: [{ value: 11 }] }, { value: 2 }],
        expandOnClick: true,
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemRoot(1));

      expect(onExpandedValueChange.mock.calls.length).toBe(1);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual([1]);
    });

    it('should support setItemExpansion with numeric values', async () => {
      const view = await render({
        items: [{ value: 1, children: [{ value: 11 }] }],
      });

      expect(view.isItemExpanded(1)).toBe(false);
      act(() => {
        view.actionsRef.current!.setItemExpansion(1, true);
      });
      expect(view.isItemExpanded(1)).toBe(true);
    });

    it('should support expandAll with numeric values', async () => {
      const onExpandedValueChange = vi.fn();

      const view = await render({
        items: [
          { value: 1, children: [{ value: 11 }] },
          { value: 2, children: [{ value: 21 }] },
          { value: 3 },
        ],
        onExpandedValueChange,
      });

      act(() => {
        void view.actionsRef.current!.expandAll();
      });

      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual([1, 2]);
    });
  });
});
