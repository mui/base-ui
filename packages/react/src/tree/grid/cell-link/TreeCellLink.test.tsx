import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '../..';

const items: Tree.DefaultItem[] = [
  { id: 'docs', label: 'Docs', children: [{ id: 'intro', label: 'Intro' }] },
  { id: 'about', label: 'About' },
];

const unselectableItems = Tree.createItems(items, {
  getId: (item) => item.id,
  getLabel: (item) => item.label,
  getChildren: (item) => item.children,
  isSelectionDisabled: () => true,
});

function Example(props: {
  items?: Tree.DefaultItem[] | Tree.ItemCollection<Tree.DefaultItem> | undefined;
  current?: string | undefined;
  onNavigate?: ((itemId: Tree.ItemId) => void) | undefined;
  root?:
    | {
        disabled?: boolean;
        itemFocusableWhenDisabled?: boolean;
      }
    | undefined;
}) {
  const { items: treeItems = items, current, onNavigate, root } = props;
  return (
    <Tree.ControlProvider>
      <Tree.Root items={treeItems} defaultExpandedItems={['docs']} {...root}>
        <Tree.List aria-label="Pages">
          {(item) => (
            <Tree.Item itemId={item.id} data-testid={item.id}>
              <Tree.Cell>
                <Tree.CellLink
                  href={`#${item.id}`}
                  active={item.id === current}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate?.(item.id);
                  }}
                  onAuxClick={() => onNavigate?.(item.id)}
                >
                  {item.label}
                </Tree.CellLink>
              </Tree.Cell>
            </Tree.Item>
          )}
        </Tree.List>
      </Tree.Root>
    </Tree.ControlProvider>
  );
}

describe('<Tree.CellLink />', () => {
  const { render } = createRenderer();

  it('marks the active link and its item as the current page', async () => {
    const { setProps } = await render(<Example current="about" />);
    const link = screen.getByRole('link', { name: 'About' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAttribute('data-active', '');
    expect(screen.getByTestId('about')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('intro')).not.toHaveAttribute('aria-current');

    await setProps({ current: 'intro' });
    expect(screen.getByTestId('about')).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'About' })).not.toHaveAttribute('data-active');
    expect(screen.getByTestId('intro')).toHaveAttribute('aria-current', 'page');
  });

  it('gives the tab stop to the current page when no item is selected', async () => {
    const { setProps } = await render(<Example current="intro" />);
    expect(screen.getByTestId('intro')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('docs')).toHaveAttribute('tabindex', '-1');

    await setProps({ current: 'about' });
    expect(screen.getByTestId('about')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('intro')).toHaveAttribute('tabindex', '-1');
  });

  it('selects the item on Enter instead of following its link', async () => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} />);
    const row = screen.getByTestId('about');
    act(() => row.focus());
    expect(row).toHaveAttribute('aria-selected', 'false');
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(row).toHaveAttribute('aria-selected', 'true');
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('follows the link on Enter when the item cannot be selected', async () => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} items={unselectableItems} />);
    const row = screen.getByTestId('about');
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onNavigate).toHaveBeenCalledWith('about');
  });

  it.each([
    { name: 'Ctrl', modifier: 'ctrlKey' },
    { name: 'Cmd', modifier: 'metaKey' },
    { name: 'Shift', modifier: 'shiftKey' },
  ] as const)(
    'follows the link with $name held on $name+Enter when the item cannot be selected',
    async ({ modifier }) => {
      const handleClick = vi.fn();
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={unselectableItems}>
            <Tree.List aria-label="Pages">
              {(item) => (
                <Tree.Item itemId={item.id} data-testid={item.id}>
                  <Tree.Cell>
                    <Tree.CellLink
                      href={`#${item.id}`}
                      onClick={(event) => {
                        event.preventDefault();
                        handleClick(event[modifier]);
                      }}
                    >
                      {item.label}
                    </Tree.CellLink>
                  </Tree.Cell>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );
      const row = screen.getByTestId('about');
      act(() => row.focus());

      fireEvent.keyDown(row, { key: 'Enter', [modifier]: true });

      expect(handleClick).toHaveBeenCalledTimes(1);
      expect(handleClick).toHaveBeenCalledWith(true);
    },
  );

  it('does not follow the link of a disabled item on Enter', async () => {
    await render(
      <Example
        items={[
          { id: 'docs', label: 'Docs' },
          { id: 'about', label: 'About', disabled: true },
        ]}
      />,
    );
    const row = screen.getByTestId('about');
    // The disabled link ignores its own `onClick`, so listen for the click itself.
    const onLinkClick = vi.fn();
    screen.getByRole('link', { name: 'About' }).addEventListener('click', onLinkClick);
    act(() => row.focus());
    expect(row).toHaveFocus();
    fireEvent.keyDown(row, { key: 'Enter' });
    expect(onLinkClick).not.toHaveBeenCalled();
  });

  it.each([{ modifier: 'ctrlKey' }, { modifier: 'metaKey' }, { modifier: 'shiftKey' }] as const)(
    'leaves a press with $modifier on the link to the browser',
    async ({ modifier }) => {
      const onSelectedItemsChange = vi.fn();
      await render(
        <Tree.ControlProvider>
          <Tree.Root items={items} multiple onSelectedItemsChange={onSelectedItemsChange}>
            <Tree.List aria-label="Pages">
              {(item) => (
                <Tree.Item itemId={item.id}>
                  <Tree.Cell>
                    <Tree.CellLink href={`#${item.id}`}>{item.label}</Tree.CellLink>
                  </Tree.Cell>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      );
      const link = screen.getByRole('link', { name: 'About' });
      // Records whether the tree prevented the click, then keeps the page from navigating.
      const onClickReachedDocument = vi.fn();
      const doc = link.ownerDocument;
      function handleClick(event: MouseEvent) {
        onClickReachedDocument(event.defaultPrevented);
        event.preventDefault();
      }
      doc.addEventListener('click', handleClick);
      try {
        expect(fireEvent.mouseDown(link, { [modifier]: true })).toBe(true);
        fireEvent.click(link, { [modifier]: true });
      } finally {
        doc.removeEventListener('click', handleClick);
      }

      expect(onClickReachedDocument).toHaveBeenCalledWith(false);
      expect(onSelectedItemsChange).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['tree', { root: { disabled: true } }],
    [
      'ancestor',
      {
        items: [
          {
            id: 'docs',
            label: 'Docs',
            disabled: true,
            children: [{ id: 'intro', label: 'Intro' }],
          },
        ],
      },
    ],
  ])('does not follow the link when its %s is disabled', async (_, props) => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} {...props} />);
    const link = screen.getByRole('link', { name: 'Intro' });
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(link).toHaveAttribute('data-disabled', '');

    const click = fireEvent.click(link);
    expect(click).toBe(false);
    const auxClick = fireEvent(
      link,
      new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }),
    );
    expect(auxClick).toBe(false);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'stays focusable', itemFocusableWhenDisabled: true, focused: true },
    { name: 'cannot be focused', itemFocusableWhenDisabled: false, focused: false },
  ])(
    'lets a press focus the link of a disabled item only when the item $name',
    async ({ itemFocusableWhenDisabled, focused }) => {
      const { user } = await render(
        <Example
          items={[
            { id: 'docs', label: 'Docs' },
            { id: 'about', label: 'About', disabled: true },
          ]}
          root={{ itemFocusableWhenDisabled }}
        />,
      );
      const link = screen.getByRole('link', { name: 'About' });
      expect(link).not.toHaveFocus();

      await user.click(link);
      expect(link.ownerDocument.activeElement === link).toBe(focused);
    },
  );

  it('keeps Enter for expansion and selection', async () => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} />);
    const folder = screen.getByTestId('docs');
    act(() => folder.focus());
    fireEvent.keyDown(folder, { key: 'Enter' });
    expect(folder).toHaveAttribute('aria-expanded', 'false');

    const leaf = screen.getByTestId('about');
    act(() => leaf.focus());
    fireEvent.keyDown(leaf, { key: 'Enter' });
    expect(leaf).toHaveAttribute('aria-selected', 'true');
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
