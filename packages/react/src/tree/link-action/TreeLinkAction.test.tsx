import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

const items: Tree.DefaultItem[] = [
  { value: 'docs', label: 'Docs', children: [{ value: 'intro', label: 'Intro' }] },
  { value: 'about', label: 'About' },
];

const unselectableItems = Tree.createItems(items, {
  getValue: (item) => item.value,
  getLabel: (item) => item.label,
  getChildren: (item) => item.children,
  isSelectionDisabled: () => true,
});

function Example(props: {
  items?: Tree.DefaultItem[] | Tree.ItemCollection<Tree.DefaultItem> | undefined;
  current?: string | undefined;
  onNavigate?: ((itemValue: Tree.ItemValue, event: React.MouseEvent) => void) | undefined;
  /** Renders an Add button in a cell after the summary of each row. */
  controls?: boolean | undefined;
  root?:
    | {
        disabled?: boolean;
        itemFocusableWhenDisabled?: boolean;
      }
    | undefined;
}) {
  const { items: treeItems = items, current, onNavigate, controls = false, root } = props;
  return (
    <React.Fragment>
      <button type="button">Before</button>
      <Tree.ActionProvider>
        <Tree.Root items={treeItems} defaultExpandedValue={['docs']} {...root}>
          <Tree.List aria-label="Pages">
            {(item) => (
              <Tree.Item value={item.value} data-testid={item.value}>
                <Tree.Summary>
                  <Tree.LinkAction
                    href={`#${item.value}`}
                    active={item.value === current}
                    onClick={(event) => {
                      event.preventDefault();
                      onNavigate?.(item.value, event);
                    }}
                    onAuxClick={(event) => onNavigate?.(item.value, event)}
                  >
                    {item.label}
                  </Tree.LinkAction>
                </Tree.Summary>
                {controls ? (
                  <Tree.Action>
                    <button type="button">Add to {item.label}</button>
                  </Tree.Action>
                ) : null}
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>
      <button type="button">After</button>
    </React.Fragment>
  );
}

describe('<Tree.LinkAction />', () => {
  const { render, renderToString } = createRenderer();

  it('marks the active link as the current page, and not its item', async () => {
    const { setProps } = await render(<Example current="about" />);
    const link = screen.getByRole('link', { name: 'About' });
    expect(link).toHaveAttribute('aria-current', 'page');
    expect(link).toHaveAttribute('data-active', '');
    // Screen readers would announce it again on each control of the row.
    expect(screen.getByTestId('about')).not.toHaveAttribute('aria-current');

    await setProps({ current: 'intro' });
    expect(link).not.toHaveAttribute('aria-current');
    expect(link).not.toHaveAttribute('data-active');
    expect(screen.getByRole('link', { name: 'Intro' })).toHaveAttribute('aria-current', 'page');
  });

  it('marks the active link as the current page in the server-rendered HTML', async () => {
    await renderToString(<Example current="about" />);
    expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Docs' })).not.toHaveAttribute('aria-current');
  });

  it('gives the tab stop to the current page when no item is selected', async () => {
    const { setProps } = await render(<Example current="intro" />);
    expect(screen.getByTestId('intro')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('docs')).toHaveAttribute('tabindex', '-1');

    await setProps({ current: 'about' });
    expect(screen.getByTestId('about')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('intro')).toHaveAttribute('tabindex', '-1');
  });

  it('walks the link and the controls of the row with the tab stop with Tab and back with Shift+Tab, past the other rows', async () => {
    const { user } = await render(<Example controls current="intro" />);
    const before = screen.getByRole('button', { name: 'Before' });
    const after = screen.getByRole('button', { name: 'After' });
    act(() => before.focus());

    await user.tab();
    expect(screen.getByTestId('intro')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Intro' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Add to Intro' })).toHaveFocus();
    await user.tab();
    expect(after).toHaveFocus();

    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Add to Intro' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('link', { name: 'Intro' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByTestId('intro')).toHaveFocus();
    await user.tab({ shift: true });
    expect(before).toHaveFocus();
  });

  it('moves through the link, then the controls, with the arrow keys', async () => {
    await render(<Example controls />);
    const row = screen.getByTestId('about');
    const link = screen.getByRole('link', { name: 'About' });
    act(() => row.focus());

    fireEvent.keyDown(row, { key: 'ArrowRight' });
    expect(link).toHaveFocus();
    fireEvent.keyDown(link, { key: 'ArrowRight' });
    const add = screen.getByRole('button', { name: 'Add to About' });
    expect(add).toHaveFocus();
    fireEvent.keyDown(add, { key: 'ArrowLeft' });
    expect(link).toHaveFocus();
    fireEvent.keyDown(link, { key: 'ArrowLeft' });
    expect(row).toHaveFocus();
  });

  it('stops at the summary while its link has no URL', async () => {
    await render(
      <Tree.ActionProvider>
        <Tree.Root items={items}>
          <Tree.List aria-label="Pages">
            {(item) => (
              <Tree.Item value={item.value} data-testid={item.value}>
                <Tree.Summary data-testid={`${item.value}-summary`}>
                  <Tree.LinkAction>{item.label}</Tree.LinkAction>
                </Tree.Summary>
                <Tree.Action>
                  <button type="button">Add to {item.label}</button>
                </Tree.Action>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );
    const row = screen.getByTestId('about');
    act(() => row.focus());

    fireEvent.keyDown(row, { key: 'ArrowRight' });
    const summary = screen.getByTestId('about-summary');
    expect(summary).toHaveFocus();
    fireEvent.keyDown(summary, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Add to About' })).toHaveFocus();
  });

  it('moves to the link of the next row with Arrow Down', async () => {
    await render(<Example controls />);
    const link = screen.getByRole('link', { name: 'Intro' });
    act(() => link.focus());

    fireEvent.keyDown(link, { key: 'ArrowDown' });

    expect(screen.getByRole('link', { name: 'About' })).toHaveFocus();
  });

  it('follows the link with Space', async () => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} />);
    const link = screen.getByRole('link', { name: 'About' });
    act(() => link.focus());

    expect(fireEvent.keyDown(link, { key: ' ' })).toBe(false);

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate.mock.lastCall![0]).toBe('about');
    expect(screen.getByTestId('about')).toHaveAttribute('aria-selected', 'false');
  });

  it('follows the link once while Space is held', async () => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} />);
    const link = screen.getByRole('link', { name: 'About' });
    act(() => link.focus());

    fireEvent.keyDown(link, { key: ' ' });
    expect(fireEvent.keyDown(link, { key: ' ', repeat: true })).toBe(false);
    fireEvent.keyDown(link, { key: ' ', repeat: true });

    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it('leaves Enter on the link to the browser', async () => {
    await render(<Example />);
    const row = screen.getByTestId('about');
    const link = screen.getByRole('link', { name: 'About' });
    act(() => link.focus());

    expect(fireEvent.keyDown(link, { key: 'Enter' })).toBe(true);
    expect(row).toHaveAttribute('aria-selected', 'false');
  });

  it('does not follow the link on a Space its keydown handler prevents', async () => {
    const onNavigate = vi.fn();
    await render(
      <Tree.ActionProvider>
        <Tree.Root items={items}>
          <Tree.List aria-label="Pages">
            {(item) => (
              <Tree.Item value={item.value}>
                <Tree.Summary>
                  <Tree.LinkAction
                    href={`#${item.value}`}
                    onClick={(event) => {
                      event.preventDefault();
                      onNavigate(item.value);
                    }}
                    onKeyDown={(event) => event.preventDefault()}
                  >
                    {item.label}
                  </Tree.LinkAction>
                </Tree.Summary>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );
    const link = screen.getByRole('link', { name: 'About' });
    act(() => link.focus());

    fireEvent.keyDown(link, { key: ' ' });
    expect(onNavigate).not.toHaveBeenCalled();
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
    expect(onNavigate).toHaveBeenCalledWith('about', expect.anything());
  });

  it.each([
    { name: 'Ctrl', modifier: 'ctrlKey' },
    { name: 'Cmd', modifier: 'metaKey' },
    { name: 'Shift', modifier: 'shiftKey' },
  ] as const)(
    'follows the link with $name held on $name+Enter when the item cannot be selected',
    async ({ modifier }) => {
      const onNavigate = vi.fn();
      await render(<Example onNavigate={onNavigate} items={unselectableItems} />);
      const row = screen.getByTestId('about');
      act(() => row.focus());

      fireEvent.keyDown(row, { key: 'Enter', [modifier]: true });

      expect(onNavigate).toHaveBeenCalledTimes(1);
      expect(onNavigate.mock.lastCall![1][modifier]).toBe(true);
    },
  );

  it('does not follow the link of a disabled item on Enter', async () => {
    await render(
      <Example
        items={[
          { value: 'docs', label: 'Docs' },
          { value: 'about', label: 'About', disabled: true },
        ]}
        root={{ itemFocusableWhenDisabled: true }}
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

  it('lets the keyboard reach the link of a disabled item without following it', async () => {
    const onNavigate = vi.fn();
    const { user } = await render(
      <Example
        items={[
          { value: 'docs', label: 'Docs' },
          { value: 'about', label: 'About', disabled: true },
        ]}
        onNavigate={onNavigate}
      />,
    );
    const row = screen.getByTestId('about');
    const link = screen.getByRole('link', { name: 'About' });
    // Records whether the tree prevented each click, then keeps the page from navigating.
    const clicks: boolean[] = [];
    const doc = link.ownerDocument;
    function handleClick(event: MouseEvent) {
      clicks.push(event.defaultPrevented);
      event.preventDefault();
    }
    doc.addEventListener('click', handleClick);
    try {
      act(() => row.focus());
      await user.keyboard('{ArrowRight}');
      expect(link).toHaveFocus();

      await user.keyboard('{Enter}');
      await user.keyboard(' ');
    } finally {
      doc.removeEventListener('click', handleClick);
    }

    // Both keys click the link, which the disabled item prevents.
    expect(clicks).toEqual([true, true]);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it.each([{ modifier: 'ctrlKey' }, { modifier: 'metaKey' }, { modifier: 'shiftKey' }] as const)(
    'leaves a press with $modifier on the link to the browser',
    async ({ modifier }) => {
      const onSelectedValueChange = vi.fn();
      await render(
        <Tree.ActionProvider>
          <Tree.Root items={items} multiple onSelectedValueChange={onSelectedValueChange}>
            <Tree.List aria-label="Pages">
              {(item) => (
                <Tree.Item value={item.value}>
                  <Tree.Summary>
                    <Tree.LinkAction href={`#${item.value}`}>{item.label}</Tree.LinkAction>
                  </Tree.Summary>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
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
      expect(onSelectedValueChange).not.toHaveBeenCalled();
    },
  );

  it.each([
    { name: 'tree', props: { root: { disabled: true } } },
    {
      name: 'ancestor',
      props: {
        items: [
          {
            value: 'docs',
            label: 'Docs',
            disabled: true,
            children: [{ value: 'intro', label: 'Intro' }],
          },
        ],
      },
    },
  ])('does not follow the link when its $name is disabled', async ({ props }) => {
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
            { value: 'docs', label: 'Docs' },
            { value: 'about', label: 'About', disabled: true },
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

  it('collapses a folder on Enter instead of following its link', async () => {
    const onNavigate = vi.fn();
    await render(<Example onNavigate={onNavigate} />);
    const folder = screen.getByTestId('docs');
    act(() => folder.focus());
    expect(folder).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(folder, { key: 'Enter' });
    expect(folder).toHaveAttribute('aria-expanded', 'false');
    expect(onNavigate).not.toHaveBeenCalled();
  });

  describe('errors', () => {
    it('throws without Tree.ActionProvider', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const view = render(
        <Tree.Root items={items}>
          <Tree.List>
            {(item) => (
              <Tree.Item value={item.value}>
                <Tree.Summary>
                  <Tree.LinkAction href="#">{item.label}</Tree.LinkAction>
                </Tree.Summary>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>,
      );
      await expect(view).rejects.toThrow(
        /<Tree\.LinkAction> must be placed in a <Tree\.Root> wrapped in <Tree\.ActionProvider>/,
      );
    });

    it('throws outside a Tree.Summary', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const view = render(
        <Tree.ActionProvider>
          <Tree.Root items={items}>
            <Tree.List>
              {(item) => (
                <Tree.Item value={item.value}>
                  <Tree.Summary>{item.label}</Tree.Summary>
                  <Tree.Action>
                    <Tree.LinkAction href="#">Open</Tree.LinkAction>
                  </Tree.Action>
                </Tree.Item>
              )}
            </Tree.List>
          </Tree.Root>
        </Tree.ActionProvider>,
      );
      await expect(view).rejects.toThrow(/<Tree\.LinkAction> must be placed in a <Tree\.Summary>/);
    });
  });

  it('warns when a summary renders several links', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await render(
      <Tree.ActionProvider>
        <Tree.Root items={items}>
          <Tree.List>
            {(item) => (
              <Tree.Item value={item.value}>
                <Tree.Summary>
                  <Tree.LinkAction href={`#${item.value}`}>{item.label}</Tree.LinkAction>
                  {item.value === 'about' ? (
                    <Tree.LinkAction href="#more">More</Tree.LinkAction>
                  ) : null}
                </Tree.Summary>
              </Tree.Item>
            )}
          </Tree.List>
        </Tree.Root>
      </Tree.ActionProvider>,
    );

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('A <Tree.Summary> renders several <Tree.LinkAction> parts.'),
    );
  });
});
