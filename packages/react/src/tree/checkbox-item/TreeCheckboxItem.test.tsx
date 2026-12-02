import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { Tree } from '..';

const items: Tree.DefaultItem[] = [
  { id: 'documents', label: 'Documents', children: [{ id: 'resume', label: 'Resume' }] },
  { id: 'music', label: 'Music' },
];

describe('<Tree.CheckboxItem />', () => {
  const { render } = createRenderer();

  it('passes its checked state to its state callbacks and data attributes', async () => {
    const states: Tree.CheckboxItem.State[] = [];
    await render(
      <Tree.Root
        items={items}
        multiple="opt-in"
        defaultSelectedItems={['resume']}
        defaultExpandedItems={['documents']}
        checkboxSelectionPropagation={{ parents: false, descendants: false }}
      >
        <Tree.List>
          {(item) => (
            <Tree.CheckboxItem
              itemId={item.id}
              data-testid={item.id}
              className={(state) => {
                if (state.itemId === 'documents') {
                  states.push(state);
                }
                return undefined;
              }}
            >
              {item.label}
            </Tree.CheckboxItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(states.at(-1)).toMatchObject({ checked: false, indeterminate: true });
    expect(screen.getByTestId('documents')).toHaveAttribute('data-indeterminate');
    expect(screen.getByTestId('documents')).not.toHaveAttribute('data-unchecked');
    expect(screen.getByTestId('resume')).toHaveAttribute('data-checked');
    expect(screen.getByTestId('music')).toHaveAttribute('data-unchecked');
  });

  it('checks its descendants on a Ctrl click, like on a plain click', async () => {
    await render(
      <Tree.Root items={items} multiple="opt-in" defaultExpandedItems={['documents']}>
        <Tree.List>
          {(item) => (
            <Tree.CheckboxItem itemId={item.id} data-testid={item.id}>
              {item.label}
            </Tree.CheckboxItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    fireEvent.click(screen.getByTestId('documents'), { ctrlKey: true });

    expect(screen.getByTestId('documents')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('resume')).toHaveAttribute('aria-checked', 'true');
  });
  it.each([
    { name: 'Space', key: ' ' },
    { name: 'Enter', key: 'Enter' },
  ])('checks its parent on $name, like on a click', async ({ key }) => {
    const onSelectedItemsChange = vi.fn();
    await render(
      <Tree.Root
        items={items}
        multiple="opt-in"
        defaultExpandedItems={['documents']}
        onSelectedItemsChange={onSelectedItemsChange}
      >
        <Tree.List>
          {(item) => (
            <Tree.CheckboxItem itemId={item.id} data-testid={item.id}>
              {item.label}
            </Tree.CheckboxItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    act(() => screen.getByTestId('resume').focus());

    fireEvent.keyDown(screen.getByTestId('resume'), { key });

    expect(onSelectedItemsChange.mock.calls.at(-1)![0]).toEqual(['resume', 'documents']);
  });

  it('keeps the selection when the arrow keys move focus to it with multiple="opt-in"', async () => {
    const onSelectedItemsChange = vi.fn();
    await render(
      <Tree.Root
        items={items}
        multiple="opt-in"
        defaultSelectedItems={['documents']}
        onSelectedItemsChange={onSelectedItemsChange}
      >
        <Tree.List>
          {(item) => (
            <Tree.CheckboxItem itemId={item.id} data-testid={item.id}>
              {item.label}
            </Tree.CheckboxItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );
    act(() => screen.getByTestId('documents').focus());

    fireEvent.keyDown(screen.getByTestId('documents'), { key: 'ArrowDown' });
    expect(screen.getByTestId('music')).toHaveFocus();
    expect(onSelectedItemsChange).not.toHaveBeenCalled();
  });

  it('reports its selection with aria-checked instead of aria-selected', async () => {
    await render(
      <Tree.Root items={items} defaultSelectedItems="music">
        <Tree.List>
          {(item) => (
            <Tree.CheckboxItem itemId={item.id} data-testid={item.id}>
              {item.label}
            </Tree.CheckboxItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByTestId('music')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('documents')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('music')).not.toHaveAttribute('aria-selected');
    expect(screen.getByTestId('documents')).not.toHaveAttribute('aria-selected');
  });

  it('leaves aria-checked off when its item cannot be selected', async () => {
    const collection = Tree.createItems(items, {
      getId: (item) => item.id,
      getLabel: (item) => item.label,
      getChildren: (item) => item.children,
      isSelectionDisabled: (item) => item.children != null,
    });
    await render(
      <Tree.Root items={collection} defaultExpandedItems={['documents']}>
        <Tree.List>
          {(item: Tree.DefaultItem) => (
            <Tree.CheckboxItem itemId={item.id} data-testid={item.id}>
              {item.label}
            </Tree.CheckboxItem>
          )}
        </Tree.List>
      </Tree.Root>,
    );

    expect(screen.getByTestId('documents')).not.toHaveAttribute('aria-checked');
    expect(screen.getByTestId('resume')).toHaveAttribute('aria-checked', 'false');
  });

  it('throws in a Tree.Root wrapped in Tree.ControlProvider', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(
      render(
        <Tree.ControlProvider>
          <Tree.Root items={[{ id: 'a', label: 'A' }]}>
            <Tree.List>
              {(item) => <Tree.CheckboxItem itemId={item.id}>{item.label}</Tree.CheckboxItem>}
            </Tree.List>
          </Tree.Root>
        </Tree.ControlProvider>,
      ),
    ).rejects.toThrow(
      /<Tree\.CheckboxItem> cannot be placed in a <Tree\.Root> wrapped in <Tree\.ControlProvider>.*<Tree\.RowCheckbox>/,
    );
  });
});
