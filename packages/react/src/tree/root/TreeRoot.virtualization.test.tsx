import { describe, it, expect, vi } from 'vitest';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { isJSDOM, waitSingleFrame } from '#test-utils';
import { describeTree } from '#test-utils/describeTree';
import { Tree } from '..';

const ITEMS: Tree.DefaultItem[] = [
  'Apple',
  'Banana',
  'Cherry',
  'Date',
  'Elderberry',
  'Fig',
  'Grape',
  'Honeydew',
  'Kiwi',
  'Lemon',
].map((label) => ({ value: label.toLowerCase(), label }));

const NESTED_ITEMS: Tree.DefaultItem[] = [
  {
    value: 'fruits',
    label: 'Fruits',
    children: [
      { value: 'apple', label: 'Apple' },
      { value: 'banana', label: 'Banana' },
    ],
  },
  { value: 'bread', label: 'Bread' },
];

/** The items, with a child under `itemValue`, so it can expand. */
function withChild(itemValue: string): Tree.DefaultItem[] {
  return ITEMS.map((item) =>
    item.value === itemValue
      ? { ...item, children: [{ value: `${item.value}-seed`, label: `${item.label} seed` }] }
      : item,
  );
}

/** How many rows the window renders. */
const WINDOW_SIZE = 3;

interface WindowHandle {
  scrollTo: (start: number) => void;
  /**
   * Brings the index into the window, as a virtualizer's `scrollToIndex()` does,
   * which clamps it to the count it rendered.
   */
  scrollToIndex: (index: number) => void;
}

/** Whether the rows have a checkbox, or the items whose rows have one. */
type Checkbox = boolean | readonly string[];

const getButton = (name: string) => screen.getByRole('button', { name });

/** The props of a windowed tree whose rows link to their page, and can't be selected. */
function withLinks(onLinkClick: React.MouseEventHandler<HTMLAnchorElement>) {
  return {
    defaultItems: Tree.createItems(ITEMS, {
      getValue: (item) => item.value,
      getLabel: (item) => item.label,
      isSelectionDisabled: () => true,
    }),
    renderSummary: (item: Tree.DefaultItem) => (
      <Tree.LinkAction href={`#${item.value}`} onClick={onLinkClick}>
        {item.label}
      </Tree.LinkAction>
    ),
  };
}

/** Renders an Edit button after the summary of each row. */
const renderEditButton = (item: Tree.DefaultItem) => (
  <button type="button">Edit {item.label}</button>
);

/** Renders a cell with an Edit button after the summary of each row. */
const renderEditControl = (item: Tree.DefaultItem) => (
  <Tree.Action>
    <button type="button">Edit {item.label}</button>
  </Tree.Action>
);

/**
 * Renders a cell with a field after the summary of each row. The field is the control of the
 * cell, and its Clear button, out of the tab order as in a combobox, one of its other elements.
 */
const renderClearableFieldControl = (item: Tree.DefaultItem) => (
  <Tree.Action>
    <input aria-label={`Tag ${item.label}`} />
    <button type="button" tabIndex={-1}>
      Clear {item.label}
    </button>
  </Tree.Action>
);

describeTree('TreeRoot - Virtualization', ({ renderElement, parts, controls }) => {
  // In a cell with the action provider.
  const renderRowEditButton = controls ? renderEditControl : renderEditButton;

  // Renders the rows of the items in view from `start`, like a virtualizer.
  function WindowedItems(props: {
    initialStart: number;
    windowRef: React.Ref<WindowHandle> | undefined;
    checkbox: Checkbox;
    onItemClick?: Tree.Item.Props['onClick'];
    renderSummary?: ((item: Tree.DefaultItem) => React.ReactNode) | undefined;
    renderControls?: ((item: Tree.DefaultItem) => React.ReactNode) | undefined;
  }) {
    const { checkbox, onItemClick, renderSummary, renderControls } = props;
    const visibleItems = Tree.useVisibleItems<Tree.DefaultItem>();
    const [start, setStart] = React.useState(props.initialStart);
    const count = visibleItems.length;
    // Without dependencies, as in the demos: React detaches the handle as each render commits.
    React.useImperativeHandle(props.windowRef, () => ({
      scrollTo: setStart,
      scrollToIndex: (index) => {
        const target = Math.min(index, count - 1);
        setStart((current) => Math.min(target, Math.max(current, target - WINDOW_SIZE + 1)));
      },
    }));
    return visibleItems.slice(start, start + WINDOW_SIZE).map((item) => {
      if (renderSummary != null || renderControls != null) {
        return (
          <Tree.Item key={item.value} value={item.value} onClick={onItemClick}>
            <Tree.Summary style={{ height: 20 }}>
              {renderSummary?.(item) ?? item.label}
            </Tree.Summary>
            {renderControls?.(item)}
          </Tree.Item>
        );
      }
      const ItemPart =
        checkbox === true || (Array.isArray(checkbox) && checkbox.includes(item.value))
          ? parts.CheckboxItem
          : parts.Item;
      return (
        <ItemPart key={item.value} value={item.value} onClick={onItemClick}>
          <div style={{ height: 20 }}>{item.label}</div>
        </ItemPart>
      );
    });
  }

  function WindowedTree(
    props: Partial<Tree.Root.Props<Tree.DefaultItem, boolean | 'opt-in'>> & {
      initialStart?: number;
      /** Whether the window moves to the item that `onItemHighlighted` reports. */
      autoScroll?: boolean;
      /** Whether the rows have a checkbox, or the items whose rows have one. */
      checkbox?: Checkbox;
      onItemClick?: Tree.Item.Props['onClick'];
      /** Renders the content of the summary of each row, such as its link. */
      renderSummary?: (item: Tree.DefaultItem) => React.ReactNode;
      /** Renders the cells after the summary of each row. */
      renderControls?: (item: Tree.DefaultItem) => React.ReactNode;
      onListKeyDown?: Tree.List.Props['onKeyDown'];
      windowRef?: React.RefObject<WindowHandle | null>;
      /** Filters the tree with a `Tree.Input` holding this query. */
      filterQuery?: string;
    },
  ) {
    const {
      initialStart = 0,
      autoScroll = true,
      checkbox = false,
      onItemClick,
      renderSummary,
      renderControls,
      onListKeyDown,
      windowRef,
      onItemHighlighted,
      filterQuery,
      ...other
    } = props;
    const tree = (
      <parts.Root
        defaultItems={ITEMS}
        onItemHighlighted={(itemValue, eventDetails) => {
          onItemHighlighted?.(itemValue, eventDetails);
          if (autoScroll && eventDetails.reason !== 'pointer' && eventDetails.index !== -1) {
            windowRef?.current?.scrollToIndex(eventDetails.index);
          }
        }}
        {...other}
      >
        {filterQuery !== undefined && <Tree.Input aria-label="Filter fruits" />}
        <parts.List style={{ height: 3 * 20, overflow: 'auto' }} onKeyDown={onListKeyDown}>
          <WindowedItems
            initialStart={initialStart}
            windowRef={windowRef}
            checkbox={checkbox}
            onItemClick={onItemClick}
            renderSummary={renderSummary}
            renderControls={renderControls}
          />
        </parts.List>
      </parts.Root>
    );
    return (
      <React.Fragment>
        <button type="button">Before</button>
        {filterQuery === undefined ? (
          tree
        ) : (
          <Tree.FilterProvider defaultValue={filterQuery}>{tree}</Tree.FilterProvider>
        )}
        <button type="button">After</button>
      </React.Fragment>
    );
  }

  type TreeView = Awaited<ReturnType<typeof renderWindowedTree>>;

  async function renderWindowedTree(props: React.ComponentProps<typeof WindowedTree> = {}) {
    const windowRef = React.createRef<WindowHandle>();
    const actionsRef = React.createRef<Tree.Root.Actions>();
    const onItemHighlighted = vi.fn();
    const view = await renderElement(
      <WindowedTree
        windowRef={windowRef}
        actionsRef={actionsRef}
        onItemHighlighted={onItemHighlighted}
        {...props}
      />,
    );
    return {
      ...view,
      actions: actionsRef.current!,
      onItemHighlighted,
      scrollTo: async (start: number) => {
        await act(async () => windowRef.current!.scrollTo(start));
      },
    };
  }

  /** Moves focus from Cherry, the last rendered row, to Date, which the list holds focus for. */
  async function renderHoldingTree(props: React.ComponentProps<typeof WindowedTree> = {}) {
    const view = await renderWindowedTree({ autoScroll: false, ...props });
    act(() => view.getItemRoot('cherry').focus());
    fireEvent.keyDown(view.getItemRoot('cherry'), { key: 'ArrowDown' });
    expect(view.getRoot()).toHaveFocus();
    expect(view.getAllTreeItemIds()).toEqual(['apple', 'banana', 'cherry']);
    view.onItemHighlighted.mockClear();
    return view;
  }

  /** Focuses the row of `itemValue`, then scrolls it away, so the list holds focus for it. */
  async function renderScrolledAway(
    itemValue = 'banana',
    props: React.ComponentProps<typeof WindowedTree> = {},
  ) {
    const view = await renderWindowedTree(props);
    act(() => view.getItemRoot(itemValue).focus());
    expect(view.getItemRoot(itemValue)).toHaveFocus();
    view.onItemHighlighted.mockClear();

    await view.scrollTo(5);

    expect(view.getRoot()).toHaveFocus();
    expect(view.getAllTreeItemIds()).not.toContain(itemValue);
    return view;
  }

  describe('moving focus to an item whose row is not rendered', () => {
    it('reports its index, holds focus on the list, and focuses the row once it renders', async () => {
      const view = await renderWindowedTree({ autoScroll: false });
      act(() => view.getItemRoot('cherry').focus());
      view.onItemHighlighted.mockClear();

      fireEvent.keyDown(view.getItemRoot('cherry'), { key: 'ArrowDown' });

      expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'date',
        expect.objectContaining({ reason: 'keyboard', index: 3 }),
      ]);
      expect(view.getRoot()).toHaveFocus();
      expect(view.getAllTreeItemIds()).toEqual(['apple', 'banana', 'cherry']);

      await view.scrollTo(1);

      expect(view.getItemRoot('date')).toHaveFocus();
      expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
    });

    it('focuses a row rendered synchronously by onItemHighlighted without reporting it twice', async () => {
      const windowRef = React.createRef<WindowHandle>();
      const onItemHighlighted = vi.fn<NonNullable<Tree.Root.Props['onItemHighlighted']>>(
        (_, { index }) => ReactDOM.flushSync(() => windowRef.current!.scrollToIndex(index)),
      );
      const view = await renderWindowedTree({ autoScroll: false, windowRef, onItemHighlighted });
      act(() => view.getItemRoot('cherry').focus());
      expect(view.getAllTreeItemIds()).not.toContain('date');
      onItemHighlighted.mockClear();

      fireEvent.keyDown(view.getItemRoot('cherry'), { key: 'ArrowDown' });

      expect(view.getItemRoot('date')).toHaveFocus();
      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(onItemHighlighted.mock.lastCall).toEqual([
        'date',
        expect.objectContaining({ reason: 'keyboard', index: 3 }),
      ]);
    });

    it('leaves focus where it moved before the row renders', async () => {
      const view = await renderHoldingTree();

      act(() => getButton('After').focus());
      await view.scrollTo(1);

      expect(getButton('After')).toHaveFocus();
      expect(view.actions.getFocusedValue()).toBe(null);
    });

    it('reports the index of an item that the same handler expanded into view once it renders', async () => {
      const view = await renderWindowedTree({ defaultItems: withChild('lemon') });
      act(() => view.getItemRoot('apple').focus());
      view.onItemHighlighted.mockClear();

      act(() => {
        view.actions.setItemExpansion('lemon', true);
        view.actions.focusItem('lemon-seed');
      });

      expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'lemon-seed',
        expect.objectContaining({ index: 10 }),
      ]);
      expect(view.getItemRoot('lemon-seed')).toHaveFocus();
    });

    it('reports the new index of a rendered item that the same handler moved down once it renders', async () => {
      const view = await renderWindowedTree({ defaultItems: withChild('apple'), initialStart: 7 });
      act(() => view.getItemRoot('kiwi').focus());
      view.onItemHighlighted.mockClear();

      act(() => {
        view.actions.setItemExpansion('apple', true);
        view.actions.focusItem('lemon');
      });

      expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'lemon',
        expect.objectContaining({ index: 10 }),
      ]);
      expect(view.getItemRoot('lemon')).toHaveFocus();
    });

    it.each([
      { name: 'ArrowDown', key: 'ArrowDown', from: 'cherry', start: 0, target: 'date', index: 3 },
      { name: 'ArrowUp', key: 'ArrowUp', from: 'fig', start: 5, target: 'elderberry', index: 4 },
      { name: 'End', key: 'End', from: 'apple', start: 0, target: 'lemon', index: 9 },
      { name: 'Home', key: 'Home', from: 'lemon', start: 7, target: 'apple', index: 0 },
      { name: 'typeahead', key: 'h', from: 'apple', start: 0, target: 'honeydew', index: 7 },
    ])(
      'focuses the item that $name reaches once the app scrolls to its index',
      async ({ key, from, start, target, index }) => {
        const view = await renderWindowedTree({ initialStart: start });
        act(() => view.getItemRoot(from).focus());
        expect(view.getAllTreeItemIds()).not.toContain(target);
        view.onItemHighlighted.mockClear();

        fireEvent.keyDown(view.getItemRoot(from), { key });

        expect(view.getItemRoot(target)).toHaveFocus();
        expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
        expect(view.onItemHighlighted.mock.lastCall).toEqual([
          target,
          expect.objectContaining({ reason: 'keyboard', index }),
        ]);
      },
    );
  });

  describe('moving focus from Tree.Input to a match whose row is not rendered', () => {
    it.each([
      { key: 'ArrowDown', start: 4, target: 'apple', index: 0 },
      { key: 'ArrowUp', start: 0, target: 'lemon', index: 6 },
    ])(
      'focuses the match that $key reaches once the app scrolls to its index',
      async ({ key, start, target, index }) => {
        // Apple, Cherry, Date, Elderberry, Grape, Honeydew and Lemon match.
        const view = await renderWindowedTree({ filterQuery: 'e', initialStart: start });
        const input = screen.getByRole('searchbox', { name: 'Filter fruits' });
        act(() => input.focus());
        expect(view.getAllTreeItemIds()).not.toContain(target);

        fireEvent.keyDown(input, { key });

        expect(view.getItemRoot(target)).toHaveFocus();
        expect(view.onItemHighlighted.mock.lastCall).toEqual([
          target,
          expect.objectContaining({ reason: 'keyboard', index }),
        ]);
      },
    );
  });

  describe.skipIf(!controls)('moving in a column to a row that is not rendered', () => {
    it('focuses the same cell of the row once it renders', async () => {
      const view = await renderWindowedTree({
        renderControls: renderEditControl,
        autoScroll: false,
      });
      act(() => getButton('Edit Cherry').focus());
      expect(view.getAllTreeItemIds()).not.toContain('date');

      fireEvent.keyDown(getButton('Edit Cherry'), { key: 'ArrowDown' });

      expect(view.getRoot()).toHaveFocus();
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'date',
        expect.objectContaining({ reason: 'keyboard', index: 3 }),
      ]);
      await view.scrollTo(1);
      expect(getButton('Edit Date')).toHaveFocus();
    });

    it('focuses the same cell of the last row with Ctrl+End', async () => {
      await renderWindowedTree({ renderControls: renderEditControl });
      act(() => getButton('Edit Apple').focus());

      fireEvent.keyDown(getButton('Edit Apple'), { key: 'End', ctrlKey: true });

      expect(getButton('Edit Lemon')).toHaveFocus();
    });
  });

  describe('while the list holds focus', () => {
    it.each([
      { name: 'ArrowDown', key: 'ArrowDown', target: 'elderberry', index: 4 },
      { name: 'ArrowUp', key: 'ArrowUp', target: 'cherry', index: 2 },
      { name: 'End', key: 'End', target: 'lemon', index: 9 },
      { name: 'Home', key: 'Home', target: 'apple', index: 0 },
      { name: 'typeahead', key: 'k', target: 'kiwi', index: 8 },
    ])('moves the highlight from the held item with $name', async ({ key, target, index }) => {
      const view = await renderHoldingTree();

      fireEvent.keyDown(view.getRoot(), { key });

      expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        target,
        expect.objectContaining({ reason: 'keyboard', index }),
      ]);
    });

    it.skipIf(!controls)(
      'does not follow the link of a row that never rendered with Enter',
      async () => {
        const onLinkClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
        const view = await renderHoldingTree(withLinks(onLinkClick));

        fireEvent.keyDown(view.getRoot(), { key: 'Enter' });
        await view.scrollTo(1);

        expect(view.getItemRoot('date')).toHaveFocus();
        expect(onLinkClick).not.toHaveBeenCalled();
      },
    );

    it.each([
      { name: 'Tab', shift: false, destination: 'After' },
      { name: 'Shift+Tab', shift: true, destination: 'Before' },
    ])('leaves the tree with $name', async ({ shift, destination }) => {
      // The rendered rows hold controls, which Tab skips as well.
      const view = await renderHoldingTree({
        renderControls: controls ? renderEditControl : undefined,
      });

      await view.user.tab({ shift });

      expect(getButton(destination)).toHaveFocus();
    });

    it('keeps the selection of the held item when it has a checkbox', async () => {
      const onSelectedValueChange = vi.fn();
      const view = await renderHoldingTree({
        checkbox: true,
        multiple: 'opt-in',
        activateOnFocus: true,
        defaultSelectedValue: ['apple'],
        onSelectedValueChange,
      });
      // Focus moved to Date without moving the selection, as on a rendered checkbox item.
      expect(onSelectedValueChange).not.toHaveBeenCalled();

      fireEvent.keyDown(view.getRoot(), { key: ' ' });

      expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
      expect(onSelectedValueChange.mock.lastCall![0]).toEqual(['apple', 'date']);
    });

    it.skipIf(isJSDOM)('pages from the held item by the height of a rendered row', async () => {
      const view = await renderHoldingTree();

      fireEvent.keyDown(view.getRoot(), { key: 'PageDown' });

      // The list shows three rows of 20px.
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'grape',
        expect.objectContaining({ reason: 'keyboard', index: 6 }),
      ]);
    });
  });

  it.skipIf(isJSDOM || !controls)(
    'keeps focus in an editor when an inline row ref changes',
    async () => {
      function EditableRow() {
        const [item] = Tree.useVisibleItems<Tree.DefaultItem>();
        const [value, setValue] = React.useState('');
        // An inline ref changes each time the editor updates its value.
        return (
          <Tree.Item value={item.value} ref={React.createRef()}>
            <Tree.Summary>{item.label}</Tree.Summary>
            <Tree.Action>
              <input
                aria-label="Rename"
                value={value}
                onChange={(event) => setValue(event.target.value)}
              />
            </Tree.Action>
          </Tree.Item>
        );
      }

      const { user } = await renderElement(
        <parts.Root items={ITEMS}>
          <parts.List>
            <EditableRow />
          </parts.List>
        </parts.Root>,
      );
      const editor = screen.getByRole('textbox', { name: 'Rename' });
      await user.click(editor);
      expect(editor).toHaveFocus();
      // Even a temporary native blur commits the IME composition.
      const onBlur = vi.fn();
      editor.addEventListener('blur', onBlur);
      await user.keyboard('n');
      expect(editor).toHaveValue('n');
      expect(onBlur).not.toHaveBeenCalled();
    },
  );

  describe('when the focused row scrolls out of view', () => {
    it('keeps the highlight while the list holds focus', async () => {
      const view = await renderScrolledAway();

      expect(view.getRoot()).toHaveFocus();
      expect(view.actions.getFocusedValue()).toBe('banana');
      expect(view.onItemHighlighted).not.toHaveBeenCalled();
    });

    it('moves the highlight from the item with the keys pressed on the list', async () => {
      const view = await renderScrolledAway();

      fireEvent.keyDown(view.getRoot(), { key: 'ArrowDown' });

      expect(view.getItemRoot('cherry')).toHaveFocus();
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'cherry',
        expect.objectContaining({ reason: 'keyboard', index: 2 }),
      ]);
    });

    it('puts focus back in the row once it renders again', async () => {
      const view = await renderScrolledAway();

      await view.scrollTo(0);

      expect(view.getItemRoot('banana')).toHaveFocus();
      expect(view.onItemHighlighted).not.toHaveBeenCalled();
    });

    it.each([
      {
        name: 'Home',
        focus: (view: TreeView) => fireEvent.keyDown(view.getRoot(), { key: 'Home' }),
      },
      {
        name: 'actionsRef.focusItem()',
        focus: (view: TreeView) => view.actions.focusItem('apple'),
      },
    ])('scrolls back to the item when $name moves focus to it', async ({ focus }) => {
      const view = await renderScrolledAway('apple');

      act(() => focus(view));

      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'apple',
        expect.objectContaining({ index: 0 }),
      ]);
      expect(view.getItemRoot('apple')).toHaveFocus();
    });

    it.each([
      { name: 'a plain item', checkbox: ['apple'], expected: ['banana'] },
      { name: 'a checkbox item', checkbox: ['banana'], expected: ['cherry', 'banana'] },
    ])(
      'selects $name with Space as its row did, with checkboxes on some rows',
      async ({ checkbox, expected }) => {
        const onSelectedValueChange = vi.fn();
        const view = await renderScrolledAway('banana', {
          checkbox,
          multiple: 'opt-in',
          defaultSelectedValue: ['cherry'],
          onSelectedValueChange,
        });

        fireEvent.keyDown(view.getRoot(), { key: ' ' });

        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
        expect(onSelectedValueChange.mock.lastCall![0]).toEqual(expected);
      },
    );

    it.each([
      {
        name: 'Space toggles it with `multiple`',
        multiple: true,
        modifiers: {},
        expected: ['apple', 'cherry'],
      },
      {
        name: 'Ctrl+Space toggles it with `multiple="opt-in"`',
        multiple: 'opt-in' as const,
        modifiers: { ctrlKey: true },
        expected: ['apple', 'cherry'],
      },
      {
        name: 'Shift+Space selects the range up to it',
        multiple: true,
        modifiers: { shiftKey: true },
        expected: ['apple', 'banana', 'cherry'],
      },
    ])(
      'presses the item with the modifiers held: $name',
      async ({ multiple, modifiers, expected }) => {
        const onSelectedValueChange = vi.fn();
        const view = await renderScrolledAway('cherry', {
          multiple,
          defaultSelectedValue: ['apple'],
          onSelectedValueChange,
        });

        fireEvent.keyDown(view.getRoot(), { key: ' ', ...modifiers });

        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
        expect(onSelectedValueChange.mock.lastCall![0]).toEqual(expected);
      },
    );

    it.skipIf(!controls)(
      'does not follow the link with Enter when focus leaves before its row renders',
      async () => {
        const onLinkClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
        const view = await renderScrolledAway('banana', {
          ...withLinks(onLinkClick),
          autoScroll: false,
        });

        fireEvent.keyDown(view.getRoot(), { key: 'Enter' });
        expect(view.getRoot()).toHaveFocus();
        act(() => getButton('After').focus());
        await view.scrollTo(0);

        expect(getButton('After')).toHaveFocus();
        expect(onLinkClick).not.toHaveBeenCalled();
      },
    );

    it.skipIf(!controls)(
      'does not follow the link with Enter when another key is pressed before its row renders',
      async () => {
        const onLinkClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
        const view = await renderScrolledAway('banana', {
          ...withLinks(onLinkClick),
          autoScroll: false,
        });

        fireEvent.keyDown(view.getRoot(), { key: 'Enter' });
        fireEvent.keyDown(view.getRoot(), { key: 'Shift' });
        await view.scrollTo(0);

        expect(view.getItemRoot('banana')).toHaveFocus();
        expect(onLinkClick).not.toHaveBeenCalled();
      },
    );

    it.skipIf(!controls)(
      'follows the link of a row that cannot be selected with Enter once it renders again',
      async () => {
        const onLinkClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
        const view = await renderScrolledAway('banana', withLinks(onLinkClick));

        fireEvent.keyDown(view.getRoot(), { key: 'Enter', ctrlKey: true });

        expect(view.getItemRoot('banana')).toHaveFocus();
        expect(onLinkClick).toHaveBeenCalledTimes(1);
        expect(onLinkClick.mock.lastCall![0].ctrlKey).toBe(true);
      },
    );

    it('puts focus back on the control that had it once the row renders again', async () => {
      const view = await renderWindowedTree({ renderControls: renderRowEditButton });
      act(() => getButton('Edit Banana').focus());
      expect(getButton('Edit Banana')).toHaveFocus();

      await view.scrollTo(5);
      expect(view.getRoot()).toHaveFocus();
      expect(view.getAllTreeItemIds()).not.toContain('banana');

      await view.scrollTo(0);
      expect(getButton('Edit Banana')).toHaveFocus();
    });

    it.skipIf(!controls)(
      'puts focus back on an element of a cell that is not its control once the row renders again',
      async () => {
        const view = await renderWindowedTree({ renderControls: renderClearableFieldControl });
        act(() => getButton('Clear Banana').focus());
        expect(getButton('Clear Banana')).toHaveFocus();

        await view.scrollTo(5);
        expect(view.getRoot()).toHaveFocus();
        expect(view.getAllTreeItemIds()).not.toContain('banana');

        await view.scrollTo(0);
        expect(getButton('Clear Banana')).toHaveFocus();
      },
    );

    it.skipIf(!controls)(
      'puts focus back in the same cell once the row renders again with other content before it',
      async () => {
        function renderCells(item: Tree.DefaultItem, badge: boolean) {
          return (
            <React.Fragment>
              {badge && <span>New</span>}
              {renderEditControl(item)}
              <Tree.Action>
                <button type="button">Delete {item.label}</button>
              </Tree.Action>
            </React.Fragment>
          );
        }
        const view = await renderWindowedTree({
          renderControls: (item) => renderCells(item, false),
        });
        act(() => getButton('Delete Banana').focus());
        await view.scrollTo(5);
        expect(view.getRoot()).toHaveFocus();

        await view.setProps({
          renderControls: (item: Tree.DefaultItem) => renderCells(item, true),
        });
        await view.scrollTo(0);

        expect(getButton('Delete Banana')).toHaveFocus();
      },
    );

    it('puts focus back on the control that had it once the row renders again after a focusItem() call that waits for the parent', async () => {
      const view = await renderWindowedTree({
        renderControls: renderRowEditButton,
        defaultItems: withChild('lemon'),
        expandedValue: [],
        onExpandedValueChange: () => {},
      });
      act(() => getButton('Edit Banana').focus());
      await view.scrollTo(5);
      expect(view.getRoot()).toHaveFocus();

      // The parent doesn't pass the expansion back, so the item stays hidden.
      act(() => {
        view.actions.setItemExpansion('lemon', true);
        view.actions.focusItem('lemon-seed');
      });
      await view.scrollTo(0);

      expect(getButton('Edit Banana')).toHaveFocus();
    });

    it('moves focus to the next item when the item is removed', async () => {
      const view = await renderScrolledAway('banana');

      await act(async () => {
        await view.actions.applyTransaction((transaction) => transaction.remove('banana'));
      });
      await act(async () => {
        await waitSingleFrame();
      });

      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'cherry',
        expect.objectContaining({ index: 1 }),
      ]);
      expect(view.getItemRoot('cherry')).toHaveFocus();
    });
  });

  it('moves focus to the next item when the focused row is removed', async () => {
    const view = await renderWindowedTree();
    act(() => view.getItemRoot('banana').focus());

    await act(async () => {
      await view.actions.applyTransaction((transaction) => transaction.remove('banana'));
    });
    await act(async () => {
      await waitSingleFrame();
    });

    expect(view.getItemRoot('cherry')).toHaveFocus();
  });

  describe.each([
    {
      name: 'that never rendered',
      itemValue: 'date',
      // The window that renders the row.
      start: 1,
      render: (props: React.ComponentProps<typeof WindowedTree>) => renderHoldingTree(props),
    },
    {
      name: 'scrolled out of view',
      itemValue: 'banana',
      start: 0,
      // The window doesn't follow the item, so the list keeps holding focus.
      render: (props: React.ComponentProps<typeof WindowedTree>) =>
        renderScrolledAway('banana', { autoScroll: false, ...props }),
    },
  ])(
    'keys pressed while the list holds focus for an item $name',
    ({ itemValue, start, render }) => {
      it.each([
        { name: 'Space', key: ' ' },
        { name: 'Enter', key: 'Enter' },
      ])('select it with $name right away, without the onClick of its row', async ({ key }) => {
        const onItemClick = vi.fn();
        const onSelectedValueChange = vi.fn();
        const view = await render({ onItemClick, onSelectedValueChange });

        fireEvent.keyDown(view.getRoot(), { key });

        expect(view.getRoot()).toHaveFocus();
        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
        expect(onSelectedValueChange.mock.lastCall![0]).toBe(itemValue);
        await view.scrollTo(start);
        expect(view.getItemRoot(itemValue)).toHaveFocus();
        expect(onItemClick).not.toHaveBeenCalled();
        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
      });

      it.each([
        { name: 'expand', expanded: false },
        { name: 'collapse', expanded: true },
      ])('$name it with Enter right away', async ({ expanded }) => {
        const onExpandedValueChange = vi.fn();
        const onSelectedValueChange = vi.fn();
        const view = await render({
          defaultItems: withChild(itemValue),
          defaultExpandedValue: expanded ? [itemValue] : [],
          onExpandedValueChange,
          onSelectedValueChange,
        });

        fireEvent.keyDown(view.getRoot(), { key: 'Enter' });

        expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
        expect(onExpandedValueChange.mock.lastCall![0]).toEqual(expanded ? [] : [itemValue]);
        expect(onSelectedValueChange).not.toHaveBeenCalled();
      });

      it.each([
        { name: 'Space', key: ' ' },
        { name: 'Enter', key: 'Enter' },
      ])('report it again once $name selected it', async ({ key }) => {
        const view = await render({});

        fireEvent.keyDown(view.getRoot(), { key });

        expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
        expect(view.onItemHighlighted.mock.lastCall).toEqual([
          itemValue,
          expect.objectContaining({
            reason: 'keyboard',
            index: ITEMS.findIndex((item) => item.value === itemValue),
          }),
        ]);
      });

      it.each([
        { name: 'Enter', key: 'Enter', expanded: false },
        { name: 'Arrow Right', key: 'ArrowRight', expanded: false },
        { name: 'Arrow Left', key: 'ArrowLeft', expanded: true },
        { name: '*', key: '*', expanded: false },
      ])('report it again once $name expanded or collapsed it', async ({ key, expanded }) => {
        const onExpandedValueChange = vi.fn();
        const view = await render({
          defaultItems: withChild(itemValue),
          defaultExpandedValue: expanded ? [itemValue] : [],
          onExpandedValueChange,
        });

        fireEvent.keyDown(view.getRoot(), { key });

        expect(onExpandedValueChange).toHaveBeenCalledTimes(1);
        expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
        expect(view.onItemHighlighted.mock.lastCall).toEqual([
          itemValue,
          expect.objectContaining({
            reason: 'keyboard',
            index: ITEMS.findIndex((item) => item.value === itemValue),
          }),
        ]);
      });

      it('press it once while Space is held down', async () => {
        const onSelectedValueChange = vi.fn();
        const view = await render({ multiple: true, onSelectedValueChange });

        fireEvent.keyDown(view.getRoot(), { key: ' ' });
        fireEvent.keyDown(view.getRoot(), { key: ' ', repeat: true });

        expect(onSelectedValueChange).toHaveBeenCalledTimes(1);
        expect(onSelectedValueChange.mock.lastCall![0]).toEqual([itemValue]);
      });

      it('do nothing when a keydown handler on the list calls preventBaseUIHandler()', async () => {
        const onSelectedValueChange = vi.fn();
        const view = await render({
          onSelectedValueChange,
          onListKeyDown: (event) => {
            if (event.key === ' ') {
              event.preventBaseUIHandler();
            }
          },
        });

        fireEvent.keyDown(view.getRoot(), { key: ' ' });

        expect(onSelectedValueChange).not.toHaveBeenCalled();
      });

      it.skipIf(!controls)(
        'move focus to the first cell of its row with Arrow Right once the row renders',
        async () => {
          const view = await render({ renderControls: renderEditControl });

          fireEvent.keyDown(view.getRoot(), { key: 'ArrowRight' });
          expect(view.onItemHighlighted.mock.lastCall).toEqual([
            itemValue,
            expect.objectContaining({ reason: 'keyboard' }),
          ]);
          await view.scrollTo(start);

          const label = ITEMS.find((item) => item.value === itemValue)!.label;
          expect(screen.getByRole('rowheader', { name: label })).toHaveFocus();
        },
      );
    },
  );

  describe('a key acting on an item whose row scrolled out of view', () => {
    it.each([
      { name: 'Space selects', key: ' ', state: { 'aria-selected': 'true' } },
      { name: 'Enter expands', key: 'Enter', state: { 'aria-expanded': 'true' } },
    ])(
      'brings its row back into view when $name it, where the row takes focus',
      async ({ key, state }) => {
        const view = await renderScrolledAway('banana', { defaultItems: withChild('banana') });

        fireEvent.keyDown(view.getRoot(), { key });

        const row = view.getItemRoot('banana');
        expect(row).toHaveFocus();
        const [attribute, value] = Object.entries(state)[0];
        expect(row).toHaveAttribute(attribute, value);
      },
    );

    it('reports the index the item moved to when * expanded an item above it', async () => {
      const onExpandedValueChange = vi.fn();
      const view = await renderScrolledAway('banana', {
        defaultItems: withChild('apple'),
        onExpandedValueChange,
      });

      fireEvent.keyDown(view.getRoot(), { key: '*' });

      expect(onExpandedValueChange.mock.lastCall![0]).toEqual(['apple']);
      expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'banana',
        expect.objectContaining({ reason: 'keyboard', index: 2 }),
      ]);
      expect(view.getItemRoot('banana')).toHaveFocus();
    });
  });

  describe('pressing the list outside the rows', () => {
    it('leaves focus on the list, from where keys start at the tab stop', async () => {
      const view = await renderWindowedTree({ initialStart: 5 });

      await view.user.click(view.getRoot());

      expect(view.getRoot()).toHaveFocus();
      expect(view.onItemHighlighted).not.toHaveBeenCalled();
      expect(view.getAllTreeItemIds()).toEqual(['fig', 'grape', 'honeydew']);

      fireEvent.keyDown(view.getRoot(), { key: 'ArrowDown' });

      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'banana',
        expect.objectContaining({ reason: 'keyboard', index: 1 }),
      ]);
    });

    it.skipIf(!controls)('follows the link of the item with the tab stop with Enter', async () => {
      const onLinkClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
      const view = await renderWindowedTree(withLinks(onLinkClick));

      await view.user.click(view.getRoot());
      expect(view.getRoot()).toHaveFocus();

      fireEvent.keyDown(view.getRoot(), { key: 'Enter', shiftKey: true });

      expect(onLinkClick).toHaveBeenCalledTimes(1);
      expect(onLinkClick.mock.lastCall![0].shiftKey).toBe(true);
    });

    it('puts focus back in the highlighted row', async () => {
      const view = await renderWindowedTree();
      act(() => view.getItemRoot('banana').focus());
      view.onItemHighlighted.mockClear();

      await view.user.click(view.getRoot());

      expect(view.getItemRoot('banana')).toHaveFocus();
      expect(view.onItemHighlighted).not.toHaveBeenCalled();
    });
  });

  describe('tab stop', () => {
    it('makes the list tabbable while the row with the tab stop is not rendered', async () => {
      const view = await renderWindowedTree({ initialStart: 5 });
      expect(view.getRoot()).toHaveAttribute('tabindex', '0');
      act(() => getButton('Before').focus());

      await view.user.keyboard('{Tab}');

      expect(view.getItemRoot('apple')).toHaveFocus();
      expect(view.onItemHighlighted.mock.lastCall).toEqual([
        'apple',
        expect.objectContaining({ reason: 'none', index: 0 }),
      ]);
      expect(view.getRoot()).toHaveAttribute('tabindex', '-1');
    });

    it('leaves the list out of the tab order while the row with the tab stop is rendered', async () => {
      const view = await renderWindowedTree();
      expect(view.getRoot()).toHaveAttribute('tabindex', '-1');
      act(() => getButton('Before').focus());

      await view.user.keyboard('{Tab}');

      expect(view.getItemRoot('apple')).toHaveFocus();
    });
  });

  it.each([
    { name: 'a row', holding: false },
    { name: 'the list holding it', holding: true },
  ])('reports -1 as the index when focus leaves $name', async ({ holding }) => {
    const view = holding ? await renderHoldingTree() : await renderWindowedTree();
    if (!holding) {
      act(() => view.getItemRoot('cherry').focus());
      view.onItemHighlighted.mockClear();
    }

    act(() => getButton('After').focus());

    expect(view.onItemHighlighted).toHaveBeenCalledTimes(1);
    expect(view.onItemHighlighted.mock.lastCall).toEqual([
      undefined,
      expect.objectContaining({ reason: 'none', index: -1 }),
    ]);
  });

  describe('useVisibleItems', () => {
    function VisibleItems(props: { onItems: (items: Tree.DefaultItem[]) => void }) {
      const { onItems } = props;
      const visibleItems = Tree.useVisibleItems<Tree.DefaultItem>();
      React.useEffect(() => {
        onItems(visibleItems);
      }, [visibleItems, onItems]);
      return visibleItems.map((item) => (
        <parts.Item key={item.value} value={item.value}>
          {item.label}
        </parts.Item>
      ));
    }

    async function renderVisibleItems() {
      const actionsRef = React.createRef<Tree.Root.Actions>();
      const onItemHighlighted = vi.fn();
      const results: Tree.DefaultItem[][] = [];
      const onItems = (items: Tree.DefaultItem[]) => results.push(items);
      const view = await renderElement(
        <Tree.FilterProvider value="">
          <parts.Root
            defaultItems={NESTED_ITEMS}
            actionsRef={actionsRef}
            onItemHighlighted={onItemHighlighted}
          >
            <parts.List>
              <VisibleItems onItems={onItems} />
            </parts.List>
          </parts.Root>
        </Tree.FilterProvider>,
      );
      return {
        ...view,
        actions: actionsRef.current!,
        onItemHighlighted,
        results,
        getVisibleItemIds: () => results.at(-1)!.map((item) => item.value),
      };
    }

    it('returns the items in view, in order, as items expand and collapse', async () => {
      const view = await renderVisibleItems();
      expect(view.getVisibleItemIds()).toEqual(['fruits', 'bread']);

      act(() => view.actions.setItemExpansion('fruits', true));
      expect(view.getVisibleItemIds()).toEqual(['fruits', 'apple', 'banana', 'bread']);

      act(() => view.actions.setItemExpansion('fruits', false));
      expect(view.getVisibleItemIds()).toEqual(['fruits', 'bread']);
    });

    it('leaves out the items that the filter hides', async () => {
      const view = await renderVisibleItems();

      await view.setProps({ value: 'ban' });

      expect(view.getVisibleItemIds()).toEqual(['fruits', 'banana']);
    });

    it.each([
      { name: 'unfiltered', query: '', expectedIndex: 2 },
      { name: 'filtered', query: 'ban', expectedIndex: 1 },
    ])(
      'gives an item the index that onItemHighlighted reports when $name',
      async ({ query, expectedIndex }) => {
        const view = await renderVisibleItems();
        act(() => view.actions.setItemExpansion('fruits', true));
        await view.setProps({ value: query });

        act(() => view.getItemRoot('banana').focus());

        expect(view.getVisibleItemIds().indexOf('banana')).toBe(expectedIndex);
        expect(view.onItemHighlighted.mock.lastCall).toEqual([
          'banana',
          expect.objectContaining({ index: expectedIndex }),
        ]);
      },
    );

    it('keeps the same array while the items in view do not change', async () => {
      const view = await renderVisibleItems();
      const count = view.results.length;

      act(() => view.actions.setItemSelection('bread', true));
      act(() => view.getItemRoot('bread').focus());

      expect(view.isItemSelected('bread')).toBe(true);
      expect(view.results).toHaveLength(count);
    });
  });
});
