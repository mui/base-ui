import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@mui/internal-test-utils';
import { createRenderer } from '#test-utils';
import { CheckboxGroup } from '../../checkbox-group';
import { Field } from '../../field';
import { TreeGrid } from '..';
import type { TreeDefaultItem } from '../../tree/store/types';
import { FLAT_ITEMS, ITEMS, TestTree } from '../utils/test-utils';
import type { Item } from '../utils/test-utils';

const { render } = createRenderer();

const MUSIC: Item[] = [{ id: 'music', label: 'Music' }];

// Renders a row checkbox alone in each row.
function CheckboxGrid(props: {
  items?: TreeGrid.Root.Props<Item>['items'];
  multiple?: boolean | 'opt-in' | undefined;
  disabled?: boolean | undefined;
  onSelectedItemsChange?: TreeGrid.Root.Props<Item, boolean | 'opt-in'>['onSelectedItemsChange'];
  inputRef?: React.Ref<HTMLInputElement> | undefined;
}) {
  const { items = MUSIC, inputRef, ...rootProps } = props;
  return (
    <TreeGrid.Root items={items} {...rootProps}>
      <TreeGrid.Table aria-label="Files">
        {(item: Item) => (
          <TreeGrid.Row itemId={item.id}>
            <TreeGrid.Cell>
              <TreeGrid.RowCheckbox inputRef={inputRef} />
            </TreeGrid.Cell>
          </TreeGrid.Row>
        )}
      </TreeGrid.Table>
    </TreeGrid.Root>
  );
}

function press(element: HTMLElement, key: string) {
  fireEvent.keyDown(element, { key });
}

describe('<TreeGrid.RowCheckbox />', () => {
  it('passes the selection state of its item, without field state, to its state callbacks', async () => {
    const checkboxStates: TreeGrid.RowCheckbox.State[] = [];
    const indicatorStates: TreeGrid.RowCheckboxIndicator.State[] = [];
    await render(
      <TreeGrid.Root
        items={[{ id: 'a', label: 'A' }]}
        multiple="opt-in"
        defaultSelectedItems={['a']}
      >
        <TreeGrid.Table>
          {(item) => (
            <TreeGrid.Row itemId={item.id}>
              <TreeGrid.Cell>
                <TreeGrid.RowCheckbox
                  className={(state) => {
                    checkboxStates.push(state);
                    return undefined;
                  }}
                >
                  <TreeGrid.RowCheckboxIndicator
                    className={(state) => {
                      indicatorStates.push(state);
                      return undefined;
                    }}
                  />
                </TreeGrid.RowCheckbox>
              </TreeGrid.Cell>
            </TreeGrid.Row>
          )}
        </TreeGrid.Table>
      </TreeGrid.Root>,
    );

    expect(checkboxStates.at(-1)).toEqual({ checked: true, indeterminate: false, disabled: false });
    expect(indicatorStates.at(-1)).toEqual({
      checked: true,
      indeterminate: false,
      disabled: false,
      transitionStatus: undefined,
    });
  });

  it('exposes selection as a real checkbox', async () => {
    await render(<TestTree />);

    const row = screen.getByTestId('row-music');
    const checkbox = screen.getByRole('checkbox', { name: 'Select Music' });
    expect(row).toHaveAttribute('aria-selected', 'false');
    expect(checkbox).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(checkbox);

    expect(row).toHaveAttribute('aria-selected', 'true');
    expect(checkbox).toHaveAttribute('aria-checked', 'true');
  });

  // Collapsed descendants render no input, so a per-row form field could never
  // submit the whole selection.
  it('keeps row checkboxes out of form submission', async () => {
    const inputRef = React.createRef<HTMLInputElement>();
    await render(
      <form data-testid="file-form">
        <CheckboxGrid multiple="opt-in" inputRef={inputRef} />
      </form>,
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Music' }));

    expect(inputRef.current).toBeInstanceOf(HTMLInputElement);
    expect(inputRef.current).not.toHaveAttribute('name');
    expect(inputRef.current!.form).toBe(null);
    expect([...new FormData(screen.getByTestId('file-form') as HTMLFormElement).keys()]).toEqual(
      [],
    );
  });

  it('does not submit an enclosing form on Enter in a row checkbox', async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const { user } = await render(
      <form onSubmit={onSubmit}>
        <CheckboxGrid multiple />
        <button type="submit">Submit</button>
      </form>,
    );
    const checkbox = screen.getByRole('checkbox', { name: 'Select Music' });
    act(() => checkbox.focus());
    expect(checkbox).toHaveFocus();

    await user.keyboard('{Enter}');

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps row checkboxes from registering as the control of an enclosing field', async () => {
    await render(
      <form data-testid="file-form">
        <Field.Root name="files">
          <CheckboxGrid
            items={[
              { id: 'music', label: 'Music' },
              { id: 'photos', label: 'Photos' },
            ]}
            multiple="opt-in"
          />
        </Field.Root>
      </form>,
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Music' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Photos' }));

    const form = screen.getByTestId('file-form') as HTMLFormElement;
    const [first, second] = Array.from(form.querySelectorAll('input[type="checkbox"]'));
    expect(first.id).not.toBe(second.id);
    expect([...new FormData(form).keys()]).toEqual([]);
  });

  // The tree owns the selection, so only the tree can make a row unselectable.
  it.each([
    {
      name: 'Field.Root',
      wrap: (tree: React.ReactNode) => <Field.Root disabled>{tree}</Field.Root>,
    },
    {
      name: 'Field.Item',
      wrap: (tree: React.ReactNode) => (
        <Field.Root>
          <Field.Item disabled>{tree}</Field.Item>
        </Field.Root>
      ),
    },
    {
      name: 'CheckboxGroup',
      wrap: (tree: React.ReactNode) => (
        <CheckboxGroup disabled defaultValue={[]}>
          {tree}
        </CheckboxGroup>
      ),
    },
  ])('takes no disabled state from an enclosing disabled $name', async ({ wrap }) => {
    await render(wrap(<CheckboxGrid multiple />));

    expect(screen.getByRole('checkbox', { name: 'Select Music' })).not.toHaveAttribute(
      'data-disabled',
    );
  });

  it('disables checkboxes when selection is unavailable', async () => {
    const onSelectedItemsChange = vi.fn();
    const selectionLockedItems = TreeGrid.createItems([{ id: 'locked', label: 'Locked' }], {
      getId: (item) => item.id,
      getLabel: (item) => item.label,
      isSelectionDisabled: () => true,
    });

    const { rerender } = await render(
      <CheckboxGrid
        items={selectionLockedItems}
        multiple="opt-in"
        onSelectedItemsChange={onSelectedItemsChange}
      />,
    );

    expect(screen.getByRole('checkbox', { name: 'Select Locked' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Locked' }));
    expect(onSelectedItemsChange).not.toHaveBeenCalled();

    await rerender(<CheckboxGrid multiple="opt-in" disabled />);
    expect(screen.getByRole('checkbox', { name: 'Select Music' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('reflects propagated selection with native checkbox states', async () => {
    await render(<TestTree defaultExpandedItems={['documents']} />);

    const parent = screen.getByRole('checkbox', { name: 'Select Documents' });
    const child = screen.getByRole('checkbox', { name: 'Select Resume' });

    fireEvent.click(child);

    expect(child).toHaveAttribute('aria-checked', 'true');
    expect(parent).toHaveAttribute('aria-checked', 'mixed');

    fireEvent.click(parent);

    expect(parent).toHaveAttribute('aria-checked', 'true');
    expect(child).toHaveAttribute('aria-checked', 'true');
  });

  it('navigates away from a focused checkbox whose item becomes disabled', async () => {
    function Example({ disabled }: { disabled: boolean }) {
      return (
        <TreeGrid.Root
          items={[
            { id: 'documents', label: 'Documents', disabled },
            { id: 'music', label: 'Music' },
          ]}
          multiple="opt-in"
        >
          <TreeGrid.Table>
            {(item: TreeDefaultItem) => (
              <TreeGrid.Row itemId={item.id} data-testid={`row-${item.id}`}>
                <TreeGrid.Cell>
                  <TreeGrid.RowCheckbox data-testid={`checkbox-${item.id}`} />
                  {item.label}
                </TreeGrid.Cell>
              </TreeGrid.Row>
            )}
          </TreeGrid.Table>
        </TreeGrid.Root>
      );
    }

    const { setProps } = await render(<Example disabled={false} />);
    const checkbox = screen.getByTestId('checkbox-documents');
    act(() => checkbox.focus());
    await setProps({ disabled: true });
    expect(checkbox).toHaveFocus();

    press(checkbox, 'Escape');
    expect(screen.getByTestId('row-documents')).toHaveFocus();

    act(() => checkbox.focus());
    press(checkbox, 'Home');
    expect(screen.getByTestId('row-documents')).toHaveFocus();

    act(() => checkbox.focus());
    press(checkbox, 'ArrowDown');
    expect(screen.getByTestId('row-music')).toHaveFocus();
  });

  it('skips a disabled checkbox, with the arrows and with Tab', async () => {
    const unselectableItems = TreeGrid.createItems(FLAT_ITEMS, {
      getId: (item) => item.id,
      getLabel: (item) => item.label,
      isSelectionDisabled: () => true,
    });
    await render(
      <TreeGrid.Root items={unselectableItems}>
        <TreeGrid.Table>
          {(item: Item) => (
            <TreeGrid.Row itemId={item.id} data-testid={`row-${item.id}`}>
              <TreeGrid.Cell>
                <TreeGrid.RowCheckbox data-testid={`checkbox-${item.id}`} />
                <TreeGrid.CellButton data-testid={`action-${item.id}`}>Info</TreeGrid.CellButton>
              </TreeGrid.Cell>
            </TreeGrid.Row>
          )}
        </TreeGrid.Table>
      </TreeGrid.Root>,
    );

    const row = screen.getByTestId('row-documents');
    act(() => row.focus());
    press(row, 'ArrowRight');

    expect(screen.getByTestId('action-documents')).toHaveFocus();
    expect(screen.getByTestId('checkbox-documents')).toHaveAttribute('tabindex', '-1');
  });

  describe('keyboard selection', () => {
    const branch = ['documents', 'resume', 'cover-letter', 'music'];
    const cases = [
      { descendants: true, initial: ['music'], first: branch, second: ['music'] },
      { descendants: false, initial: ['music'], first: ['documents', 'music'], second: ['music'] },
      {
        descendants: true,
        initial: ['resume', 'cover-letter', 'music'],
        first: ['music'],
        second: branch,
      },
      { descendants: true, initial: ['resume', 'music'], first: branch, second: ['music'] },
    ].flatMap((scenario) => ['row', 'checkbox'].map((role) => ({ ...scenario, role })));
    it.each(cases)(
      'uses checkbox propagation for Space on $role (descendants: $descendants, initial: $initial)',
      async ({ role, descendants, initial, first, second }) => {
        const onSelectedItemsChange = vi.fn();
        const { user } = await render(
          <TreeGrid.Root
            items={ITEMS}
            multiple
            defaultSelectedItems={initial}
            checkboxSelectionPropagation={{ parents: true, descendants }}
            onSelectedItemsChange={onSelectedItemsChange}
          >
            <TreeGrid.Table>
              {(item) => (
                <TreeGrid.Row itemId={item.id}>
                  <TreeGrid.Cell>
                    <TreeGrid.RowCheckbox />
                    {item.label}
                  </TreeGrid.Cell>
                </TreeGrid.Row>
              )}
            </TreeGrid.Table>
          </TreeGrid.Root>,
        );
        const target = screen.getByRole(role, {
          name: role === 'row' ? 'Documents' : 'Select Documents',
        });
        act(() => target.focus());
        await user.keyboard(' ');
        expect(new Set(onSelectedItemsChange.mock.lastCall?.[0])).toEqual(new Set(first));
        expect(target).toHaveFocus();
        await user.keyboard(' ');
        expect(new Set(onSelectedItemsChange.mock.lastCall?.[0])).toEqual(new Set(second));
      },
    );
  });

  describe('click selection', () => {
    it.each([
      { target: 'row', multiple: true },
      { target: 'checkbox', multiple: true },
      { target: 'row', multiple: 'opt-in' },
      { target: 'checkbox', multiple: 'opt-in' },
    ] as const)(
      'toggles the item with checkbox propagation on a click on its $target with multiple=$multiple',
      async ({ target, multiple }) => {
        const onSelectedItemsChange = vi.fn();
        const { user } = await render(
          <TreeGrid.Root
            items={ITEMS}
            multiple={multiple}
            defaultSelectedItems={['music']}
            onSelectedItemsChange={onSelectedItemsChange}
          >
            <TreeGrid.Table>
              {(item) => (
                <TreeGrid.Row itemId={item.id}>
                  <TreeGrid.Cell>
                    <TreeGrid.RowCheckbox />
                    {item.label}
                  </TreeGrid.Cell>
                </TreeGrid.Row>
              )}
            </TreeGrid.Table>
          </TreeGrid.Root>,
        );
        const element =
          target === 'row'
            ? screen.getByRole('row', { name: 'Documents' })
            : screen.getByRole('checkbox', { name: 'Select Documents' });

        await user.click(element);
        expect(new Set(onSelectedItemsChange.mock.lastCall?.[0])).toEqual(
          new Set(['documents', 'resume', 'cover-letter', 'music']),
        );
        await user.click(element);
        expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['music']);
      },
    );

    it('replaces the selection on a click on a row without a checkbox with multiple="opt-in"', async () => {
      const onSelectedItemsChange = vi.fn();
      const { user } = await render(
        <TreeGrid.Root
          items={ITEMS}
          multiple="opt-in"
          defaultSelectedItems={['music']}
          onSelectedItemsChange={onSelectedItemsChange}
        >
          <TreeGrid.Table>
            {(item) => (
              <TreeGrid.Row itemId={item.id}>
                <TreeGrid.Cell>{item.label}</TreeGrid.Cell>
              </TreeGrid.Row>
            )}
          </TreeGrid.Table>
        </TreeGrid.Root>,
      );

      await user.click(screen.getByRole('row', { name: 'Documents' }));
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['documents']);
    });

    it('toggles a row with a checkbox on Space with multiple="opt-in"', async () => {
      const onSelectedItemsChange = vi.fn();
      await render(
        <TreeGrid.Root
          items={FLAT_ITEMS}
          multiple="opt-in"
          defaultSelectedItems={['music']}
          onSelectedItemsChange={onSelectedItemsChange}
        >
          <TreeGrid.Table>
            {(item) => (
              <TreeGrid.Row itemId={item.id}>
                <TreeGrid.Cell>
                  <TreeGrid.RowCheckbox />
                  {item.label}
                </TreeGrid.Cell>
              </TreeGrid.Row>
            )}
          </TreeGrid.Table>
        </TreeGrid.Root>,
      );
      const row = screen.getByRole('row', { name: 'Documents' });
      act(() => row.focus());

      fireEvent.keyDown(row, { key: ' ' });
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['music', 'documents']);
    });

    it('keeps the selection when the arrow keys move focus to a row with a checkbox with multiple="opt-in"', async () => {
      const onSelectedItemsChange = vi.fn();
      await render(
        <TreeGrid.Root
          items={FLAT_ITEMS}
          multiple="opt-in"
          defaultSelectedItems={['documents']}
          onSelectedItemsChange={onSelectedItemsChange}
        >
          <TreeGrid.Table>
            {(item) => (
              <TreeGrid.Row itemId={item.id}>
                <TreeGrid.Cell>
                  <TreeGrid.RowCheckbox />
                  {item.label}
                </TreeGrid.Cell>
              </TreeGrid.Row>
            )}
          </TreeGrid.Table>
        </TreeGrid.Root>,
      );
      const row = screen.getByRole('row', { name: 'Documents' });
      act(() => row.focus());

      fireEvent.keyDown(row, { key: 'ArrowDown' });
      expect(screen.getByRole('row', { name: 'Music' })).toHaveFocus();
      expect(onSelectedItemsChange).not.toHaveBeenCalled();
    });

    it('selects a range when shift-clicking a checkbox', async () => {
      const onSelectedItemsChange = vi.fn();
      await render(
        <TreeGrid.Root
          items={[
            { id: '1', label: '1' },
            { id: '2', label: '2' },
            { id: '3', label: '3' },
            { id: '4', label: '4' },
          ]}
          multiple="opt-in"
          onSelectedItemsChange={onSelectedItemsChange}
        >
          <TreeGrid.Table>
            {(item) => (
              <TreeGrid.Row itemId={item.id}>
                <TreeGrid.Cell>
                  <TreeGrid.RowCheckbox data-testid={`checkbox-${item.id}`} />
                  {item.label}
                </TreeGrid.Cell>
              </TreeGrid.Row>
            )}
          </TreeGrid.Table>
        </TreeGrid.Root>,
      );

      fireEvent.click(screen.getByTestId('checkbox-2'));
      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['2']);
      fireEvent.click(screen.getByTestId('checkbox-4'), { shiftKey: true });

      expect(onSelectedItemsChange.mock.lastCall?.[0]).toEqual(['2', '3', '4']);
    });
  });
});
