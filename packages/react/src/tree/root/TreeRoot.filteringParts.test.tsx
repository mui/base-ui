import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { activeElement } from '@base-ui/utils/shadowDom';
import { ownerDocument } from '@base-ui/utils/owner';
import { createRenderer, isJSDOM } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';

const items: Tree.DefaultItem[] = [
  {
    value: 'documents',
    label: 'Documents',
    children: [
      { value: 'resume', label: 'Resume.pdf' },
      {
        value: 'invoices',
        label: 'Invoices',
        children: [{ value: 'q1', label: 'Invoice Q1.pdf' }],
      },
    ],
  },
  { value: 'notes', label: 'Notes.txt' },
];

const getInput = () => screen.getByRole('searchbox', { name: 'Filter files' });

describeTree('Tree filtering parts', ({ renderElement, parts }) => {
  function renderItem(item: Tree.DefaultItem) {
    return (
      <parts.Item value={item.value}>
        <Tree.ItemExpansionTrigger />
        {item.label}
      </parts.Item>
    );
  }

  function FilterableTree(
    props: Tree.FilterProvider.Props & {
      root?: Partial<Tree.Root.Props<Tree.DefaultItem, undefined>>;
      items?: Tree.DefaultItem[];
      input?: Tree.Input.Props;
    },
  ) {
    const { root, items: treeItems = items, input, ...providerProps } = props;
    return (
      <Tree.FilterProvider {...providerProps}>
        <parts.Root items={treeItems} {...root}>
          <Tree.Input aria-label="Filter files" {...input} />
          <Tree.Clear>Clear</Tree.Clear>
          <parts.List aria-label="Files">{renderItem}</parts.List>
          <Tree.Empty data-testid="empty">No results</Tree.Empty>
        </parts.Root>
      </Tree.FilterProvider>
    );
  }

  it('shows Tree.Empty when nothing matches, in every mode', async () => {
    const view = await renderElement(<FilterableTree value="missing" />);
    expect(screen.getByTestId('empty')).toHaveTextContent('No results');
    expect(view.getAllTreeItemIds()).toEqual([]);

    await view.setProps({ mode: 'collapse-non-matches' });
    expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
    expect(screen.getByTestId('empty')).toHaveTextContent('No results');

    await view.setProps({ mode: 'expand-matches' });
    expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
    expect(screen.getByTestId('empty')).toHaveTextContent('No results');

    await view.setProps({ value: 'notes' });
    expect(screen.getByTestId('empty')).toBeEmptyDOMElement();
  });

  it('matches a filename across punctuation by default', async () => {
    const view = await renderElement(<FilterableTree value="resumepdf" />);
    expect(view.getAllTreeItemIds()).toEqual(['documents', 'resume']);
  });

  it('matches composed and decomposed accents in filenames and queries', async () => {
    const files = [
      { value: 'composed', label: 'Résumé.pdf' },
      { value: 'decomposed', label: 'Résumé.pdf'.normalize('NFD') },
    ];
    const view = await renderElement(<FilterableTree items={files} value="resume" />);
    expect(view.getAllTreeItemIds()).toEqual(['composed', 'decomposed']);

    await view.setProps({ value: 'Résumé'.normalize('NFD') });
    expect(view.getAllTreeItemIds()).toEqual(['composed', 'decomposed']);
  });

  it('accepts a Tree.useFilter matcher as the filter of custom items', async () => {
    interface Item {
      key: string;
      name: string;
      nodes?: Item[];
    }
    const customItems: Item[] = [
      {
        key: 'parent',
        name: 'Folder',
        nodes: [{ key: 'child', name: 'Résumé' }],
      },
      { key: 'other', name: 'Result' },
    ];
    const collection = Tree.createItems(customItems, {
      getValue: (item) => item.key,
      getLabel: (item) => item.name,
      getChildren: (item) => item.nodes,
    });

    function CustomTree() {
      const { startsWith } = Tree.useFilter({ sensitivity: 'base' });
      return (
        <Tree.FilterProvider defaultValue="res" filter={startsWith}>
          <parts.Root items={collection}>
            <parts.List>
              {(item: Item) => <parts.Item value={item.key}>{item.name}</parts.Item>}
            </parts.List>
          </parts.Root>
        </Tree.FilterProvider>
      );
    }

    const view = await renderElement(<CustomTree />);
    expect(view.getAllTreeItemIds()).toEqual(['parent', 'child', 'other']);
  });

  it('matches on item fields other than the label', async () => {
    interface Item extends Tree.DefaultItem {
      tags?: string[];
    }
    const taggedItems: Item[] = [
      { value: 'report', label: 'Report.pdf', tags: ['finance'] },
      { value: 'photo', label: 'Photo.jpg' },
    ];

    const view = await renderElement(
      <Tree.FilterProvider
        defaultValue="finance"
        filter={(text, query, item: Item) => text.includes(query) || !!item.tags?.includes(query)}
      >
        <parts.Root items={taggedItems}>
          <parts.List>{renderItem}</parts.List>
        </parts.Root>
      </Tree.FilterProvider>,
    );

    expect(view.getAllTreeItemIds()).toEqual(['report']);
  });

  it('projects external source items through custom collection values', async () => {
    interface Item {
      key: number;
      name: string;
      nodes?: Item[];
    }
    const sourceItems: Item[] = [
      {
        key: 1,
        name: 'Parent',
        nodes: [
          { key: 2, name: 'First match' },
          { key: 3, name: 'Second match' },
        ],
      },
    ];
    const collection = Tree.createItems(sourceItems, {
      getValue: (item) => item.key,
      getLabel: (item) => item.name,
      getChildren: (item) => item.nodes,
    });
    const filter = vi.fn(() => false);

    const view = await renderElement(
      <Tree.FilterProvider
        filteredItems={[sourceItems[0].nodes![1]]}
        defaultValue="ignored"
        filter={filter}
      >
        <parts.Root items={collection}>
          <parts.List>
            {(item: Item) => <parts.Item value={item.key}>{item.name}</parts.Item>}
          </parts.List>
        </parts.Root>
      </Tree.FilterProvider>,
    );

    expect(view.getAllTreeItemIds()).toEqual(['1', '3']);
    expect(
      view
        .getAllTreeItemIds()
        .filter((id) => view.getItemRoot(id).hasAttribute('data-filter-match')),
    ).toEqual(['3']);
    expect(filter).not.toHaveBeenCalled();
  });

  it('applies new items and their external matches in one update', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      function App(props: { step: number }) {
        const treeItems = [{ value: `item-${props.step}`, label: `Item ${props.step}` }];
        return (
          <Tree.FilterProvider filteredItems={treeItems}>
            <parts.Root items={treeItems}>
              <parts.List>{renderItem}</parts.List>
            </parts.Root>
          </Tree.FilterProvider>
        );
      }

      const view = await renderElement(<App step={0} />);
      await view.setProps({ step: 1 });

      expect(view.getAllTreeItemIds()).toEqual(['item-1']);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('preserves focus on an external filter input', async () => {
    function App(props: { value: string }) {
      return (
        <React.Fragment>
          <input aria-label="Filter" />
          <Tree.FilterProvider value={props.value}>
            <parts.Root
              items={[
                { value: 'one', label: 'One' },
                { value: 'two', label: 'Two' },
              ]}
            >
              <parts.List>{renderItem}</parts.List>
            </parts.Root>
          </Tree.FilterProvider>
        </React.Fragment>
      );
    }

    const view = await renderElement(<App value="" />);
    const input = screen.getByRole('textbox', { name: 'Filter' });
    // Leave the tree from a row that the query below hides.
    act(() => view.getItemRoot('one').focus());
    act(() => input.focus());
    await view.setProps({ value: 'two' });
    await act(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });
    });

    expect(activeElement(ownerDocument(input))).toBe(input);
  });

  it('keeps a nested tree out of the filter of the tree it renders in', async () => {
    const view = await renderElement(
      <Tree.FilterProvider defaultValue="outer">
        <parts.Root items={[{ value: 'outer', label: 'Outer' }]}>
          <parts.List>
            {() => (
              <parts.Item value="outer">
                Outer
                <parts.Root items={[{ value: 'inner', label: 'Inner' }]}>
                  <parts.List aria-label="Nested">{renderItem}</parts.List>
                </parts.Root>
              </parts.Item>
            )}
          </parts.List>
        </parts.Root>
      </Tree.FilterProvider>,
    );

    expect(view.getItemRoot('inner')).not.toHaveAttribute('data-filter-match');
    expect(view.getItemRoot('outer')).toHaveAttribute('data-filter-match');
  });

  describe('Tree.Input', () => {
    it('renders a searchbox that controls the tree', async () => {
      const view = await renderElement(<FilterableTree />);
      const input = getInput();
      expect(input).toHaveAttribute('type', 'text');
      expect(input).toHaveAttribute('autocomplete', 'off');
      const list = view.getRoot();
      expect(list.id).not.toBe('');
      expect(input).toHaveAttribute('aria-controls', list.id);
    });

    it('controls the id that the render element gives Tree.List', async () => {
      const view = await renderElement(
        <Tree.FilterProvider>
          <parts.Root items={items}>
            <Tree.Input aria-label="Filter files" />
            <parts.List render={<div id="file-list" />}>{renderItem}</parts.List>
          </parts.Root>
        </Tree.FilterProvider>,
      );
      expect(view.getRoot()).toHaveAttribute('id', 'file-list');
      expect(getInput()).toHaveAttribute('aria-controls', 'file-list');
    });

    it('filters the tree as the user types and reports the reason', async () => {
      const onValueChange = vi.fn();
      const view = await renderElement(<FilterableTree onValueChange={onValueChange} />);

      fireEvent.change(getInput(), { target: { value: 'q1' } });
      expect(getInput()).toHaveValue('q1');
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'invoices', 'q1']);
      expect(onValueChange.mock.calls.at(-1)![0]).toBe('q1');
      expect(onValueChange.mock.calls.at(-1)![1].reason).toBe('input-change');

      fireEvent.change(getInput(), { target: { value: '' } });
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
      expect(onValueChange.mock.calls.at(-1)![1].reason).toBe('input-clear');
    });

    it('keeps a controlled query until the consumer updates it', async () => {
      const onValueChange = vi.fn();
      const view = await renderElement(<FilterableTree value="" onValueChange={onValueChange} />);

      fireEvent.change(getInput(), { target: { value: 'notes' } });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(getInput()).toHaveValue('');
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
    });

    it('keeps the query when the change is canceled', async () => {
      const view = await renderElement(
        <FilterableTree
          defaultValue="notes"
          onValueChange={(_, eventDetails) => eventDetails.cancel()}
        />,
      );

      fireEvent.change(getInput(), { target: { value: 'resume' } });
      expect(getInput()).toHaveValue('notes');
      expect(view.getAllTreeItemIds()).toEqual(['notes']);
    });

    it('clears the query on Escape and lets an empty query pass Escape through', async () => {
      const onValueChange = vi.fn();
      const onParentKeyDown = vi.fn();
      await renderElement(
        <div onKeyDown={onParentKeyDown}>
          <FilterableTree defaultValue="notes" onValueChange={onValueChange} />
        </div>,
      );

      act(() => getInput().focus());
      fireEvent.keyDown(getInput(), { key: 'Escape' });
      expect(getInput()).toHaveValue('');
      expect(onValueChange.mock.calls.at(-1)![1].reason).toBe('escape-key');
      expect(onParentKeyDown).not.toHaveBeenCalled();

      fireEvent.keyDown(getInput(), { key: 'Escape' });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onParentKeyDown).toHaveBeenCalledTimes(1);
    });

    it('preserves a read-only query on Escape', async () => {
      const onValueChange = vi.fn();
      const view = await renderElement(
        <Tree.FilterProvider defaultValue="notes" onValueChange={onValueChange}>
          <parts.Root items={items}>
            <Tree.Input aria-label="Filter files" readOnly />
            <parts.List>{renderItem}</parts.List>
          </parts.Root>
        </Tree.FilterProvider>,
      );

      act(() => getInput().focus());
      fireEvent.keyDown(getInput(), { key: 'Escape' });
      expect(getInput()).toHaveValue('notes');
      expect(view.getAllTreeItemIds()).toEqual(['notes']);
      expect(onValueChange).not.toHaveBeenCalled();
    });

    it('selects the first or last match when navigating from the input with activateOnFocus', async () => {
      const view = await renderElement(
        <FilterableTree
          defaultValue="pdf"
          mode="expand-matches"
          root={{ activateOnFocus: true }}
        />,
      );
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'resume', 'invoices', 'q1', 'notes']);
      act(() => getInput().focus());

      fireEvent.keyDown(getInput(), { key: 'ArrowDown' });
      expect(view.getItemRoot('resume')).toHaveFocus();
      expect(view.getSelectedTreeItems()).toEqual(['resume']);

      act(() => getInput().focus());
      fireEvent.keyDown(getInput(), { key: 'ArrowUp' });
      expect(view.getItemRoot('q1')).toHaveFocus();
      expect(view.getSelectedTreeItems()).toEqual(['q1']);

      act(() => getInput().focus());
      fireEvent.keyDown(getInput(), { key: 'Enter' });
      expect(view.getItemRoot('resume')).toHaveFocus();
      expect(view.getSelectedTreeItems()).toEqual(['resume']);
    });

    it('skips disabled matches when moving focus from the input', async () => {
      const view = await renderElement(
        <FilterableTree
          defaultValue="match"
          items={[
            { value: 'first', label: 'Match first', disabled: true },
            { value: 'middle', label: 'Match middle' },
            { value: 'last', label: 'Match last', disabled: true },
          ]}
          root={{ itemFocusableWhenDisabled: false }}
        />,
      );
      act(() => getInput().focus());

      fireEvent.keyDown(getInput(), { key: 'ArrowDown' });
      expect(view.getItemRoot('middle')).toHaveFocus();

      act(() => getInput().focus());
      fireEvent.keyDown(getInput(), { key: 'ArrowUp' });
      expect(view.getItemRoot('middle')).toHaveFocus();
    });

    it('moves focus to the tab stop when nothing matches but rows are shown', async () => {
      const view = await renderElement(
        <FilterableTree defaultValue="missing" mode="collapse-non-matches" />,
      );
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
      act(() => getInput().focus());

      fireEvent.keyDown(getInput(), { key: 'ArrowDown' });
      expect(view.getItemRoot('documents')).toHaveFocus();
    });

    it('moves focus to the tab stop without a query and leaves Enter to the input', async () => {
      const view = await renderElement(<FilterableTree root={{ defaultSelectedValue: 'notes' }} />);
      act(() => getInput().focus());

      const enter = fireEvent.keyDown(getInput(), { key: 'Enter' });
      expect(enter).toBe(true);
      expect(getInput()).toHaveFocus();

      fireEvent.keyDown(getInput(), { key: 'ArrowDown' });
      expect(view.getItemRoot('notes')).toHaveFocus();
    });

    it('does not submit an enclosing form on Enter', async () => {
      const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
      const { user } = await renderElement(
        <form onSubmit={onSubmit}>
          <FilterableTree />
          <button type="submit">Submit</button>
        </form>,
      );
      await user.click(getInput());
      expect(getInput()).toHaveFocus();

      // Without a query, the tree leaves Enter to the input.
      await user.keyboard('{Enter}');

      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('leaves modified arrows to the input', async () => {
      await renderElement(<FilterableTree defaultValue="notes" />);
      act(() => getInput().focus());

      fireEvent.keyDown(getInput(), { key: 'ArrowDown', shiftKey: true });
      expect(getInput()).toHaveFocus();
    });

    it('leaves the Enter that confirms an IME candidate to the input', async () => {
      await renderElement(<FilterableTree defaultValue="notes" />);
      act(() => getInput().focus());

      fireEvent.keyDown(getInput(), { key: 'Enter', keyCode: 229, which: 229 });
      expect(getInput()).toHaveFocus();
    });

    it('filters once the IME composition ends', async () => {
      const onValueChange = vi.fn();
      const view = await renderElement(<FilterableTree onValueChange={onValueChange} />);
      const input = getInput();

      fireEvent.compositionStart(input);
      fireEvent.change(input, { target: { value: 'no' } });
      expect(input).toHaveValue('no');
      expect(onValueChange).not.toHaveBeenCalled();
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);

      fireEvent.change(input, { target: { value: 'notes' } });
      fireEvent.compositionEnd(input);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0][0]).toBe('notes');
      expect(view.getAllTreeItemIds()).toEqual(['notes']);
    });

    it.each([
      { name: 'editable', input: {}, focused: 'input' },
      { name: 'read-only', input: { readOnly: true }, focused: 'notes' },
      { name: 'disabled', input: { disabled: true }, focused: 'notes' },
    ])(
      'leaves a key typed on a row to typeahead only when the input is not editable: $name',
      async ({ input, focused }) => {
        const view = await renderElement(<FilterableTree input={input} />);
        const row = view.getItemRoot('documents');
        act(() => row.focus());

        fireEvent.keyDown(row, { key: 'n' });

        expect(focused === 'input' ? getInput() : view.getItemRoot(focused)).toHaveFocus();
      },
    );

    // jsdom has no default action that types the key into the newly focused input.
    it.skipIf(isJSDOM)('types a key pressed on a row into the input', async () => {
      const { userEvent: browserUser } = await import('vitest/browser');
      const view = await renderElement(<FilterableTree defaultValue="no" />);
      const row = view.getItemRoot('notes');
      act(() => row.focus());

      await act(async () => {
        await browserUser.keyboard('t');
      });
      expect(getInput()).toHaveFocus();
      expect(getInput()).toHaveValue('not');
      expect(view.getAllTreeItemIds()).toEqual(['notes']);
    });

    it('is disabled with the tree', async () => {
      await renderElement(<FilterableTree defaultValue="notes" root={{ disabled: true }} />);
      expect(getInput()).toBeDisabled();
      expect(getInput()).toHaveAttribute('data-disabled');
    });
  });

  describe('Tree.Clear', () => {
    it('renders only while the query is not empty', async () => {
      const view = await renderElement(<FilterableTree value="" />);
      expect(screen.queryByText('Clear')).toBeNull();

      await view.setProps({ value: 'notes' });
      const clear = screen.getByRole('button', { name: 'Clear' });
      expect(clear.tagName).toBe('BUTTON');
      expect(clear).toHaveAttribute('tabindex', '-1');
      expect(clear).not.toHaveAttribute('aria-hidden');
    });

    it('clears the query and returns focus to the input', async () => {
      const onValueChange = vi.fn();
      const view = await renderElement(
        <FilterableTree defaultValue="notes" onValueChange={onValueChange} />,
      );

      const mouseDown = fireEvent.mouseDown(screen.getByText('Clear'));
      expect(mouseDown).toBe(false);
      fireEvent.click(screen.getByText('Clear'));

      expect(onValueChange.mock.calls.at(-1)![0]).toBe('');
      expect(onValueChange.mock.calls.at(-1)![1].reason).toBe('clear-press');
      expect(getInput()).toHaveValue('');
      expect(getInput()).toHaveFocus();
      expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
      expect(screen.queryByText('Clear')).toBeNull();
    });

    it('takes its accessible name from its text', async () => {
      await renderElement(<FilterableTree defaultValue="notes" />);

      const clear = screen.getByRole('button', { name: 'Clear' });
      expect(clear).not.toHaveAttribute('aria-label');
    });

    it('has a default accessible name without text', async () => {
      await renderElement(
        <Tree.FilterProvider defaultValue="notes">
          <parts.Root items={items}>
            <Tree.Clear>
              <svg aria-hidden />
            </Tree.Clear>
          </parts.Root>
        </Tree.FilterProvider>,
      );

      expect(screen.getByRole('button')).toHaveAccessibleName('Clear filter');
    });

    it('lets an aria-label override its default accessible name', async () => {
      await renderElement(
        <Tree.FilterProvider defaultValue="notes">
          <parts.Root items={items}>
            <Tree.Clear aria-label="Reset search" />
          </parts.Root>
        </Tree.FilterProvider>,
      );

      expect(screen.getByRole('button')).toHaveAccessibleName('Reset search');
    });
  });
});

// Tree's own item parts, `useFilter` without a tree, and the errors that name Tree's parts.
describe('Tree filtering parts (Tree only)', () => {
  const { render } = createRenderer();

  it('exposes filterMatch state and data-filter-match on an item', async () => {
    await render(
      <Tree.FilterProvider defaultValue="match">
        <Tree.Root
          items={[
            { value: 'item', label: 'Match item' },
            { value: 'other', label: 'Other' },
          ]}
        >
          <Tree.List>
            {(item) => (
              <Tree.Item
                value={item.value}
                className={(state) => (state.filterMatch ? 'exact-match' : undefined)}
              >
                {item.label}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.FilterProvider>,
    );

    const row = screen.getByRole('treeitem', { name: 'Match item' });
    expect(row).toHaveAttribute('data-filter-match');
    expect(row).toHaveClass('exact-match');
  });

  it('returns the same matchers for the same options', async () => {
    const matchers: Tree.Filter[] = [];
    function Probe() {
      matchers.push(Tree.useFilter({ locale: 'fr' }));
      return null;
    }
    await render(
      <React.Fragment>
        <Probe />
        <Probe />
      </React.Fragment>,
    );
    expect(matchers[1]).toBe(matchers[0]);
  });

  describe('Tree.Input', () => {
    it('throws outside a Tree.FilterProvider', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await expect(
          render(
            <Tree.Root items={items}>
              <Tree.Input />
            </Tree.Root>,
          ),
        ).rejects.toThrow(
          /<Tree\.Input> must be placed in a tree wrapped in <Tree\.FilterProvider>/,
        );
      } finally {
        consoleError.mockRestore();
      }
    });
  });

  describe('Tree.Clear', () => {
    it('throws outside a Tree.FilterProvider', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await expect(
          render(
            <Tree.Root items={items}>
              <Tree.Clear />
            </Tree.Root>,
          ),
        ).rejects.toThrow(
          /<Tree\.Clear> must be placed in a tree wrapped in <Tree\.FilterProvider>/,
        );
      } finally {
        consoleError.mockRestore();
      }
    });
  });
});
