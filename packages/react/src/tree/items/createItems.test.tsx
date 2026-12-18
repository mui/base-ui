import * as React from 'react';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { describe, expect, it, vi } from 'vitest';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

const { render } = createRenderer();

interface Node {
  key: string;
  name: string;
  nodes?: Node[];
  locked?: boolean;
  selectionLocked?: boolean;
}

function createNodeCollection(data: readonly Node[] | undefined) {
  return Tree.createItems(data, {
    getValue: (item) => item.key,
    getLabel: (item) => item.name,
    getChildren: (item) => item.nodes,
    isDisabled: (item) => item.locked ?? false,
    isSelectionDisabled: (item) => item.selectionLocked ?? item.locked ?? false,
    setChildren: (item, children) => ({ ...item, nodes: [...children] }),
  });
}

function TestTree(props: {
  items: TreeItemInput;
  actionsRef?: React.RefObject<Tree.Root.Actions<Node> | null>;
  onItemsChange?: (items: Node[]) => void;
}) {
  return (
    <Tree.Root
      items={props.items}
      actionsRef={props.actionsRef}
      onItemsChange={props.onItemsChange}
      defaultExpandedValue={['parent']}
    >
      <Tree.List>
        {(item: Node) => (
          <Tree.Item value={item.key} data-testid={item.key}>
            {item.name}
          </Tree.Item>
        )}
      </Tree.List>
    </Tree.Root>
  );
}

type TreeItemInput = ReturnType<typeof createNodeCollection>;

async function expectMissingWriter(run: () => unknown, operation: string) {
  let error: Error | undefined;
  try {
    await run();
  } catch (caught) {
    error = caught as Error;
  }
  expect(error?.message).toContain('Base UI:');
  expect(error?.message).toContain(operation);
  expect(error?.message).toContain('source model cannot be updated safely');
  expect(error?.message).toContain('setChildren');
  expect(error?.message).toContain('https://base-ui.com/react/components/tree#createitems');
}

describe('Tree.createItems', () => {
  it('does not call accessors while creating a collection', () => {
    const getValue = vi.fn((item: Node) => item.key);
    const getLabel = vi.fn((item: Node) => item.name);
    const getChildren = vi.fn((item: Node) => item.nodes);
    const isDisabled = vi.fn((item: Node) => item.locked ?? false);
    const isSelectionDisabled = vi.fn((item: Node) => item.selectionLocked ?? false);
    const setChildren = vi.fn((item: Node, children: readonly Node[]) => ({
      ...item,
      nodes: [...children],
    }));

    Tree.createItems([{ key: 'a', name: 'A' }], {
      getValue,
      getLabel,
      getChildren,
      isDisabled,
      isSelectionDisabled,
      setChildren,
    });

    for (const accessor of [
      getValue,
      getLabel,
      getChildren,
      isDisabled,
      isSelectionDisabled,
      setChildren,
    ]) {
      expect(accessor).not.toHaveBeenCalled();
    }
  });

  it('uses custom values, labels, children, disabled state, and selection state', async () => {
    const items = createNodeCollection([
      {
        key: 'parent',
        name: 'Folder',
        nodes: [
          { key: 'disabled', name: 'Disabled', locked: true },
          { key: 'selection-disabled', name: 'Selection disabled', selectionLocked: true },
        ],
      },
    ]);

    await render(<TestTree items={items} />);

    expect(screen.getByTestId('parent')).toHaveTextContent('Folder');
    expect(screen.getByTestId('disabled')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('parent')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('selection-disabled')).not.toHaveAttribute('aria-selected');
    fireEvent.click(screen.getByTestId('selection-disabled'));
    expect(screen.getByTestId('selection-disabled')).not.toHaveAttribute('data-selected');

    act(() => screen.getByTestId('parent').focus());
    fireEvent.keyDown(screen.getByTestId('parent'), { key: 'ArrowDown' });
    // Disabled items stay focusable by default.
    expect(screen.getByTestId('disabled')).toHaveFocus();
    fireEvent.keyDown(screen.getByTestId('disabled'), { key: 'ArrowDown' });
    expect(screen.getByTestId('selection-disabled')).toHaveFocus();
  });

  it.each([{ name: 'collection' }, { name: 'array' }] as const)(
    'keeps a selected disabled item selected but not selectable by default ($name)',
    async ({ name: kind }) => {
      const data = [
        { key: 'disabled', name: 'Disabled', locked: true },
        { key: 'other', name: 'Other', locked: true },
      ];
      const items =
        kind === 'collection'
          ? Tree.createItems(data, {
              getValue: (item) => item.key,
              getLabel: (item) => item.name,
              isDisabled: (item) => item.locked ?? false,
            })
          : data.map((item) => ({ value: item.key, label: item.name, disabled: item.locked }));
      const onSelectedValueChange = vi.fn();

      await render(
        <Tree.Root
          items={items as TreeItemInput}
          multiple="opt-in"
          selectedValue={['disabled']}
          onSelectedValueChange={onSelectedValueChange}
        >
          <Tree.List>
            {(item: Node) => {
              const id =
                kind === 'collection' ? item.key : (item as unknown as { value: string }).value;
              const label =
                kind === 'collection' ? item.name : (item as unknown as { label: string }).label;
              return (
                <Tree.Item value={id} data-testid={id}>
                  {label}
                </Tree.Item>
              );
            }}
          </Tree.List>
        </Tree.Root>,
      );

      const disabled = screen.getByTestId('disabled');
      expect(disabled).toHaveAttribute('aria-disabled', 'true');
      expect(disabled).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByTestId('other')).toHaveAttribute('aria-selected', 'false');

      fireEvent.click(screen.getByTestId('other'));
      expect(onSelectedValueChange).not.toHaveBeenCalled();
    },
  );

  it('updates data while accessor identity remains stable', async () => {
    const getValue = (item: Node) => item.key;
    const getLabel = (item: Node) => item.name;
    function App(props: { data: readonly Node[] }) {
      const collection = React.useMemo(
        () =>
          Tree.createItems(props.data, {
            getValue,
            getLabel,
          }),
        [props.data],
      );
      return <TestTree items={collection} />;
    }

    const view = await render(<App data={[{ key: 'a', name: 'A' }]} />);
    expect(screen.getByTestId('a')).toHaveTextContent('A');

    await view.rerender(<App data={[{ key: 'a', name: 'Renamed' }]} />);
    expect(screen.getByTestId('a')).toHaveTextContent('Renamed');

    await view.rerender(<App data={[{ key: 'b', name: 'B' }]} />);
    expect(screen.queryByTestId('a')).toBeNull();
    expect(screen.getByTestId('b')).toHaveTextContent('B');
  });

  it('does not warn about collection churn when a memoized collection follows new data', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    function App(props: { version: number }) {
      const data = React.useMemo(
        () => [{ key: `item-${props.version}`, name: `Item ${props.version}` }],
        [props.version],
      );
      const collection = React.useMemo(
        () =>
          Tree.createItems(data, {
            getValue: (item) => item.key,
            getLabel: (item) => item.name,
          }),
        [data],
      );
      return <TestTree items={collection} />;
    }

    const view = await render(<App version={0} />);
    for (let version = 1; version <= 21; version += 1) {
      // eslint-disable-next-line no-await-in-loop
      await view.rerender(<App version={version} />);
    }

    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('item lookups'));
  });

  it.each([
    { name: 'items', grouped: false },
    { name: 'groups', grouped: true },
  ])(
    'warns when an unmemoized collection of $name keeps rebuilding the item lookups',
    async ({ grouped }) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const items = [{ key: 'a', name: 'A' }];
      function App(props: { version: number }) {
        const options = {
          getValue: (item: Node) => item.key,
          getLabel: (item: Node) => `${item.name}${props.version}`,
        };
        const collection = Tree.createItems(items, options);
        return <TestTree items={grouped ? collection.groupBy(() => 'Files') : collection} />;
      }

      const view = await render(<App version={0} />);
      for (let version = 1; version <= 20; version += 1) {
        // eslint-disable-next-line no-await-in-loop
        await view.rerender(<App version={version} />);
      }

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('rebuilt its item lookups'));
    },
  );

  it('rebuilds lookup metadata when accessor identity changes', async () => {
    const data = [{ key: 'a', name: 'A' }];
    function App(props: { prefix: string }) {
      const collection = React.useMemo(
        () =>
          Tree.createItems(data, {
            getValue: (item) => item.key,
            getLabel: (item) => `${props.prefix}${item.name}`,
          }),
        [props.prefix],
      );
      return <TestTree items={collection} />;
    }

    const view = await render(<App prefix="" />);
    expect(screen.getByTestId('a')).toHaveAttribute('aria-label', 'A');

    await view.rerender(<App prefix="Item: " />);
    expect(screen.getByTestId('a')).toHaveAttribute('aria-label', 'Item: A');
  });

  it('treats undefined collection data as controlled loading data', async () => {
    const view = await render(
      <Tree.Root
        items={createNodeCollection(undefined)}
        defaultItems={createNodeCollection([{ key: 'default', name: 'Default' }])}
      >
        <Tree.List>{(item: Node) => <Tree.Item value={item.key}>{item.name}</Tree.Item>}</Tree.List>
      </Tree.Root>,
    );
    expect(screen.queryAllByRole('treeitem')).toHaveLength(0);

    await view.rerender(
      <Tree.Root
        items={createNodeCollection([{ key: 'a', name: 'A' }])}
        defaultItems={createNodeCollection([{ key: 'default', name: 'Default' }])}
      >
        <Tree.List>
          {(item: Node) => (
            <Tree.Item value={item.key} data-testid={item.key}>
              {item.name}
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    expect(screen.queryByText('Default')).toBeNull();
    expect(screen.getByTestId('a')).toHaveTextContent('A');
  });

  it('reports source item models from controlled mutations', async () => {
    const onItemsChange = vi.fn();
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    await render(
      <TestTree
        items={createNodeCollection([{ key: 'a', name: 'A' }])}
        actionsRef={actionsRef}
        onItemsChange={onItemsChange}
      />,
    );

    act(() => {
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.update('a', { name: 'Renamed' }),
      );
    });

    expect(onItemsChange.mock.calls[0][0]).toEqual([{ key: 'a', name: 'Renamed' }]);
    expect(screen.getByTestId('a')).toHaveTextContent('A');
  });

  it.each([{ name: 'items' }, { name: 'defaultItems' }] as const)(
    'rejects non-collection objects passed as $name',
    async ({ name: prop }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(
        render(
          <Tree.Root {...{ [prop]: { data: [] } as never }}>
            <Tree.List>{() => null}</Tree.List>
          </Tree.Root>,
        ),
      ).rejects.toThrow(/not a valid item collection/);
    },
  );

  it.each([
    { name: 'uncontrolled', controlled: false },
    { name: 'controlled', controlled: true },
  ])(
    'derives a parent label from its children after a nested mutation of $name items',
    async ({ controlled }) => {
      const options = {
        getValue: (item: Node) => item.key,
        getLabel: (item: Node) => `${item.name} (${item.nodes?.length ?? 0})`,
        getChildren: (item: Node) => item.nodes,
        setChildren: (item: Node, children: readonly Node[]) => ({ ...item, nodes: [...children] }),
      };
      const data = [{ key: 'parent', name: 'Parent', nodes: [{ key: 'a', name: 'A' }] }];
      const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
      function App() {
        const [items, setItems] = React.useState<Node[]>(data);
        const collection = React.useMemo(() => Tree.createItems(items, options), [items]);
        return (
          <Tree.Root
            items={controlled ? collection : undefined}
            defaultItems={controlled ? undefined : collection}
            onItemsChange={setItems}
            actionsRef={actionsRef}
          >
            <Tree.List>
              {(item: Node) => (
                <Tree.Item value={item.key} data-testid={item.key}>
                  {item.name}
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        );
      }

      await render(<App />);
      await act(async () => {
        await actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ key: 'b', name: 'B' }, { parentValue: 'parent', index: 1 }),
        );
      });
      expect(screen.getByTestId('parent')).toHaveAttribute('aria-label', 'Parent (2)');

      act(() => {
        actionsRef.current!.applyTransaction((transaction) => {
          transaction.remove('a');
          transaction.remove('b');
        });
      });
      expect(screen.getByTestId('parent')).toHaveAttribute('aria-label', 'Parent (0)');
    },
  );

  describe('collection', () => {
    const folder = { key: 'parent', name: 'Folder', nodes: [{ key: 'child', name: 'Child' }] };
    const notes = { key: 'notes', name: 'Notes' };
    const todo = { key: 'todo', name: 'Todo' };
    const data = [notes, folder, todo];

    it('looks up items by value and keeps numeric and string values distinct', () => {
      const values = [1, '1'];
      const getValue = vi.fn((value: number | string) => value);
      const items = Tree.createItems(values, { getValue, getLabel: String });
      expect(getValue).not.toHaveBeenCalled();

      expect(items.get('1')).toBe('1');
      expect(items.indexOf(1)).toBe(0);
      expect(items.get('missing')).toBeUndefined();
      expect(items.indexOf('missing')).toBe(-1);
      expect(getValue).toHaveBeenCalledTimes(values.length);
    });

    it('keeps disabled descendants when grouping standard items', async () => {
      const items = Tree.createItems([
        {
          value: 'parent',
          label: 'Folder',
          children: [{ value: 'child', label: 'Child', disabled: true }],
        },
      ]).groupBy(() => 'Files');

      await render(
        <Tree.Root items={items} defaultExpandedValue={['parent']}>
          <Tree.List>
            {(item: Tree.DefaultItem) => <Tree.Item value={item.value}>{item.label}</Tree.Item>}
          </Tree.List>
        </Tree.Root>,
      );

      expect(screen.getByRole('treeitem', { name: 'Child' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('exposes the configured readers after grouping', () => {
      const items = createNodeCollection(data).groupBy((item) => Boolean(item.nodes));
      const child = items.getChildren(folder)![0];
      expect(items.getValue(child)).toBe('child');
      expect(items.getLabel(child)).toBe('Child');
    });

    it('is empty while the data is loading', () => {
      const items = createNodeCollection(undefined);
      expect(items.length).toBe(0);
      expect(Array.from(items)).toEqual([]);
      expect(items.get('parent')).toBeUndefined();
      expect(items.groupBy((item) => item.key).groups).toEqual([]);
    });

    it.each([
      { name: 'negative', index: -1 },
      { name: 'past the end', index: data.length + 1 },
      { name: 'fractional', index: 0.5 },
      { name: 'NaN', index: NaN },
    ])('throws for an index that is $name', ({ index }) => {
      expect(() => createNodeCollection(data).at(index)).toThrow(RangeError);
    });

    it('collects nonadjacent items in first-seen group order and leaves the source intact', () => {
      const items = createNodeCollection(data);
      const grouped = items.groupBy((item) => (item.nodes ? 'Folders' : 'Files'));

      expect(grouped.groups.map(({ key, items: roots }) => [key, roots])).toEqual([
        ['Files', [notes, todo]],
        ['Folders', [folder]],
      ]);
      const child = folder.nodes[0];
      expect(grouped.length).toBe(4);
      expect(Array.from(grouped)).toEqual([notes, todo, folder, child]);
      expect(grouped.at(1)).toBe(todo);
      expect(grouped.indexOf('parent')).toBe(2);
      expect(grouped.get('parent')).toBe(folder);
      expect(grouped.get('child')).toBe(child);
      expect(grouped.indexOf('child')).toBe(3);
      expect('groups' in items).toBe(false);
      expect(Array.from(items)).toEqual([notes, folder, child, todo]);
      expect(items.at(2)).toBe(child);
      expect(items.indexOf('todo')).toBe(3);
      expect(items.indexOf('parent')).toBe(1);
    });

    it('regroups in the current order, keeping different key types separate', () => {
      const grouped = createNodeCollection(data)
        .groupBy((item) => Boolean(item.nodes))
        .groupBy((item) => (item === notes ? 1 : '1'));
      expect(grouped.groups.map(({ key, items }) => [key, items])).toEqual([
        [1, [notes]],
        ['1', [todo, folder]],
      ]);
    });

    it('gives groups distinct React keys that survive reordering', () => {
      const values = [1, '1', true, 'true', BigInt(1)];
      function keys(dataToGroup: typeof values) {
        return Tree.createItems(dataToGroup, {
          getValue: (value) => values.indexOf(value),
          getLabel: String,
        })
          .groupBy((value) => value)
          .groups.map((group) => (<div key={group.reactKey} />).key);
      }

      const original = keys(values);
      expect(new Set(original).size).toBe(values.length);
      expect(keys(values.slice().reverse())).toEqual(original.reverse());
    });

    it('reports an invalid group key in development', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      // @ts-expect-error JavaScript callers can return an object.
      createNodeCollection(data).groupBy((item) => ({ name: item.name }));
      expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('groupBy()'));
    });

    it('renders branches in group order and counts only siblings in each group', async () => {
      const items = createNodeCollection(data).groupBy((item) => Boolean(item.nodes));
      await render(<TestTree items={items} />);

      expect(screen.getAllByRole('treeitem').map((item) => item.dataset.testid)).toEqual([
        'notes',
        'todo',
        'parent',
        'child',
      ]);
      expect(screen.getByTestId('child')).toHaveAttribute('aria-level', '2');
      expect(screen.getByTestId('todo')).toHaveAttribute('aria-posinset', '2');
      expect(screen.getByTestId('todo')).toHaveAttribute('aria-setsize', '2');
    });

    it('treats a model with its own items array as an item', async () => {
      const items = Tree.createItems([{ key: 'a', name: 'A', items: ['tag'] }], {
        getValue: (item) => item.key,
        getLabel: (item) => item.name,
      });
      await render(
        <Tree.Root items={items}>
          <Tree.List>
            {(item: Node) => <Tree.Item value={item.key}>{item.name}</Tree.Item>}
          </Tree.List>
        </Tree.Root>,
      );

      expect(screen.getByRole('treeitem', { name: 'A' })).toBeVisible();
    });
  });

  it('keeps the first item when custom items derive duplicate values', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const items = createNodeCollection([
      { key: 'duplicate', name: 'First' },
      { key: 'duplicate', name: 'Second' },
    ]);
    expect(items.get('duplicate')?.name).toBe('First');
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('have the same value'));

    await render(<TestTree items={items} />);

    expect(screen.getByText('First')).toBeVisible();
    expect(screen.queryByText('Second')).toBeNull();
  });
});

describe('Tree.createItems writers', () => {
  const readonlyItems = Tree.createItems<Node, string>(
    [{ key: 'parent', name: 'Parent', nodes: [{ key: 'child', name: 'Child' }] }],
    {
      getValue: (item: Node) => item.key,
      getLabel: (item) => item.name,
      getChildren: (item) => item.nodes,
    },
  );

  it('rejects a nested mutation without setChildren', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    await render(<TestTree items={readonlyItems} actionsRef={actionsRef} />);

    await expectMissingWriter(
      () =>
        act(() =>
          actionsRef.current!.applyTransaction((transaction) => transaction.remove('child')),
        ),
      'Tree structural mutation',
    );
    expect(screen.getByTestId('child')).toBeVisible();
  });

  it('rejects a nested insertion without setChildren', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    await render(<TestTree items={readonlyItems} actionsRef={actionsRef} />);

    await expect(
      act(() =>
        actionsRef.current!.applyTransaction((transaction) =>
          transaction.add({ key: 'added', name: 'Added' }, { parentValue: 'parent', index: 1 }),
        ),
      ),
    ).rejects.toThrow(/setChildren/);
    expect(screen.queryByText('Added')).toBeNull();
  });

  it('rejects moving an item out of a nested parent without setChildren', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    const onItemsChange = vi.fn();
    await render(
      <TestTree items={readonlyItems} actionsRef={actionsRef} onItemsChange={onItemsChange} />,
    );

    await expect(
      act(() =>
        actionsRef.current!.applyTransaction((transaction) =>
          transaction.move('child', { parentValue: null, index: 1 }),
        ),
      ),
    ).rejects.toThrow(/setChildren/);
    expect(actionsRef.current!.getParentValue('child')).toBe('parent');
    expect(actionsRef.current!.getChildValues(null)).toEqual(['parent']);
    expect(actionsRef.current!.getChildValues('parent')).toEqual(['child']);
    expect(onItemsChange).not.toHaveBeenCalled();
  });

  it('allows root-level structural mutations without setChildren', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    const rootItems = Tree.createItems<Node>(
      [
        { key: 'first', name: 'First' },
        { key: 'second', name: 'Second' },
      ],
      {
        getValue: (item) => item.key,
        getLabel: (item) => item.name,
      },
    );
    await render(
      <Tree.Root defaultItems={rootItems} actionsRef={actionsRef}>
        <Tree.List>{(item: Node) => <Tree.Item value={item.key}>{item.name}</Tree.Item>}</Tree.List>
      </Tree.Root>,
    );

    await act(() =>
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.add({ key: 'sibling', name: 'Sibling' }, { parentValue: null, index: 2 }),
      ),
    );
    expect(screen.getByText('Sibling')).toBeVisible();

    await act(() =>
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.move('sibling', { parentValue: null, index: 0 }),
      ),
    );
    expect(actionsRef.current!.getChildValues(null)).toEqual(['sibling', 'first', 'second']);

    act(() => {
      actionsRef.current!.applyTransaction((transaction) => transaction.remove('first'));
    });
    expect(actionsRef.current!.getChildValues(null)).toEqual(['sibling', 'second']);
  });

  it('updates selection support when an update changes a custom item', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    const items = Tree.createItems<Node>([{ key: 'item', name: 'Item', locked: true }], {
      getValue: (item) => item.key,
      getLabel: (item) => item.name,
      isDisabled: (item) => item.locked ?? false,
      isSelectionDisabled: (item) => item.locked ?? false,
    });
    await render(
      <Tree.Root defaultItems={items} actionsRef={actionsRef} multiple="opt-in">
        <Tree.List>{(item: Node) => <Tree.Item value={item.key}>{item.name}</Tree.Item>}</Tree.List>
      </Tree.Root>,
    );

    const item = screen.getByRole('treeitem');
    expect(item).not.toHaveAttribute('aria-selected');
    act(() => {
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.update('item', { locked: false }),
      );
    });
    expect(item).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(item);
    expect(item).toHaveAttribute('aria-selected', 'true');

    act(() => {
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.update('item', { locked: true }),
      );
    });
    expect(item).not.toHaveAttribute('aria-selected');
  });

  it('updates the state a custom item derives from its label when an update renames it', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions<Node> | null>();
    const items = Tree.createItems<Node>([{ key: 'item', name: 'Item' }], {
      getValue: (item) => item.key,
      getLabel: (item) => item.name,
      isDisabled: (item) => item.name.startsWith('_'),
    });
    await render(
      <Tree.Root defaultItems={items} actionsRef={actionsRef} multiple="opt-in">
        <Tree.List>{(item: Node) => <Tree.Item value={item.key}>{item.name}</Tree.Item>}</Tree.List>
      </Tree.Root>,
    );

    act(() => {
      actionsRef.current!.applyTransaction((transaction) =>
        transaction.update('item', { name: '_Item' }),
      );
    });

    expect(screen.getByRole('treeitem')).toHaveAttribute('aria-disabled', 'true');
    expect(actionsRef.current!.isItemDisabled('item')).toBe(true);
  });
});
