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
      const groups = [{ items }];
      function App(props: { version: number }) {
        const options = {
          getValue: (item: Node) => item.key,
          getLabel: (item: Node) => `${item.name}${props.version}`,
        };
        const collection = grouped
          ? Tree.createItems(groups, options)
          : Tree.createItems(items, options);
        return <TestTree items={collection} />;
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

  describe('with groups', () => {
    const GROUPS: { title: string; items: Node[] }[] = [
      {
        title: 'Folders',
        items: [{ key: 'parent', name: 'Folder', nodes: [{ key: 'child', name: 'Child' }] }],
      },
      {
        title: 'Files',
        items: [
          { key: 'notes', name: 'Notes' },
          { key: 'todo', name: 'Todo' },
        ],
      },
    ];

    it('does not call accessors while creating a collection', () => {
      const getValue = vi.fn((item: Node) => item.key);
      const getLabel = vi.fn((item: Node) => item.name);

      Tree.createItems(GROUPS, { getValue, getLabel });

      expect(getValue).not.toHaveBeenCalled();
      expect(getLabel).not.toHaveBeenCalled();
    });

    it('renders the items of every group as the top-level items, in order', async () => {
      const getValue = vi.fn((item: Node) => item.key);
      await render(
        <TestTree
          items={Tree.createItems(GROUPS, {
            getValue,
            getLabel: (item) => item.name,
            getChildren: (item) => item.nodes,
          })}
        />,
      );

      expect(screen.getAllByRole('treeitem').map((item) => item.dataset.testid)).toEqual([
        'parent',
        'child',
        'notes',
        'todo',
      ]);
      expect(screen.getByTestId('child')).toHaveAttribute('aria-level', '2');
      expect(screen.getByTestId('todo')).toHaveAttribute('aria-posinset', '2');
      expect(screen.getByTestId('todo')).toHaveAttribute('aria-setsize', '2');
      // `getValue` receives items, not groups.
      expect(getValue.mock.calls.map(([item]) => item.key)).not.toContain(undefined);
    });

    it('reads groups with a `getChildren` that only works on items', async () => {
      interface Entry {
        key: string;
        name: string;
        payload: { children?: Entry[] };
      }
      const groups: { title: string; items: Entry[] }[] = [
        {
          title: 'Folders',
          items: [
            {
              key: 'parent',
              name: 'Folder',
              payload: { children: [{ key: 'child', name: 'Child', payload: {} }] },
            },
          ],
        },
        { title: 'Files', items: [{ key: 'notes', name: 'Notes', payload: {} }] },
      ];

      await render(
        <Tree.Root
          items={Tree.createItems(groups, {
            getValue: (item) => item.key,
            getLabel: (item) => item.name,
            getChildren: (item) => item.payload.children,
          })}
          defaultExpandedValue={['parent']}
        >
          <Tree.List>
            {(item: Entry) => (
              <Tree.Item value={item.key} data-testid={item.key}>
                {item.name}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );

      expect(screen.getAllByRole('treeitem').map((item) => item.dataset.testid)).toEqual([
        'parent',
        'child',
        'notes',
      ]);
    });

    it('does not read items whose children are in an `items` array as groups', async () => {
      interface Menu {
        key: string;
        name: string;
        items?: Menu[];
      }
      const menus: Menu[] = [
        { key: 'file', name: 'File', items: [{ key: 'open', name: 'Open' }] },
        { key: 'edit', name: 'Edit', items: [] },
      ];
      const getChildren = vi.fn((item: Menu) => item.items);

      const collection = Tree.createItems(menus, {
        getValue: (item) => item.key,
        getLabel: (item) => item.name,
        getChildren,
      });
      expect(getChildren).not.toHaveBeenCalled();
      await render(
        <Tree.Root items={collection} defaultExpandedValue={['file']}>
          <Tree.List>
            {(item: Menu) => (
              <Tree.Item value={item.key} data-testid={item.key}>
                {item.name}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );

      expect(screen.getAllByRole('treeitem').map((item) => item.dataset.testid)).toEqual([
        'file',
        'open',
        'edit',
      ]);
      expect(screen.getByTestId('open')).toHaveAttribute('aria-level', '2');
    });
  });

  it('keeps the first item when custom items derive duplicate values', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    await render(
      <TestTree
        items={createNodeCollection([
          { key: 'duplicate', name: 'First' },
          { key: 'duplicate', name: 'Second' },
        ])}
      />,
    );

    expect(screen.getByText('First')).toBeVisible();
    expect(screen.queryByText('Second')).toBeNull();
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('have the same value'));
  });
});

describe('Tree.createItems writers', () => {
  const readonlyItems = Tree.createItems<Node>(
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
