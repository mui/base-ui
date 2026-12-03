import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { TreeStoreTap } from '#test-utils/TreeStoreTap';
import { Tree } from '..';
import type { TreeStore } from '../store/TreeStore';
import { getItemIdKey, getParentKey } from '../utils/itemIdKey';
import { selectAncestorLastChildFlags } from './selectAncestorLastChildFlags';

const { render } = createRenderer();

describe('<Tree.ItemIndentGuide />', () => {
  it('exposes the row level through aria-level only', async () => {
    await render(
      <Tree.Root items={[{ id: 'a', label: 'A', children: [{ id: 'a1', label: 'A1' }] }]}>
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.id}`} />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    act(() => screen.getByRole('treeitem', { name: 'A' }).focus());
    fireEvent.keyDown(screen.getByRole('treeitem', { name: 'A' }), { key: 'ArrowRight' });

    const child = screen.getByRole('treeitem', { name: 'A1' });
    expect(child).toHaveAttribute('aria-level', '2');
    expect(child).not.toHaveAttribute('data-level');
    expect(screen.getByTestId('guide-a1')).not.toHaveAttribute('data-level');
  });

  it('gives each indent guide line the level of the ancestor it belongs to', async () => {
    await render(
      <Tree.Root
        items={[
          {
            id: 'a',
            label: 'A',
            children: [{ id: 'a1', label: 'A1', children: [{ id: 'a11', label: 'A11' }] }],
          },
        ]}
        defaultExpandedItems={['a', 'a1']}
      >
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.id}`} />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    const lines = Array.from(screen.getByTestId('guide-a11').children) as HTMLElement[];
    expect(lines.map((line) => line.getAttribute('data-level'))).toEqual(['1', '2']);
    expect(lines.map((line) => line.style.getPropertyValue('--tree-indent-guide-level'))).toEqual([
      '1',
      '2',
    ]);
  });

  it('updates data-last as the items change', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Tree.DefaultItem>>();
    await render(
      <Tree.Root
        defaultItems={[
          {
            id: 'a',
            label: 'A',
            children: [{ id: 'a1', label: 'A1', children: [{ id: 'a11', label: 'A11' }] }],
          },
        ]}
        defaultExpandedItems={['a', 'a1']}
        actionsRef={actionsRef}
      >
        <Tree.List>
          {(item) => (
            <Tree.Item itemId={item.id}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.id}`} />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    // Whether `a` and `a1`, the ancestors of `a11`, are the last children of their parents.
    const lastFlags = () =>
      Array.from(screen.getByTestId('guide-a11').children, (line) =>
        line.hasAttribute('data-last'),
      );
    const apply = (record: (transaction: Tree.ItemTransaction<Tree.DefaultItem>) => void) =>
      act(async () => {
        await actionsRef.current!.applyTransaction(record);
      });

    expect(lastFlags()).toEqual([true, true]);

    await apply((transaction) => transaction.add({ id: 'b', label: 'B' }));
    expect(lastFlags()).toEqual([false, true]);

    await apply((transaction) => transaction.add({ id: 'a2', label: 'A2' }, { parentId: 'a' }));
    expect(lastFlags()).toEqual([false, false]);

    await apply((transaction) => transaction.move('a2', { before: 'a1' }));
    expect(lastFlags()).toEqual([false, true]);

    await apply((transaction) => transaction.remove('b'));
    expect(lastFlags()).toEqual([true, true]);
  });

  it('marks the line of the last top-level item of a group with data-last', async () => {
    const items = Tree.createItems(
      [
        {
          label: 'Folders',
          items: [
            { id: 'a', label: 'A', children: [{ id: 'a1', label: 'A1' }] },
            { id: 'b', label: 'B', children: [{ id: 'b1', label: 'B1' }] },
          ],
        },
        { label: 'Files', items: [{ id: 'c', label: 'C' }] },
      ],
      {
        getId: (item: Tree.DefaultItem) => item.id,
        getLabel: (item) => item.label,
        getChildren: (item) => item.children,
      },
    );
    await render(
      <Tree.Root items={items} defaultExpandedItems={['a', 'b']}>
        <Tree.List>
          {(item: Tree.DefaultItem) => (
            <Tree.Item itemId={item.id}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.id}`} />
              {item.label}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByTestId('guide-a1').children[0]).not.toHaveAttribute('data-last');
    expect(screen.getByTestId('guide-b1').children[0]).toHaveAttribute('data-last');
  });

  describe('selectAncestorLastChildFlags', () => {
    it('computes flags lazily for a deep item without recursively walking the tree', async () => {
      const storeRef = React.createRef<TreeStore | null>();
      const depth = 5000;
      const itemMetaLookup: TreeStore['state']['itemMetaLookup'] = Object.create(null);
      const itemOrderedChildrenIdsLookup: TreeStore['state']['itemOrderedChildrenIdsLookup'] =
        Object.create(null);

      for (let index = 0; index < depth; index += 1) {
        const itemId = `item-${index}`;
        const parentId = index === 0 ? null : `item-${index - 1}`;
        itemMetaLookup[getItemIdKey(itemId)] = {
          id: itemId,
          parentId,
          level: index + 1,
          expandable: index < depth - 1,
          disabled: false,
          resolvedDisabled: false,
          selectable: true,
          label: itemId,
        };
        itemOrderedChildrenIdsLookup[getParentKey(parentId)] = [itemId];
      }

      await render(
        <Tree.Root defaultItems={[]}>
          <TreeStoreTap storeRef={storeRef} />
        </Tree.Root>,
      );
      act(() => {
        storeRef.current!.update({ itemMetaLookup, itemOrderedChildrenIdsLookup });
      });

      const flags = selectAncestorLastChildFlags(storeRef.current!.state, `item-${depth - 1}`);
      expect(flags).toHaveLength(depth - 1);
      expect(flags.every(Boolean)).toBe(true);
    });
  });
});
