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
      <Tree.Root items={[{ value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] }]}>
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.value}`} />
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
            value: 'a',
            label: 'A',
            children: [{ value: 'a1', label: 'A1', children: [{ value: 'a11', label: 'A11' }] }],
          },
        ]}
        defaultExpandedValue={['a', 'a1']}
      >
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.value}`} />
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
            value: 'a',
            label: 'A',
            children: [{ value: 'a1', label: 'A1', children: [{ value: 'a11', label: 'A11' }] }],
          },
        ]}
        defaultExpandedValue={['a', 'a1']}
        actionsRef={actionsRef}
      >
        <Tree.List>
          {(item) => (
            <Tree.Item value={item.value}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.value}`} />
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

    await apply((transaction) => transaction.add({ value: 'b', label: 'B' }));
    expect(lastFlags()).toEqual([false, true]);

    await apply((transaction) =>
      transaction.add({ value: 'a2', label: 'A2' }, { parentValue: 'a' }),
    );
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
            { value: 'a', label: 'A', children: [{ value: 'a1', label: 'A1' }] },
            { value: 'b', label: 'B', children: [{ value: 'b1', label: 'B1' }] },
          ],
        },
        { label: 'Files', items: [{ value: 'c', label: 'C' }] },
      ],
      {
        getValue: (item: Tree.DefaultItem) => item.value,
        getLabel: (item) => item.label,
        getChildren: (item) => item.children,
      },
    );
    await render(
      <Tree.Root items={items} defaultExpandedValue={['a', 'b']}>
        <Tree.List>
          {(item: Tree.DefaultItem) => (
            <Tree.Item value={item.value}>
              <Tree.ItemIndentGuide data-testid={`guide-${item.value}`} />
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
        const itemValue = `item-${index}`;
        const parentValue = index === 0 ? null : `item-${index - 1}`;
        itemMetaLookup[getItemIdKey(itemValue)] = {
          value: itemValue,
          parentValue,
          level: index + 1,
          expandable: index < depth - 1,
          disabled: false,
          resolvedDisabled: false,
          selectable: true,
          label: itemValue,
        };
        itemOrderedChildrenIdsLookup[getParentKey(parentValue)] = [itemValue];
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
