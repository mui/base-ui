import { describe, it, expect, vi } from 'vitest';
import { act } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import type { DescribeTreeItem } from '#test-utils/describeTree';

const ITEMS: DescribeTreeItem[] = [
  {
    value: 'a',
    label: 'A',
    children: [
      { value: 'a1', label: 'A1' },
      { value: 'a2', label: 'A2' },
    ],
  },
  { value: 'b', label: 'B', children: [{ value: 'b1', label: 'B1' }] },
  { value: 'c', label: 'C' },
];

describeTree('Tree actionsRef', ({ render }) => {
  describe('expandAll / collapseAll', () => {
    it('expands and then collapses every expandable item', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({ items: ITEMS, uncontrolled: true, onExpandedValueChange });

      await act(async () => view.actionsRef.current!.expandAll());
      expect(view.getAllTreeItemIds()).toEqual(['a', 'a1', 'a2', 'b', 'b1', 'c']);

      act(() => view.actionsRef.current!.collapseAll());
      expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual([]);
    });

    it('collapseAll on an already-collapsed tree reports no change', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({ items: ITEMS, uncontrolled: true, onExpandedValueChange });

      act(() => view.actionsRef.current!.collapseAll());
      expect(onExpandedValueChange).not.toHaveBeenCalled();
    });
  });

  describe('applyTransaction placements', () => {
    it('inserts relative to a reference item, inside its parent', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true, defaultExpandedValue: ['a'] });

      await act(() =>
        view.actionsRef.current!.applyTransaction((transaction) => {
          transaction.add({ value: 'a0', label: 'A0' }, { before: 'a1' });
          transaction.add({ value: 'a3', label: 'A3' }, { after: 'a2' });
        }),
      );

      expect(view.getAllTreeItemIds()).toEqual(['a', 'a0', 'a1', 'a2', 'a3', 'b', 'c']);
    });

    it('inserts at root level for a root reference item', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true });

      await act(() =>
        view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ value: 'z', label: 'Z' }, { before: 'c' }),
        ),
      );

      expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'z', 'c']);
    });

    it('skips an insertion next to an unknown reference item', async () => {
      const onItemsChange = vi.fn();
      const view = await render({ items: ITEMS, uncontrolled: true, onItemsChange });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      let changed: boolean | undefined;
      await act(async () => {
        changed = await view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ value: 'z', label: 'Z' }, { after: 'nope' }),
        );
      });

      expect(changed).toBe(false);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('under the value "nope"'));
      expect(onItemsChange).not.toHaveBeenCalled();
      expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
    });
  });

  describe('getItemIndex', () => {
    it('reports the index within the item’s own parent', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true, defaultExpandedValue: ['a'] });

      expect(view.actionsRef.current!.getItemIndex('a')).toBe(0);
      expect(view.actionsRef.current!.getItemIndex('c')).toBe(2);
      // Sibling index, not a flat-list index.
      expect(view.actionsRef.current!.getItemIndex('a2')).toBe(1);
    });
  });

  describe('isItemExpandable', () => {
    it('answers from the item’s children, not its expanded state', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true });

      expect(view.actionsRef.current!.isItemExpandable('a')).toBe(true);
      expect(view.actionsRef.current!.isItemExpandable('c')).toBe(false);
      expect(view.actionsRef.current!.isItemExpandable('nope')).toBe(false);

      await act(async () => view.actionsRef.current!.expandAll());
      expect(view.actionsRef.current!.isItemExpandable('a')).toBe(true);
    });
  });
});
