import { describe, it, expect, vi } from 'vitest';
import { act } from '@mui/internal-test-utils';
import { describeTree } from '#test-utils/describeTree';
import type { DescribeTreeItem } from '#test-utils/describeTree';

const ITEMS: DescribeTreeItem[] = [
  {
    id: 'a',
    label: 'A',
    children: [
      { id: 'a1', label: 'A1' },
      { id: 'a2', label: 'A2' },
    ],
  },
  { id: 'b', label: 'B', children: [{ id: 'b1', label: 'B1' }] },
  { id: 'c', label: 'C' },
];

describeTree('Tree actionsRef', ({ render }) => {
  describe('expandAll / collapseAll', () => {
    it('expands and then collapses every expandable item', async () => {
      const onExpandedItemsChange = vi.fn();
      const view = await render({ items: ITEMS, uncontrolled: true, onExpandedItemsChange });

      await act(async () => view.actionsRef.current!.expandAll());
      expect(view.getAllTreeItemIds()).toEqual(['a', 'a1', 'a2', 'b', 'b1', 'c']);

      act(() => view.actionsRef.current!.collapseAll());
      expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
      expect(onExpandedItemsChange.mock.calls.at(-1)![0]).toEqual([]);
    });

    it('collapseAll on an already-collapsed tree reports no change', async () => {
      const onExpandedItemsChange = vi.fn();
      const view = await render({ items: ITEMS, uncontrolled: true, onExpandedItemsChange });

      act(() => view.actionsRef.current!.collapseAll());
      expect(onExpandedItemsChange).not.toHaveBeenCalled();
    });
  });

  describe('applyTransaction placements', () => {
    it('inserts relative to a reference item, inside its parent', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true, defaultExpandedItems: ['a'] });

      await act(() =>
        view.actionsRef.current!.applyTransaction((transaction) => {
          transaction.add({ id: 'a0', label: 'A0' }, { before: 'a1' });
          transaction.add({ id: 'a3', label: 'A3' }, { after: 'a2' });
        }),
      );

      expect(view.getAllTreeItemIds()).toEqual(['a', 'a0', 'a1', 'a2', 'a3', 'b', 'c']);
    });

    it('inserts at root level for a root reference item', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true });

      await act(() =>
        view.actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ id: 'z', label: 'Z' }, { before: 'c' }),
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
          transaction.add({ id: 'z', label: 'Z' }, { after: 'nope' }),
        );
      });

      expect(changed).toBe(false);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('under ID "nope"'));
      expect(onItemsChange).not.toHaveBeenCalled();
      expect(view.getAllTreeItemIds()).toEqual(['a', 'b', 'c']);
    });
  });

  describe('getItemIndex', () => {
    it('reports the index within the item’s own parent', async () => {
      const view = await render({ items: ITEMS, uncontrolled: true, defaultExpandedItems: ['a'] });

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
