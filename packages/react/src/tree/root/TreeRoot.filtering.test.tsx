import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent } from '@mui/internal-test-utils';
import { waitSingleFrame } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import type { DescribeTreeRendererUtils } from '#test-utils/describeTree';
import { Tree } from '..';

const items = [
  {
    value: 'projects',
    label: 'Projects',
    children: [
      { value: 'alpha', label: 'Alpha' },
      {
        value: 'archive',
        label: 'Archive',
        children: [{ value: 'old', label: 'Old release' }],
      },
    ],
  },
  {
    value: 'documents',
    label: 'Documents',
    children: [{ value: 'notes', label: 'Meeting notes' }],
  },
  { value: 'readme', label: 'README' },
];

describeTree('TreeRoot - Filtering', ({ render, renderElement, parts }) => {
  it('uses locale-aware contains matching, trims the query, and restores expansion when cleared', async () => {
    const view = await render({
      items,
      filterValue: '  NOTES  ',
      defaultExpandedValue: ['documents'],
    });

    expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
    expect(view.getItemRoot('notes')).toHaveAttribute('data-filter-match');
    expect(view.getItemRoot('documents')).not.toHaveAttribute('data-filter-match');

    await view.setProps({ filterValue: '' });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'notes', 'readme']);

    // The filter's forced expansion is not written to the uncontrolled model.
    await view.setProps({ filterValue: ' OLD ' });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'archive', 'old']);
    await view.setProps({ filterValue: '' });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'notes', 'readme']);
  });

  it('calls a custom filter with the label, the query, and the item, and supports filter={null}', async () => {
    const startsWith = vi.fn((text: string, query: string) =>
      text.toLocaleLowerCase().startsWith(query.toLocaleLowerCase()),
    );
    const view = await render({ items, filterValue: 'me', filter: startsWith });
    // The default contains matching would also retain README.
    expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
    expect(startsWith).toHaveBeenCalledWith(
      'Meeting notes',
      'me',
      expect.objectContaining({ value: 'notes' }),
    );

    await view.setProps({ filter: null });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'readme']);
  });

  it('projects each filter mode without changing the canonical hierarchy', async () => {
    const view = await render({
      items,
      filterValue: 'notes',
      filterMode: 'hide-non-matches',
      defaultExpandedValue: ['projects', 'archive'],
    });

    expect(view.getAllTreeItemIds()).toEqual(['documents', 'notes']);
    expect(view.actionsRef.current!.getChildValues(null)).toEqual([
      'projects',
      'documents',
      'readme',
    ]);

    await view.setProps({ filterMode: 'collapse-non-matches' });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'notes', 'readme']);

    await view.setProps({ filterMode: 'expand-matches' });
    expect(view.getAllTreeItemIds()).toEqual([
      'projects',
      'alpha',
      'archive',
      'old',
      'documents',
      'notes',
      'readme',
    ]);
  });

  it('implements the no-match behavior of every mode', async () => {
    const view = await render({
      items,
      filterValue: 'missing',
      filterMode: 'hide-non-matches',
      defaultExpandedValue: ['projects'],
    });
    expect(view.getAllTreeItemIds()).toEqual([]);

    await view.setProps({ filterMode: 'collapse-non-matches' });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'readme']);

    await view.setProps({ filterMode: 'expand-matches' });
    expect(view.getAllTreeItemIds()).toEqual([
      'projects',
      'alpha',
      'archive',
      'documents',
      'readme',
    ]);
  });

  it('retains the subtree of an exact matching parent', async () => {
    const view = await render({ items, filterValue: 'projects' });
    expect(view.getAllTreeItemIds()).toEqual(['projects', 'alpha', 'archive']);
  });

  it('lets filteredItems override internal filtering, deduplicates it, and supports numeric values', async () => {
    const numericItems = [
      { value: 1, label: 'One' },
      { value: 2, label: 'Two' },
      { value: 3, label: 'Three' },
    ];
    const view = await render({
      items: numericItems,
      filterValue: 'one',
      filteredItems: [numericItems[2], numericItems[2]],
    });

    expect(view.getAllTreeItemIds()).toEqual(['3']);
    expect(view.getItemRoot('3')).toHaveAttribute('data-filter-match');

    await view.setProps({ filteredItems: [] });
    expect(view.getAllTreeItemIds()).toEqual([]);

    await view.setProps({ filteredItems: undefined });
    expect(view.getAllTreeItemIds()).toEqual(['1']);
  });

  it('ignores and warns about external matches missing from the canonical items', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const view = await render({
        items,
        filteredItems: [{ value: 'unknown', label: 'Unknown' }],
      });

      expect(view.getAllTreeItemIds()).toEqual([]);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('must first exist in `items` or `defaultItems`'),
      );
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('reports projected ARIA sibling positions in hide mode', async () => {
    const view = await render({
      items: [
        { value: 'one', label: 'Match one' },
        { value: 'two', label: 'Other' },
        { value: 'three', label: 'Match three' },
      ],
      filterValue: 'match',
    });

    expect(view.getItemRoot('one')).toHaveAttribute('aria-setsize', '2');
    expect(view.getItemRoot('one')).toHaveAttribute('aria-posinset', '1');
    expect(view.getItemRoot('three')).toHaveAttribute('aria-setsize', '2');
    expect(view.getItemRoot('three')).toHaveAttribute('aria-posinset', '2');
  });

  it('uses the projected rows for keyboard navigation and range selection', async () => {
    const onSelectedValueChange = vi.fn();
    const view = await render({
      items: [
        { value: 'one', label: 'Match one' },
        { value: 'two', label: 'Other' },
        { value: 'three', label: 'Match three' },
      ],
      filterValue: 'match',
      multiple: 'opt-in',
      onSelectedValueChange,
    });

    act(() => view.getItemRoot('one').focus());
    fireEvent.keyDown(view.getItemRoot('one'), { key: 'ArrowDown' });
    expect(view.getFocusedValue()).toBe('three');

    fireEvent.click(view.getItemRoot('one'));
    fireEvent.click(view.getItemRoot('three'), { shiftKey: true });
    expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(['one', 'three']);
  });

  it('keeps checkbox propagation on the canonical descendants while filtered', async () => {
    const onSelectedValueChange = vi.fn();
    const view = await render({
      items: [
        {
          value: 'parent',
          label: 'Parent',
          children: [
            { value: 'match', label: 'Needle' },
            { value: 'hidden', label: 'Other' },
          ],
        },
      ],
      filterValue: 'needle',
      multiple: 'opt-in',
      checkboxSelection: true,
      onSelectedValueChange,
    });

    fireEvent.click(view.getItemRoot('parent'));
    expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(['parent', 'match', 'hidden']);
  });

  it('adds only the enabled items the filter shows with Ctrl+A, and keeps them on repeat', async () => {
    const onSelectedValueChange = vi.fn();
    const view = await render({
      items: [
        { value: 'apple', label: 'Apple' },
        { value: 'apex', label: 'Apex', disabled: true },
        { value: 'banana', label: 'Banana' },
        { value: 'apricot', label: 'Apricot' },
      ],
      filterValue: 'ap',
      multiple: 'opt-in',
      defaultSelectedValue: ['banana'],
      onSelectedValueChange,
    });

    act(() => view.getItemRoot('apple').focus());
    fireEvent.keyDown(view.getItemRoot('apple'), { key: 'a', ctrlKey: true });
    expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(['apple', 'apricot', 'banana']);

    fireEvent.keyDown(view.getItemRoot('apple'), { key: 'a', ctrlKey: true });
    expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
    expect(view.getItemRoot('apple')).toHaveAttribute('aria-selected', 'true');
  });

  it.each([
    {
      name: 'a press',
      replaceSelection: (view: DescribeTreeRendererUtils) =>
        fireEvent.click(view.getItemRoot('apricot')),
      expected: ['apricot', 'banana'],
    },
    {
      name: 'a Shift+click range',
      replaceSelection: (view: DescribeTreeRendererUtils) =>
        fireEvent.click(view.getItemRoot('apricot'), { shiftKey: true }),
      expected: ['apple', 'apricot', 'banana'],
    },
    {
      name: 'a Shift+Arrow Down range',
      replaceSelection: (view: DescribeTreeRendererUtils) =>
        fireEvent.keyDown(view.getItemRoot('apple'), {
          key: 'ArrowDown',
          shiftKey: true,
        }),
      expected: ['apple', 'apricot', 'banana'],
    },
    {
      name: 'moving the selection with Arrow Down',
      replaceSelection: (view: DescribeTreeRendererUtils) =>
        fireEvent.keyDown(view.getItemRoot('apple'), { key: 'ArrowDown' }),
      expected: ['apricot', 'banana'],
    },
  ])(
    'keeps the selected items the filter hides when $name replaces the selection',
    async ({ replaceSelection, expected }) => {
      const onSelectedValueChange = vi.fn();
      const view = await render({
        items: [
          { value: 'apple', label: 'Apple' },
          { value: 'banana', label: 'Banana' },
          { value: 'apricot', label: 'Apricot' },
        ],
        filterValue: 'ap',
        multiple: 'opt-in',
        activateOnFocus: true,
        defaultSelectedValue: ['banana'],
        onSelectedValueChange,
      });
      expect(view.getAllTreeItemIds()).toEqual(['apple', 'apricot']);

      act(() => view.getItemRoot('apple').focus());
      replaceSelection(view);

      expect(onSelectedValueChange.mock.calls.at(-1)![0]).toEqual(expected);
    },
  );

  it('recomputes matches when loaded items enter the canonical model', async () => {
    const view = await render({ items: [{ value: 'one', label: 'One' }], filterValue: 'needle' });
    expect(view.getAllTreeItemIds()).toEqual([]);

    await view.setItems([
      { value: 'one', label: 'One' },
      { value: 'loaded', label: 'Loaded needle' },
    ]);
    expect(view.getAllTreeItemIds()).toEqual(['loaded']);
  });

  it('does not mutate controlled expansion or fire expansion callbacks for filtering', async () => {
    const onExpandedValueChange = vi.fn();
    const view = await render({
      items,
      expandedValue: [],
      onExpandedValueChange,
      filterValue: 'notes',
    });

    expect(view.actionsRef.current!.isItemExpanded('documents')).toBe(true);
    expect(onExpandedValueChange).not.toHaveBeenCalled();
    await view.setProps({ filterValue: '' });
    expect(view.actionsRef.current!.isItemExpanded('documents')).toBe(false);
    expect(onExpandedValueChange).not.toHaveBeenCalled();
  });

  it('does not rerun matching when expansion changes', async () => {
    const filter = vi.fn((text: string, query: string) => text.toLocaleLowerCase().includes(query));
    const view = await render({
      items,
      filterValue: 'alpha',
      filter,
      filterMode: 'expand-matches',
    });
    expect(filter).toHaveBeenCalled();
    filter.mockClear();

    // Archive holds no match, so the filter leaves it closed and this is a real
    // change to the expansion model.
    act(() => view.actionsRef.current!.setItemExpansion('archive', true));

    expect(view.actionsRef.current!.isItemExpanded('archive')).toBe(true);
    expect(filter).not.toHaveBeenCalled();
  });

  it('recovers DOM focus to the first exact match when filtering removes the focused row', async () => {
    const view = await render({ items, filterValue: '', defaultExpandedValue: ['projects'] });
    act(() => view.getItemRoot('alpha').focus());

    await view.setProps({ filterValue: 'notes' });
    await act(waitSingleFrame);

    expect(view.getFocusedValue()).toBe('notes');
  });

  it('keeps focus on a match chosen before filter recovery runs', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions>();
    const onItemHighlighted = vi.fn();
    let setQuery!: (query: string) => void;
    function App() {
      const [query, setValue] = React.useState('');
      setQuery = setValue;
      return (
        <Tree.FilterProvider value={query}>
          <parts.Root items={items} actionsRef={actionsRef} onItemHighlighted={onItemHighlighted}>
            <parts.List>
              {(item) => <parts.Item value={item.value}>{item.label}</parts.Item>}
            </parts.List>
          </parts.Root>
        </Tree.FilterProvider>
      );
    }
    const view = await renderElement(<App />);
    act(() => view.getItemRoot('readme').focus());
    expect(view.getFocusedValue()).toBe('readme');

    act(() => setQuery('o'));
    expect(view.getAllTreeItemIds()).not.toContain('readme');
    act(() => actionsRef.current!.focusItem('documents'));
    expect(view.getFocusedValue()).toBe('documents');
    onItemHighlighted.mockClear();
    await act(waitSingleFrame);

    expect(view.getFocusedValue()).toBe('documents');
    expect(onItemHighlighted).not.toHaveBeenCalled();
  });

  it('moves DOM focus to the tree when filtering removes every row', async () => {
    const view = await render({ items, filterValue: '', defaultExpandedValue: ['projects'] });
    act(() => view.getItemRoot('alpha').focus());

    await view.setProps({ filterValue: 'no match' });
    await act(waitSingleFrame);

    expect(view.getRoot()).toHaveFocus();
  });

  describe('expanding and collapsing while filtering', () => {
    it.each([{ filterMode: 'hide-non-matches' }, { filterMode: 'expand-matches' }] as const)(
      'collapses and re-expands a row the filter expands ($filterMode)',
      async ({ filterMode }) => {
        const onExpandedValueChange = vi.fn();
        const view = await render({
          items,
          filterValue: 'old',
          filterMode,
          onExpandedValueChange,
        });
        expect(view.isItemExpanded('archive')).toBe(true);

        act(() => view.getItemRoot('archive').focus());
        fireEvent.keyDown(view.getItemRoot('archive'), { key: 'ArrowLeft' });
        expect(view.isItemExpanded('archive')).toBe(false);
        expect(view.getAllTreeItemIds()).not.toContain('old');

        fireEvent.keyDown(view.getItemRoot('archive'), { key: 'ArrowRight' });
        expect(view.isItemExpanded('archive')).toBe(true);
        expect(view.getAllTreeItemIds()).toContain('old');

        fireEvent.keyDown(view.getItemRoot('archive'), { key: 'Enter' });
        expect(view.isItemExpanded('archive')).toBe(false);

        // Filter-only expansion is view state: the model never changed.
        expect(onExpandedValueChange).not.toHaveBeenCalled();
      },
    );

    it('also collapses a filter-expanded row in the model when the model expands it', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items,
        filterValue: 'old',
        defaultExpandedValue: ['projects', 'archive'],
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemExpansionTrigger('archive')!);

      expect(view.isItemExpanded('archive')).toBe(false);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['projects']);
    });

    it('keeps a row the model expands expanded once the filter clears when it is collapsed and expanded again', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items,
        filterValue: 'old',
        defaultExpandedValue: ['projects', 'archive'],
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemExpansionTrigger('archive')!);
      expect(view.isItemExpanded('archive')).toBe(false);
      fireEvent.click(view.getItemExpansionTrigger('archive')!);
      expect(view.isItemExpanded('archive')).toBe(true);
      expect(onExpandedValueChange.mock.calls.at(-1)![0]).toEqual(['projects', 'archive']);

      await view.setProps({ filterValue: '' });
      expect(view.isItemExpanded('archive')).toBe(true);
    });

    it('keeps a filter-expanded row expanded when a controlled parent rejects its collapse', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items,
        filterValue: 'old',
        expandedValue: ['projects', 'archive'],
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemExpansionTrigger('archive')!);

      expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
      expect(view.isItemExpanded('archive')).toBe(true);
    });

    it('leaves no trace of a canceled collapse in the filtered view', async () => {
      const view = await render({
        items,
        filterValue: 'old',
        expandedValue: ['projects', 'archive'],
        onExpandedValueChange: (_: unknown, eventDetails: Tree.Root.ExpansionChangeEventDetails) =>
          eventDetails.cancel(),
      });

      fireEvent.click(view.getItemExpansionTrigger('archive')!);
      expect(view.isItemExpanded('archive')).toBe(true);

      // The filter still expands the path to its matches once the model collapses it.
      await view.setProps({ expandedValue: [] });
      expect(view.isItemExpanded('archive')).toBe(true);
    });

    it('keeps the filter-expanded rows expanded when collapsing all is canceled', async () => {
      const view = await render({
        items,
        filterValue: 'old',
        defaultExpandedValue: ['documents'],
        onExpandedValueChange: (_: unknown, eventDetails: Tree.Root.ExpansionChangeEventDetails) =>
          eventDetails.cancel(),
      });
      expect(view.getAllTreeItemIds()).toEqual(['projects', 'archive', 'old']);

      act(() => view.actionsRef.current!.collapseAll());

      expect(view.getAllTreeItemIds()).toEqual(['projects', 'archive', 'old']);
    });

    it('toggles rows in collapse-non-matches mode without changing the model', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items,
        filterValue: 'notes',
        filterMode: 'collapse-non-matches',
        onExpandedValueChange,
      });
      expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'notes', 'readme']);

      act(() => view.getItemRoot('projects').focus());
      fireEvent.keyDown(view.getItemRoot('projects'), { key: 'ArrowRight' });
      expect(view.getAllTreeItemIds()).toEqual([
        'projects',
        'alpha',
        'archive',
        'documents',
        'notes',
        'readme',
      ]);

      fireEvent.click(view.getItemExpansionTrigger('documents')!);
      expect(view.isItemExpanded('documents')).toBe(false);
      expect(view.getAllTreeItemIds()).not.toContain('notes');

      fireEvent.keyDown(view.getItemRoot('projects'), { key: 'ArrowLeft' });
      expect(view.isItemExpanded('projects')).toBe(false);
      expect(onExpandedValueChange).not.toHaveBeenCalled();
    });

    it('toggles a subtree in collapse-non-matches mode without changing the model', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({
        items,
        filterValue: 'notes',
        filterMode: 'collapse-non-matches',
        defaultExpandedValue: ['projects'],
        onExpandedValueChange,
      });

      fireEvent.click(view.getItemExpansionTrigger('projects')!, { altKey: true });
      expect(view.getAllTreeItemIds()).toEqual([
        'projects',
        'alpha',
        'archive',
        'old',
        'documents',
        'notes',
        'readme',
      ]);

      fireEvent.click(view.getItemExpansionTrigger('projects')!, { altKey: true });
      expect(view.getAllTreeItemIds()).toEqual(['projects', 'documents', 'notes', 'readme']);
      expect(onExpandedValueChange).not.toHaveBeenCalled();

      await view.setProps({ filterValue: '' });
      expect(view.getAllTreeItemIds()).toEqual([
        'projects',
        'alpha',
        'archive',
        'documents',
        'readme',
      ]);
    });

    it('collapses and expands the rows the filter expands with the bulk actions', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await render({ items, filterValue: 'old', onExpandedValueChange });
      expect(view.getAllTreeItemIds()).toEqual(['projects', 'archive', 'old']);

      act(() => view.actionsRef.current!.collapseAll());
      expect(view.getAllTreeItemIds()).toEqual(['projects']);
      expect(onExpandedValueChange).not.toHaveBeenCalled();

      act(() => {
        void view.actionsRef.current!.expandAll();
      });
      expect(view.getAllTreeItemIds()).toEqual(['projects', 'archive', 'old']);
    });

    it('keeps a controlled collapse out of the new filter set by its change handler', async () => {
      function App({ clear = false }: { clear?: boolean }) {
        const [expanded, setExpanded] = React.useState<readonly Tree.ItemValue[]>([
          'projects',
          'archive',
        ]);
        const [query, setQuery] = React.useState('old');
        return (
          <Tree.FilterProvider value={clear ? '' : query}>
            <parts.Root
              items={items}
              expandedValue={expanded}
              onExpandedValueChange={(next) => {
                ReactDOM.flushSync(() => {
                  setExpanded(next);
                  setQuery('ol');
                });
              }}
            >
              <parts.List>
                {(item) => (
                  <parts.Item value={item.value}>
                    <Tree.ItemExpansionTrigger />
                    {item.label}
                  </parts.Item>
                )}
              </parts.List>
            </parts.Root>
          </Tree.FilterProvider>
        );
      }
      const view = await renderElement(<App />);
      expect(view.isItemExpanded('archive')).toBe(true);

      fireEvent.click(view.getItemExpansionTrigger('archive')!);

      expect(view.getAllTreeItemIds()).toContain('old');
      await view.setProps({ clear: true });
      expect(view.isItemExpanded('archive')).toBe(false);
    });

    it('discards the expansion changes when the filter changes', async () => {
      const view = await render({ items, filterValue: 'old' });

      fireEvent.click(view.getItemExpansionTrigger('archive')!);
      expect(view.isItemExpanded('archive')).toBe(false);

      await view.setProps({ filterValue: 'ol' });
      expect(view.isItemExpanded('archive')).toBe(true);

      await view.setProps({ filterValue: 'old' });
      expect(view.isItemExpanded('archive')).toBe(true);

      fireEvent.click(view.getItemExpansionTrigger('archive')!);
      await view.setProps({ filterValue: '' });
      await view.setProps({ filterValue: 'old' });
      expect(view.isItemExpanded('archive')).toBe(true);
    });
  });

  it('re-renders only the new rows when a row of a filtered tree expands', async () => {
    const actionsRef = React.createRef<Tree.Root.Actions | null>();
    const renderedGuides = new Set<Tree.ItemValue>();
    await renderElement(
      <Tree.FilterProvider value="projects">
        <parts.Root items={items} actionsRef={actionsRef}>
          <parts.List>
            {(item) => (
              <parts.Item value={item.value}>
                <Tree.ItemIndentGuide
                  render={(props) => {
                    renderedGuides.add(item.value);
                    return <span {...props} />;
                  }}
                />
                {item.label}
              </parts.Item>
            )}
          </parts.List>
        </parts.Root>
      </Tree.FilterProvider>,
    );
    renderedGuides.clear();

    act(() => actionsRef.current!.setItemExpansion('archive', true));

    expect(renderedGuides).toEqual(new Set(['old']));
  });

  it('keeps the expansion changes when a parent re-renders with an inline filteredItems array', async () => {
    const view = await render({ items, filteredItems: [{ value: 'old' }] });
    expect(view.isItemExpanded('archive')).toBe(true);
    fireEvent.click(view.getItemExpansionTrigger('archive')!);
    expect(view.isItemExpanded('archive')).toBe(false);

    await view.setProps({ filteredItems: [{ value: 'old' }] });
    expect(view.isItemExpanded('archive')).toBe(false);

    // New matches start a new filter session.
    await view.setProps({ filteredItems: [{ value: 'old' }, { value: 'notes' }] });
    expect(view.isItemExpanded('archive')).toBe(true);
  });
});
